import { NextRequest, NextResponse } from "next/server";
import {
  ensureAdminUser,
  setSessionCookie,
  verifyPassword,
} from "@/lib/auth";
import { updateById } from "@/lib/excel-db";
import { loginSchema } from "@/lib/validation";
import { logAudit } from "@/lib/audit";

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const parsed = loginSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid login input" },
        { status: 400 }
      );
    }

    const admin = await ensureAdminUser();

    const usernameInput = parsed.data.username.trim().toLowerCase();
    const passwordMatch = await verifyPassword(
      parsed.data.password,
      admin.passwordHash
    );

    if (usernameInput !== admin.username || !passwordMatch) {
      return NextResponse.json(
        { error: "Invalid username or password." },
        { status: 401 }
      );
    }

    await updateById("AdminUsers", admin._id, {
      lastLoginAt: new Date().toISOString(),
    });

    await setSessionCookie({
      id: admin._id,
      username: admin.username,
      name: admin.name,
    });

    await logAudit({
      action: "LOGIN",
      entityType: "AdminUser",
      entityId: admin._id,
      summary: `Admin ${admin.username} signed in`,
      performedBy: admin.name,
    });

    return NextResponse.json({
      user: {
        id: admin._id,
        username: admin.username,
        name: admin.name,
        role: "admin",
      },
    });
  } catch (err) {
    console.error("Login error:", err);
    const message =
      err instanceof Error ? err.message : "Unable to sign in right now.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
