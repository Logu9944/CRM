import { NextRequest, NextResponse } from "next/server";
import crypto from "node:crypto";
import * as XLSX from "xlsx";
import {
  CALL_SHEET_STATUSES,
  readCallSheetRows,
  writeCallSheetRows,
  type CallSheetRow,
} from "@/lib/call-sheet-db";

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
    const firstSheet = wb.SheetNames[0];
    if (!firstSheet) {
      return NextResponse.json({ error: "Uploaded file has no sheets." }, { status: 400 });
    }

    const parsed = XLSX.utils.sheet_to_json<Record<string, unknown>>(wb.Sheets[firstSheet], {
      defval: "",
      raw: false,
    });

    const validStatuses = new Set<string>(CALL_SHEET_STATUSES);
    const importedRows: CallSheetRow[] = [];

    for (const r of parsed) {
      const hasAny = Object.values(r).some(
        (v) => v !== undefined && v !== null && String(v).trim() !== ""
      );
      if (!hasAny) continue;

      const rawStatus = pick(r, "callStatus", "status");
      const status = validStatuses.has(rawStatus) ? rawStatus : "Not Called";

      importedRows.push({
        id: crypto.randomUUID(),
        date: pick(r, "date"),
        name: pick(r, "name", "contactPerson", "nameContactPerson", "contact"),
        company: pick(r, "company", "companyShopName", "shopName", "shop", "companyName"),
        phone: pick(r, "phone", "phoneNumber", "mobile", "number"),
        status,
        notes: pick(r, "notes", "notesRemarks", "remarks"),
        followUpDate: pick(r, "followUpDate", "followup", "nextFollowUp"),
      });
    }

    const existing = await readCallSheetRows();
    // Strip trailing completely blank starter rows before appending imported rows
    const trimmedExisting = existing.filter(
      (r) =>
        r.date.trim() ||
        r.name.trim() ||
        r.company.trim() ||
        r.phone.trim() ||
        r.notes.trim() ||
        r.followUpDate.trim() ||
        (r.status && r.status !== "Not Called")
    );
    const next = await writeCallSheetRows([...trimmedExisting, ...importedRows]);
    return NextResponse.json({ rows: next, imported: importedRows.length });
  } catch (err) {
    console.error("Call sheet import error:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to import file" },
      { status: 500 }
    );
  }
}
