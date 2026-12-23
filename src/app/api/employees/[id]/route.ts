import { NextRequest, NextResponse } from "next/server";
import { requireSession } from "@/lib/auth";
import { findById, readSheet, updateById } from "@/lib/excel-db";
import type {
  CallActivityDoc,
  ClientDoc,
  EmployeeDoc,
  FollowUpDoc,
  LeadDoc,
  MeetingDoc,
  ProposalDoc,
} from "@/lib/types";
import { employeeSchema } from "@/lib/validation";
import { logAudit } from "@/lib/audit";

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { error } = await requireSession();
  if (error) return error;

  const { id } = await context.params;
  try {
    const employee = await findById<EmployeeDoc>("Employees", id);
    if (!employee || employee.isArchived) {
      return NextResponse.json({ error: "Employee not found" }, { status: 404 });
    }

    const [leadsRaw, callsRaw, followUpsRaw, meetingsRaw, proposalsRaw, clientsRaw] =
      await Promise.all([
        readSheet<LeadDoc>("Leads"),
        readSheet<CallActivityDoc>("CallActivities"),
        readSheet<FollowUpDoc>("FollowUps"),
        readSheet<MeetingDoc>("Meetings"),
        readSheet<ProposalDoc>("Proposals"),
        readSheet<ClientDoc>("Clients"),
      ]);

    const leadMap = new Map(leadsRaw.map((l) => [l._id, l]));
    const leads = leadsRaw.filter((l) => !l.isArchived && l.assignedEmployee === id);
    const calls = callsRaw
      .filter((c) => c.employee === id)
      .sort((a, b) => b.callDate.localeCompare(a.callDate))
      .slice(0, 20)
      .map((c) => ({ ...c, lead: leadMap.get(c.lead) ? { companyName: leadMap.get(c.lead)!.companyName, contactPerson: leadMap.get(c.lead)!.contactPerson } : undefined }));
    const followUps = followUpsRaw
      .filter((f) => f.employee === id)
      .sort((a, b) => a.followUpDate.localeCompare(b.followUpDate))
      .slice(0, 20)
      .map((f) => ({ ...f, lead: leadMap.get(f.lead) ? { companyName: leadMap.get(f.lead)!.companyName } : undefined }));
    const meetings = meetingsRaw
      .filter((m) => m.employee === id)
      .sort((a, b) => b.meetingDate.localeCompare(a.meetingDate))
      .slice(0, 20)
      .map((m) => ({ ...m, lead: leadMap.get(m.lead) ? { companyName: leadMap.get(m.lead)!.companyName } : undefined }));
    const proposals = proposalsRaw.filter((p) => !p.isArchived && p.employee === id);
    const clients = clientsRaw.filter((c) => !c.isArchived && c.assignedEmployee === id);

    return NextResponse.json({
      employee,
      performance: {
        assignedLeads: leads.length,
        callsCompleted: callsRaw.filter((c) => c.employee === id).length,
        followUpsCompleted: followUpsRaw.filter((f) => f.employee === id && f.status === "Completed").length,
        followUpsPending: followUpsRaw.filter((f) => f.employee === id && ["Pending", "Overdue", "Rescheduled"].includes(f.status)).length,
        meetingsScheduled: meetingsRaw.filter((m) => m.employee === id && m.status === "Scheduled").length,
        meetingsCompleted: meetingsRaw.filter((m) => m.employee === id && m.status === "Completed").length,
        proposalsSent: proposals.filter((p) => p.status !== "Draft").length,
        convertedClients: clients.length,
        revenueGenerated: clients.reduce((sum, c) => sum + (c.projectValue || 0), 0),
      },
      leads,
      calls,
      followUps,
      meetings,
      proposals,
      clients,
    });
  } catch (err) {
    console.error("Employee GET error:", err);
    return NextResponse.json({ error: "Failed to load employee" }, { status: 500 });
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
    const parsed = employeeSchema.partial().safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid update data" },
        { status: 400 }
      );
    }

    const updates: Record<string, unknown> = { ...parsed.data };
    if (updates.employeeId) {
      const empIdNormalized = String(updates.employeeId).toUpperCase();
      const all = await readSheet<EmployeeDoc>("Employees");
      if (all.some((e) => e.employeeId.toUpperCase() === empIdNormalized && e._id !== id)) {
        return NextResponse.json(
          { error: `Employee ID "${empIdNormalized}" is already in use.` },
          { status: 409 }
        );
      }
      updates.employeeId = empIdNormalized;
    }
    if (updates.joiningDate) {
      updates.joiningDate = new Date(String(updates.joiningDate)).toISOString();
    }

    const employee = await updateById<EmployeeDoc>("Employees", id, updates);
    if (!employee) {
      return NextResponse.json({ error: "Employee not found" }, { status: 404 });
    }

    await logAudit({
      action: "UPDATE",
      entityType: "Employee",
      entityId: employee._id,
      summary: `Updated employee ${employee.name} (${employee.employeeId})`,
      performedBy: session.name,
    });

    return NextResponse.json({ employee });
  } catch (err) {
    console.error("Employee PATCH error:", err);
    return NextResponse.json({ error: "Failed to update employee" }, { status: 500 });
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
    const employee = await updateById<EmployeeDoc>("Employees", id, {
      isArchived: true,
      status: "Inactive",
    });
    if (!employee) {
      return NextResponse.json({ error: "Employee not found" }, { status: 404 });
    }

    await logAudit({
      action: "ARCHIVE",
      entityType: "Employee",
      entityId: employee._id,
      summary: `Archived employee ${employee.name} (${employee.employeeId})`,
      performedBy: session.name,
    });

    return NextResponse.json({ success: true });
  } catch (err) {
    console.error("Employee DELETE error:", err);
    return NextResponse.json({ error: "Failed to archive employee" }, { status: 500 });
  }
}
