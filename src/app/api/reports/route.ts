import { NextRequest, NextResponse } from "next/server";
import { requireSession } from "@/lib/auth";
import { readSheet } from "@/lib/excel-db";
import type {
  CallActivityDoc,
  ClientDoc,
  EmployeeDoc,
  FollowUpDoc,
  LeadDoc,
  MeetingDoc,
  ProposalDoc,
  SalesTargetDoc,
} from "@/lib/types";

function getRangeStart(range: string): Date {
  const start = new Date();
  start.setHours(0, 0, 0, 0);
  if (range === "daily") return start;
  if (range === "weekly") {
    start.setDate(start.getDate() - 6);
    return start;
  }
  start.setDate(start.getDate() - 29);
  return start;
}

export async function GET(request: NextRequest) {
  const { error } = await requireSession();
  if (error) return error;

  try {
    const { searchParams } = new URL(request.url);
    const range = searchParams.get("range") || "monthly";
    const startDate = getRangeStart(range);
    const currentPeriod = new Date().toISOString().slice(0, 7);

    const [allEmps, leadsRaw, callsRaw, followUps, meetingsRaw, proposalsRaw, clientsRaw, targets] =
      await Promise.all([
        readSheet<EmployeeDoc>("Employees"),
        readSheet<LeadDoc>("Leads"),
        readSheet<CallActivityDoc>("CallActivities"),
        readSheet<FollowUpDoc>("FollowUps"),
        readSheet<MeetingDoc>("Meetings"),
        readSheet<ProposalDoc>("Proposals"),
        readSheet<ClientDoc>("Clients"),
        readSheet<SalesTargetDoc>("SalesTargets"),
      ]);

    const employees = allEmps.filter((e) => !e.isArchived).sort((a, b) => a.name.localeCompare(b.name));
    const leads = leadsRaw.filter((l) => !l.isArchived);
    const inRange = (d: string | null | undefined) => Boolean(d && new Date(d) >= startDate);
    const calls = callsRaw.filter((c) => inRange(c.callDate));
    const meetings = meetingsRaw.filter((m) => inRange(m.meetingDate));
    const proposals = proposalsRaw.filter((p) => !p.isArchived && inRange(p.createdAt));
    const clients = clientsRaw.filter((c) => !c.isArchived && inRange(c.conversionDate));
    const periodTargets = targets.filter((t) => t.period === currentPeriod);

    const rows = employees.map((emp) => {
      const id = emp._id;
      const empFollowUps = followUps.filter((f) => f.employee === id);
      const empClients = clients.filter((c) => c.assignedEmployee === id);
      const target = periodTargets.find((t) => t.employee === id);

      return {
        employeeId: id,
        empCode: emp.employeeId,
        name: emp.name,
        designation: emp.designation,
        status: emp.status,
        assignedLeads: leads.filter((l) => l.assignedEmployee === id).length,
        callsCompleted: calls.filter((c) => c.employee === id).length,
        followUpsCompleted: empFollowUps.filter(
          (f) => f.status === "Completed" && (!f.completedAt || new Date(f.completedAt) >= startDate)
        ).length,
        meetingsScheduled: meetings.filter((m) => m.employee === id && m.status === "Scheduled").length,
        meetingsCompleted: meetings.filter((m) => m.employee === id && m.status === "Completed").length,
        proposalsSent: proposals.filter((p) => p.employee === id && p.status !== "Draft").length,
        leadsConverted: empClients.length,
        revenueGenerated: empClients.reduce((sum, c) => sum + (c.projectValue || 0), 0),
        pendingActivities:
          empFollowUps.filter((f) => ["Pending", "Rescheduled"].includes(f.status)).length +
          meetings.filter((m) => m.employee === id && m.status === "Scheduled").length,
        overdueActivities: empFollowUps.filter((f) => f.status === "Overdue").length,
        revenueTarget: target?.revenueTarget || emp.monthlyTarget || 0,
      };
    });

    const totals = rows.reduce(
      (acc, r) => ({
        assignedLeads: acc.assignedLeads + r.assignedLeads,
        callsCompleted: acc.callsCompleted + r.callsCompleted,
        followUpsCompleted: acc.followUpsCompleted + r.followUpsCompleted,
        meetingsScheduled: acc.meetingsScheduled + r.meetingsScheduled,
        meetingsCompleted: acc.meetingsCompleted + r.meetingsCompleted,
        proposalsSent: acc.proposalsSent + r.proposalsSent,
        leadsConverted: acc.leadsConverted + r.leadsConverted,
        revenueGenerated: acc.revenueGenerated + r.revenueGenerated,
        pendingActivities: acc.pendingActivities + r.pendingActivities,
        overdueActivities: acc.overdueActivities + r.overdueActivities,
      }),
      {
        assignedLeads: 0,
        callsCompleted: 0,
        followUpsCompleted: 0,
        meetingsScheduled: 0,
        meetingsCompleted: 0,
        proposalsSent: 0,
        leadsConverted: 0,
        revenueGenerated: 0,
        pendingActivities: 0,
        overdueActivities: 0,
      }
    );

    return NextResponse.json({ range, startDate, rows, totals });
  } catch (err) {
    console.error("Reports GET error:", err);
    return NextResponse.json({ error: "Failed to generate report" }, { status: 500 });
  }
}
