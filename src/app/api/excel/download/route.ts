import { NextResponse } from "next/server";
import { requireSession } from "@/lib/auth";
import { getExcelBuffer } from "@/lib/excel-db";

export async function GET() {
  const { error } = await requireSession();
  if (error) return error;

  try {
    const buffer = getExcelBuffer();
    const dateStr = new Date().toISOString().slice(0, 10);
    return new NextResponse(new Uint8Array(buffer), {
      status: 200,
      headers: {
        "Content-Type":
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="levroun_saleshub_${dateStr}.xlsx"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    console.error("Excel download error:", err);
    return NextResponse.json(
      { error: "Failed to export Excel database" },
      { status: 500 }
    );
  }
}
