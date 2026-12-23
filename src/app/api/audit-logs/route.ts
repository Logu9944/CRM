import { NextResponse } from "next/server";
import { requireSession } from "@/lib/auth";
import { readSheet } from "@/lib/excel-db";
import type { AuditLogDoc } from "@/lib/types";

export async function GET() {
  const { error } = await requireSession();
  if (error) return error;

  try {
    const logs = (await readSheet<AuditLogDoc>("AuditLogs"))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, 100);
    return NextResponse.json({ logs });
  } catch (err) {
    console.error("AuditLogs GET error:", err);
    return NextResponse.json({ error: "Failed to load audit logs" }, { status: 500 });
  }
}
