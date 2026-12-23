import { NextRequest, NextResponse } from "next/server";
import { readCallSheetRows, writeCallSheetRows, type CallSheetRow } from "@/lib/call-sheet-db";

export async function GET() {
  try {
    const rows = await readCallSheetRows();
    return NextResponse.json({ rows });
  } catch (err) {
    console.error("Call sheet GET error:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load call sheet" },
      { status: 500 }
    );
  }
}

export async function PUT(request: NextRequest) {
  try {
    const body = await request.json();
    const rows = Array.isArray(body?.rows) ? (body.rows as CallSheetRow[]) : null;
    if (!rows) {
      return NextResponse.json({ error: "Invalid rows payload" }, { status: 400 });
    }
    const saved = await writeCallSheetRows(rows);
    return NextResponse.json({ rows: saved, savedAt: new Date().toISOString() });
  } catch (err) {
    console.error("Call sheet PUT error:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to save call sheet" },
      { status: 500 }
    );
  }
}
