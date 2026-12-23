import { NextRequest, NextResponse } from "next/server";
import * as XLSX from "xlsx";
import { requireSession } from "@/lib/auth";
import { insertOne, readSheet } from "@/lib/excel-db";
import type { EmployeeDoc, LeadDoc, LeadStageHistoryDoc } from "@/lib/types";
import { LEAD_STAGES } from "@/lib/constants";
import { logAudit } from "@/lib/audit";

function normalizeKey(k: string): string {
  return k.toLowerCase().replace(/[^a-z0-9]/g, "");
}

function pick(row: Record<string, unknown>, ...keys: string[]): string {
  const map = new Map<string, unknown>();
  for (const [k, v] of Object.entries(row)) {
    map.set(normalizeKey(k), v);
  }
  for (const key of keys) {
    const val = map.get(normalizeKey(key));
    if (val !== undefined && val !== null && String(val).trim() !== "") {
      return String(val).trim();
    }
  }
  return "";
}

export async function POST(request: NextRequest) {
  const { session, error } = await requireSession();
  if (error) return error;

  try {
    const formData = await request.formData();
    const file = formData.get("file");
    if (!file || !(file instanceof File)) {
      return NextResponse.json(
        { error: "Please upload an .xlsx, .xls, or .csv file." },
        { status: 400 }
      );
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    const wb = XLSX.read(buffer, { type: "buffer" });
    const firstSheetName = wb.SheetNames[0];
    if (!firstSheetName) {
      return NextResponse.json(
        { error: "The uploaded file has no sheets." },
        { status: 400 }
      );
    }

    const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(
      wb.Sheets[firstSheetName],
      { defval: "", raw: false }
    );

    if (rows.length === 0) {
      return NextResponse.json(
        { error: "No rows found in the uploaded file." },
        { status: 400 }
      );
    }

    const employees = await readSheet<EmployeeDoc>("Employees");
    const validStages = new Set<string>(LEAD_STAGES);

    let imported = 0;
    let skipped = 0;
    const errors: { row: number; message: string }[] = [];

    for (let i = 0; i < rows.length; i++) {
      const row = rows[i];

      // Skip only completely empty rows (where every cell is blank)
      const hasAnyValue = Object.values(row).some(
        (v) => v !== undefined && v !== null && String(v).trim() !== ""
      );
      if (!hasAnyValue) {
        skipped++;
        continue;
      }

      const companyName = pick(
        row,
        "companyName",
        "company",
        "shopName",
        "shop",
        "storeName",
        "businessName",
        "customer",
        "customerName",
        "client"
      );
      const contactPerson = pick(row, "contactPerson", "contact", "contactName", "name");
      const phone = pick(row, "phone", "phoneNumber", "mobile", "number");
      const requiredService = pick(row, "requiredService", "service", "product");
      const source = pick(row, "source", "leadSource");
      const rawStage = pick(row, "stage", "status");
      const stage = rawStage && validStages.has(rawStage) ? rawStage : "New Lead";

      const rawAssigned = pick(row, "assignedEmployee", "assignedTo", "employee", "owner");
      let assignedEmployee: string | null = null;
      if (rawAssigned) {
        const lower = rawAssigned.toLowerCase();
        const match = employees.find(
          (e) =>
            !e.isArchived &&
            (e.employeeId.toLowerCase() === lower || e.name.toLowerCase() === lower)
        );
        if (match) assignedEmployee = match._id;
      }

      const rawValue = pick(row, "expectedValue", "value", "dealValue", "amount").replace(/[,₹\s]/g, "");
      const expectedValue = rawValue ? Number(rawValue) || 0 : 0;

      const lead = await insertOne<LeadDoc>("Leads", {
        companyName,
        contactPerson,
        phone,
        email: pick(row, "email", "emailAddress").toLowerCase(),
        location: pick(row, "location", "city", "companyLocation"),
        businessType: pick(row, "businessType", "industry"),
        requiredService,
        source,
        assignedEmployee,
        stage,
        expectedValue: expectedValue >= 0 ? expectedValue : 0,
        notes: pick(row, "notes", "remarks", "description"),
        lastActivityAt: new Date().toISOString(),
        nextFollowUpDate: null,
        convertedClientId: null,
        isArchived: false,
      });

      await insertOne<LeadStageHistoryDoc>("LeadStageHistory", {
        lead: lead._id,
        fromStage: null,
        toStage: stage,
        changedBy: session.name,
        notes: `Bulk imported from ${file.name}`,
      });

      imported++;
    }

    await logAudit({
      action: "BULK_IMPORT",
      entityType: "Lead",
      entityId: "",
      summary: `Bulk imported ${imported} leads from ${file.name}${skipped > 0 ? ` (${skipped} blank rows skipped)` : ""}`,
      performedBy: session.name,
    });

    return NextResponse.json({ imported, skipped, total: rows.length, errors });
  } catch (err) {
    console.error("Bulk import leads error:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to import leads" },
      { status: 500 }
    );
  }
}
