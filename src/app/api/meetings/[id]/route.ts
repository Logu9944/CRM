import { NextRequest, NextResponse } from "next/server";
import { requireSession } from "@/lib/auth";
import { deleteById, findById, insertOne, updateById } from "@/lib/excel-db";
import type { LeadDoc, LeadStageHistoryDoc, MeetingDoc } from "@/lib/types";
import { meetingSchema } from "@/lib/validation";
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
    const parsed = meetingSchema.partial().safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid update data" },
        { status: 400 }
      );
    }

    const updates: Record<string, unknown> = { ...parsed.data };
    if (updates.meetingDate) updates.meetingDate = new Date(String(updates.meetingDate)).toISOString();

    const meeting = await updateById<MeetingDoc>("Meetings", id, updates);
    if (!meeting) {
      return NextResponse.json({ error: "Meeting not found" }, { status: 404 });
    }

    if (parsed.data.status === "Completed" && meeting.lead) {
      const lead = await findById<LeadDoc>("Leads", meeting.lead);
      if (lead && lead.stage === "Meeting Scheduled") {
        await updateById("Leads", lead._id, {
          stage: "Meeting Completed",
          lastActivityAt: new Date().toISOString(),
        });
        await insertOne<LeadStageHistoryDoc>("LeadStageHistory", {
          lead: lead._id,
          fromStage: "Meeting Scheduled",
          toStage: "Meeting Completed",
          changedBy: session.name,
          notes: "Meeting marked completed",
        });
      }
    }

    await logAudit({
      action: "UPDATE",
      entityType: "Meeting",
      entityId: id,
      summary: `Updated meeting (${meeting.status})`,
      performedBy: session.name,
    });

    return NextResponse.json({ meeting });
  } catch (err) {
    console.error("Meeting PATCH error:", err);
    return NextResponse.json({ error: "Failed to update meeting" }, { status: 500 });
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
    const ok = await deleteById("Meetings", id);
    if (!ok) {
      return NextResponse.json({ error: "Meeting not found" }, { status: 404 });
    }

    await logAudit({
      action: "DELETE",
      entityType: "Meeting",
      entityId: id,
      summary: "Deleted meeting",
      performedBy: session.name,
    });

    return NextResponse.json({ success: true });
  } catch (err) {
    console.error("Meeting DELETE error:", err);
    return NextResponse.json({ error: "Failed to delete meeting" }, { status: 500 });
  }
}
