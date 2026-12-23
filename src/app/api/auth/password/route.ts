import { NextRequest, NextResponse } from "next/server";
import { hashPassword, requireSession, verifyPassword } from "@/lib/auth";
import { findById, updateById } from "@/lib/excel-db";
import type { AdminUserDoc } from "@/lib/types";
import { changePasswordSchema } from "@/lib/validation";
import { logAudit } from "@/lib/audit";

export async function PATCH(request: NextRequest) {
  const { session, error } = await requireSession();
  if (error) return error;

  try {
    const body = await request.json();
    const parsed = changePasswordSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid input" },
        { status: 400 }
      );
    }

    const admin = await findById<AdminUserDoc>("AdminUsers", session.userId);
    if (!admin) {
      return NextResponse.json({ error: "Admin account not found" }, { status: 404 });
    }

    const match = await verifyPassword(parsed.data.currentPassword, admin.passwordHash);
    if (!match) {
      return NextResponse.json(
        { error: "Current password is incorrect." },
        { status: 400 }
      );
    }

    const newHash = await hashPassword(parsed.data.newPassword);
    await updateById("AdminUsers", admin._id, { passwordHash: newHash });

    await logAudit({
      action: "UPDATE_PASSWORD",
      entityType: "AdminUser",
      entityId: admin._id,
      summary: "Admin password updated",
      performedBy: session.name,
    });

    return NextResponse.json({ success: true });
  } catch (err) {
    console.error("Password update error:", err);
    return NextResponse.json({ error: "Failed to update password" }, { status: 500 });
  }
}
