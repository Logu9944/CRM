import { NextRequest, NextResponse } from "next/server";
import { requireSession } from "@/lib/auth";
import { findById, insertOne, readSheet, updateById } from "@/lib/excel-db";
import type {
  CallActivityDoc,
  EmployeeDoc,
  FollowUpDoc,
  LeadDoc,
  LeadStageHistoryDoc,
  MeetingDoc,
  ProposalDoc,
} from "@/lib/types";
import { leadSchema } from "@/lib/validation";
import { createNotification, logAudit } from "@/lib/audit";
import { ensureClientFromLead } from "@/lib/client-sync";

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { error } = await requireSession();
  if (error) return error;

  const { id } = await context.params;
  try {
    const lead = await findById<LeadDoc>("Leads", id);
    if (!lead || lead.isArchived) {
      return NextResponse.json({ error: "Lead not found" }, { status: 404 });
    }

    const [employees, historyAll, callsAll, followUpsAll, meetingsAll, proposalsAll] =
      await Promise.all([
        readSheet<EmployeeDoc>("Employees"),
        readSheet<LeadStageHistoryDoc>("LeadStageHistory"),
        readSheet<CallActivityDoc>("CallActivities"),
        readSheet<FollowUpDoc>("FollowUps"),
        readSheet<MeetingDoc>("Meetings"),
        readSheet<ProposalDoc>("Proposals"),
      ]);
    const empMap = new Map(employees.map((e) => [e._id, e]));

    const populatedLead = {
      ...lead,
      assignedEmployee: lead.assignedEmployee && empMap.has(lead.assignedEmployee)
        ? empMap.get(lead.assignedEmployee)
        : null,
    };

    return NextResponse.json({
      lead: populatedLead,
      history: historyAll.filter((h) => h.lead === id).sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
      calls: callsAll
        .filter((c) => c.lead === id)
        .sort((a, b) => b.callDate.localeCompare(a.callDate))
        .map((c) => ({ ...c, employee: empMap.get(c.employee) ? { name: empMap.get(c.employee)!.name } : undefined })),
      followUps: followUpsAll
        .filter((f) => f.lead === id)
        .sort((a, b) => a.followUpDate.localeCompare(b.followUpDate))
        .map((f) => ({ ...f, employee: empMap.get(f.employee) ? { name: empMap.get(f.employee)!.name } : undefined })),
      meetings: meetingsAll
        .filter((m) => m.lead === id)
        .sort((a, b) => b.meetingDate.localeCompare(a.meetingDate))
        .map((m) => ({ ...m, employee: empMap.get(m.employee) ? { name: empMap.get(m.employee)!.name } : undefined })),
      proposals: proposalsAll
        .filter((p) => !p.isArchived && p.lead === id)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        .map((p) => ({ ...p, employee: p.employee && empMap.get(p.employee) ? { name: empMap.get(p.employee)!.name } : undefined })),
    });
  } catch (err) {
    console.error("Lead GET error:", err);
    return NextResponse.json({ error: "Failed to load lead" }, { status: 500 });
  }
}

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { session, error } = await requireSession();
  if (error) return error;

  const { id } = await context.params;
  try {
    const body = await request.json();
    const parsed = leadSchema.partial().safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid update data" },
        { status: 400 }
      );
    }

    const existing = await findById<LeadDoc>("Leads", id);
    if (!existing || existing.isArchived) {
      return NextResponse.json({ error: "Lead not found" }, { status: 404 });
    }

    const previousStage = existing.stage;
    const updates: Record<string, unknown> = {
      ...parsed.data,
      lastActivityAt: new Date().toISOString(),
    };
    if ("assignedEmployee" in parsed.data) {
      updates.assignedEmployee = parsed.data.assignedEmployee || null;
    }
    if ("nextFollowUpDate" in parsed.data) {
      updates.nextFollowUpDate = parsed.data.nextFollowUpDate
        ? new Date(parsed.data.nextFollowUpDate).toISOString()
        : null;
    }

    const updated = await updateById<LeadDoc>("Leads", id, updates);
    if (!updated) {
      return NextResponse.json({ error: "Lead not found" }, { status: 404 });
    }

    if (parsed.data.stage && parsed.data.stage !== previousStage) {
      await insertOne<LeadStageHistoryDoc>("LeadStageHistory", {
        lead: id,
        fromStage: previousStage,
        toStage: parsed.data.stage,
        changedBy: session.name,
        notes:
          typeof body.stageNote === "string"
            ? body.stageNote
            : `Moved from ${previousStage} to ${parsed.data.stage}`,
      });

      if (parsed.data.stage === "Won") {
        await createNotification({
          type: "sales_update",
          title: "Deal Won!",
          message: `${existing.companyName} moved to Won stage.`,
          entityType: "Lead",
          entityId: id,
          severity: "success",
        });
      }

      if (parsed.data.stage === "Client Onboarding") {
        await ensureClientFromLead({
          leadId: id,
          performedBy: session.name,
        });
      }
    }

    await logAudit({
      action:
        parsed.data.stage && parsed.data.stage !== previousStage
          ? "STAGE_CHANGE"
          : "UPDATE",
      entityType: "Lead",
      entityId: id,
      summary:
        parsed.data.stage && parsed.data.stage !== previousStage
          ? `Moved lead ${existing.companyName} from ${previousStage} to ${parsed.data.stage}`
          : `Updated lead ${existing.companyName}`,
      performedBy: session.name,
    });

    const emp = updated.assignedEmployee
      ? await findById<EmployeeDoc>("Employees", updated.assignedEmployee)
      : null;

    return NextResponse.json({
      lead: {
        ...updated,
        assignedEmployee: emp
          ? { _id: emp._id, name: emp.name, employeeId: emp.employeeId, designation: emp.designation, status: emp.status }
          : null,
      },
    });
  } catch (err) {
    console.error("Lead PATCH error:", err);
    return NextResponse.json({ error: "Failed to update lead" }, { status: 500 });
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
    const lead = await updateById<LeadDoc>("Leads", id, { isArchived: true });
    if (!lead) {
      return NextResponse.json({ error: "Lead not found" }, { status: 404 });
    }

    await logAudit({
      action: "ARCHIVE",
      entityType: "Lead",
      entityId: id,
      summary: `Archived lead ${lead.companyName}`,
      performedBy: session.name,
    });

    return NextResponse.json({ success: true });
  } catch (err) {
    console.error("Lead DELETE error:", err);
    return NextResponse.json({ error: "Failed to archive lead" }, { status: 500 });
  }
}
