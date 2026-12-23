import { NextResponse } from "next/server";
import { getExcelFilePath, readSheet } from "@/lib/excel-db";

export async function GET() {
  try {
    await readSheet("AdminUsers");
    return NextResponse.json({
      status: "ok",
      database: "connected",
      engine: "excel",
      file: getExcelFilePath(),
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Excel database error";
    return NextResponse.json(
      { status: "error", database: "disconnected", engine: "excel", error: message },
      { status: 500 }
    );
  }
}
