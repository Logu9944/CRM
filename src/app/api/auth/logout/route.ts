import { NextResponse } from "next/server";
import { clearSessionCookie, getSession } from "@/lib/auth";
import { logAudit } from "@/lib/audit";

export async function POST() {
  try {
    const session = await getSession();
    if (session) {
      await logAudit({
        action: "LOGOUT",
        entityType: "AdminUser",
        entityId: session.userId,
        summary: `Admin ${session.username} signed out`,
        performedBy: session.name,
      });
    }
    await clearSessionCookie();
    return NextResponse.json({ success: true });
  } catch (err) {
    console.error("Logout error:", err);
    return NextResponse.json({ error: "Logout failed" }, { status: 500 });
  }
}
