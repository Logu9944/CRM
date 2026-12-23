import { NextRequest, NextResponse } from "next/server";
import { requireSession } from "@/lib/auth";
import { deleteById, updateById } from "@/lib/excel-db";
import type { FollowUpDoc } from "@/lib/types";
import { followUpSchema } from "@/lib/validation";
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
    const parsed = followUpSchema.partial().safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid update data" },
        { status: 400 }
      );
    }

    const updates: Record<string, unknown> = { ...parsed.data };
    if (updates.followUpDate) updates.followUpDate = new Date(String(updates.followUpDate)).toISOString();
    if (updates.status === "Completed") updates.completedAt = new Date().toISOString();

    const followUp = await updateById<FollowUpDoc>("FollowUps", id, updates);
    if (!followUp) {
      return NextResponse.json({ error: "Follow-up not found" }, { status: 404 });
    }

    if (followUp.lead) {
      await updateById("Leads", followUp.lead, { lastActivityAt: new Date().toISOString() });
    }

    await logAudit({
      action: "UPDATE",
      entityType: "FollowUp",
      entityId: id,
      summary: `Updated follow-up status to ${followUp.status}`,
      performedBy: session.name,
    });

    return NextResponse.json({ followUp });
  } catch (err) {
    console.error("FollowUp PATCH error:", err);
    return NextResponse.json({ error: "Failed to update follow-up" }, { status: 500 });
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
    const ok = await deleteById("FollowUps", id);
    if (!ok) {
      return NextResponse.json({ error: "Follow-up not found" }, { status: 404 });
    }

    await logAudit({
      action: "DELETE",
      entityType: "FollowUp",
      entityId: id,
      summary: "Deleted follow-up",
      performedBy: session.name,
    });

    return NextResponse.json({ success: true });
  } catch (err) {
    console.error("FollowUp DELETE error:", err);
    return NextResponse.json({ error: "Failed to delete follow-up" }, { status: 500 });
  }
}
