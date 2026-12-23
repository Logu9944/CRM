import { NextRequest, NextResponse } from "next/server";
import { buildExportBuffer, readCallSheetRows } from "@/lib/call-sheet-db";

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const format = searchParams.get("format") === "csv" ? "csv" : "xlsx";
    const rows = await readCallSheetRows();
    const buffer = buildExportBuffer(rows, format);
    const dateStr = new Date().toISOString().slice(0, 10);

    return new NextResponse(new Uint8Array(buffer), {
      status: 200,
      headers: {
        "Content-Type":
          format === "csv"
            ? "text/csv; charset=utf-8"
            : "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="call_sheet_${dateStr}.${format}"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    console.error("Call sheet export error:", err);
    return NextResponse.json({ error: "Failed to export call sheet" }, { status: 500 });
  }
}
