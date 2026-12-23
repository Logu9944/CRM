import { NextRequest, NextResponse } from "next/server";
import * as XLSX from "xlsx";
import { requireSession } from "@/lib/auth";
import { insertOne, readSheet } from "@/lib/excel-db";
import type { EmployeeDoc } from "@/lib/types";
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

    const existing = await readSheet<EmployeeDoc>("Employees");
    const existingIds = new Set(
      existing.map((e) => (e.employeeId || "").toUpperCase()).filter(Boolean)
    );

    let imported = 0;
    let skipped = 0;
    const errors: { row: number; message: string }[] = [];

    for (let i = 0; i < rows.length; i++) {
      const row = rows[i];
      const rowNum = i + 2;

      // Skip only completely empty rows (where every cell is blank)
      const hasAnyValue = Object.values(row).some(
        (v) => v !== undefined && v !== null && String(v).trim() !== ""
      );
      if (!hasAnyValue) {
        skipped++;
        continue;
      }

      const name = pick(row, "name", "employeeName", "fullName");
      const rawEmpId = pick(row, "employeeId", "empId", "id", "code").toUpperCase();
      const phone = pick(row, "phone", "phoneNumber", "mobile");
      const email = pick(row, "email", "emailAddress").toLowerCase();
      const designation = pick(row, "designation", "role", "title", "position");

      if (rawEmpId && existingIds.has(rawEmpId)) {
        skipped++;
        errors.push({
          row: rowNum,
          message: `Skipped duplicate Employee ID "${rawEmpId}".`,
        });
        continue;
      }

      const rawDate = pick(row, "joiningDate", "joinDate", "date");
      const parsedDate =
        rawDate && !Number.isNaN(new Date(rawDate).getTime())
          ? new Date(rawDate).toISOString()
          : "";

      const rawStatus = pick(row, "status");
      const status =
        rawStatus.toLowerCase() === "inactive" ? "Inactive" : "Active";

      const rawTarget = pick(row, "monthlyTarget", "target").replace(/[,₹\s]/g, "");

      await insertOne<EmployeeDoc>("Employees", {
        name,
        employeeId: rawEmpId,
        phone,
        email,
        designation,
        joiningDate: parsedDate,
        status,
        monthlyTarget: rawTarget ? Math.max(0, Number(rawTarget) || 0) : 0,
        notes: pick(row, "notes", "remarks"),
        isArchived: false,
      });

      if (rawEmpId) existingIds.add(rawEmpId);
      imported++;
    }

    await logAudit({
      action: "BULK_IMPORT",
      entityType: "Employee",
      entityId: "",
      summary: `Bulk imported ${imported} employees from ${file.name}${skipped > 0 ? ` (${skipped} skipped)` : ""}`,
      performedBy: session.name,
    });

    return NextResponse.json({ imported, skipped, total: rows.length, errors });
  } catch (err) {
    console.error("Bulk import employees error:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to import employees" },
      { status: 500 }
    );
  }
}
