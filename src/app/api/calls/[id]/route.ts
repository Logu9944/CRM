import { NextRequest, NextResponse } from "next/server";
import { requireSession } from "@/lib/auth";
import { deleteById, updateById } from "@/lib/excel-db";
import type { CallActivityDoc } from "@/lib/types";
import { callActivitySchema } from "@/lib/validation";
import { logAudit } from "@/lib/audit";

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { session, error } = await requireSession();
  if (error) return error;

  const { id } = await context.params;
  try {
    const body = await request.json();
    const parsed = callActivitySchema.partial().safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid update data" },
        { status: 400 }
      );
    }

    const updates: Record<string, unknown> = { ...parsed.data };
    if (updates.callDate) updates.callDate = new Date(String(updates.callDate)).toISOString();
    if ("nextFollowUpDate" in parsed.data) {
      updates.nextFollowUpDate = parsed.data.nextFollowUpDate
        ? new Date(parsed.data.nextFollowUpDate).toISOString()
        : null;
    }

    const call = await updateById<CallActivityDoc>("CallActivities", id, updates);
    if (!call) {
      return NextResponse.json({ error: "Call activity not found" }, { status: 404 });
    }

    await logAudit({
      action: "UPDATE",
      entityType: "CallActivity",
      entityId: id,
      summary: `Updated call activity (${call.outcome})`,
      performedBy: session.name,
    });

    return NextResponse.json({ call });
  } catch (err) {
    console.error("Call PATCH error:", err);
    return NextResponse.json({ error: "Failed to update call" }, { status: 500 });
  }
}

export async function DELETE(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { session, error } = await requireSession();
  if (error) return error;

  const { id } = await context.params;
  try {
    const ok = await deleteById("CallActivities", id);
    if (!ok) {
      return NextResponse.json({ error: "Call activity not found" }, { status: 404 });
    }

    await logAudit({
      action: "DELETE",
      entityType: "CallActivity",
      entityId: id,
      summary: "Deleted call activity",
      performedBy: session.name,
    });

    return NextResponse.json({ success: true });
  } catch (err) {
    console.error("Call DELETE error:", err);
    return NextResponse.json({ error: "Failed to delete call" }, { status: 500 });
  }
}
