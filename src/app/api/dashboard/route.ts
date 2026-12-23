import { NextRequest, NextResponse } from "next/server";
import { requireSession } from "@/lib/auth";
import { readSheet, updateMany } from "@/lib/excel-db";
import type {
  AuditLogDoc,
  CallActivityDoc,
  ClientDoc,
  EmployeeDoc,
  FollowUpDoc,
  LeadDoc,
  MeetingDoc,
  ProposalDoc,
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
    const now = new Date();
    const todayStart = new Date(now);
    todayStart.setHours(0, 0, 0, 0);
    const todayEnd = new Date(now);
    todayEnd.setHours(23, 59, 59, 999);

    await updateMany(
      "FollowUps",
      (f) => f.status === "Pending" && Boolean(f.followUpDate) && new Date(String(f.followUpDate)) < todayStart,
      { status: "Overdue" }
    );

    const [
      allEmployees,
      allLeadsRaw,
      allCalls,
      allFollowUps,
      allMeetings,
      allProposalsRaw,
      allClientsRaw,
      allLogs,
    ] = await Promise.all([
      readSheet<EmployeeDoc>("Employees"),
      readSheet<LeadDoc>("Leads"),
      readSheet<CallActivityDoc>("CallActivities"),
      readSheet<FollowUpDoc>("FollowUps"),
      readSheet<MeetingDoc>("Meetings"),
      readSheet<ProposalDoc>("Proposals"),
      readSheet<ClientDoc>("Clients"),
      readSheet<AuditLogDoc>("AuditLogs"),
    ]);

    const employees = allEmployees.filter((e) => !e.isArchived);
    const allLeads = allLeadsRaw.filter((l) => !l.isArchived);
    const allProposals = allProposalsRaw.filter((p) => !p.isArchived);
    const allClients = allClientsRaw.filter((c) => !c.isArchived);

    const empMap = new Map(employees.map((e) => [e._id, e]));
    const leadMap = new Map(allLeads.map((l) => [l._id, l]));

    const inRange = (d: string | null | undefined) =>
      Boolean(d && new Date(d) >= startDate);

    const periodLeads = allLeads.filter((l) => inRange(l.createdAt));
    const periodCalls = allCalls.filter((c) => inRange(c.callDate));
    const periodFollowUps = allFollowUps.filter((f) => inRange(f.createdAt));
    const periodMeetings = allMeetings.filter((m) => inRange(m.meetingDate));
    const periodProposals = allProposals.filter((p) => inRange(p.createdAt));
    const periodClients = allClients.filter((c) => inRange(c.conversionDate));

    const totalRevenue = periodClients.reduce((sum, c) => sum + (c.projectValue || 0), 0);

    const stageCountsMap = new Map<string, { stage: string; count: number; value: number }>();
    for (const l of allLeads) {
      const existing = stageCountsMap.get(l.stage) ?? { stage: l.stage, count: 0, value: 0 };
      existing.count += 1;
      existing.value += l.expectedValue || 0;
      stageCountsMap.set(l.stage, existing);
    }

    const employeePerformance = employees.map((emp) => {
      const empId = emp._id;
      const assignedLeads = allLeads.filter((l) => l.assignedEmployee === empId).length;
      const calls = periodCalls.filter((c) => c.employee === empId).length;
      const followUpsDone = periodFollowUps.filter(
        (f) => f.employee === empId && f.status === "Completed"
      ).length;
      const meetings = periodMeetings.filter(
        (m) => m.employee === empId && m.status === "Completed"
      ).length;
      const proposals = periodProposals.filter(
        (p) => p.employee === empId && p.status !== "Draft"
      ).length;
      const empClients = periodClients.filter((c) => c.assignedEmployee === empId);
      const conversions = empClients.length;
      const revenue = empClients.reduce((sum, c) => sum + (c.projectValue || 0), 0);

      return {
        _id: empId,
        name: emp.name,
        employeeId: emp.employeeId,
        designation: emp.designation,
        status: emp.status,
        assignedLeads,
        calls,
        followUpsDone,
        meetings,
        proposals,
        conversions,
        revenue,
      };
    });

    const trendMap = new Map<string, { label: string; leads: number; calls: number; revenue: number }>();
    const days = range === "daily" ? 1 : range === "weekly" ? 7 : 30;
    for (let i = days - 1; i >= 0; i--) {
      const d = new Date(now);
      d.setDate(d.getDate() - i);
      const key = d.toISOString().slice(0, 10);
      const label = d.toLocaleDateString("en-IN", { day: "2-digit", month: "short" });
      trendMap.set(key, { label, leads: 0, calls: 0, revenue: 0 });
    }
    for (const l of periodLeads) {
      const bucket = trendMap.get(new Date(l.createdAt).toISOString().slice(0, 10));
      if (bucket) bucket.leads += 1;
    }
    for (const c of periodCalls) {
      const bucket = trendMap.get(new Date(c.callDate).toISOString().slice(0, 10));
      if (bucket) bucket.calls += 1;
    }
    for (const cl of periodClients) {
      const bucket = trendMap.get(new Date(cl.conversionDate).toISOString().slice(0, 10));
      if (bucket) bucket.revenue += cl.projectValue || 0;
    }

    const upcomingMeetings = allMeetings
      .filter((m) => m.status === "Scheduled" && new Date(m.meetingDate) >= todayStart)
      .sort((a, b) => a.meetingDate.localeCompare(b.meetingDate))
      .slice(0, 6)
      .map((m) => ({
        ...m,
        lead: leadMap.get(m.lead) ? { companyName: leadMap.get(m.lead)!.companyName, contactPerson: leadMap.get(m.lead)!.contactPerson } : undefined,
        employee: empMap.get(m.employee) ? { name: empMap.get(m.employee)!.name } : undefined,
      }));

    const overdueFollowUps = allFollowUps
      .filter((f) => f.status === "Overdue")
      .sort((a, b) => a.followUpDate.localeCompare(b.followUpDate))
      .slice(0, 6)
      .map((f) => ({
        ...f,
        lead: leadMap.get(f.lead) ? { companyName: leadMap.get(f.lead)!.companyName, contactPerson: leadMap.get(f.lead)!.contactPerson, phone: leadMap.get(f.lead)!.phone } : undefined,
        employee: empMap.get(f.employee) ? { name: empMap.get(f.employee)!.name } : undefined,
      }));

    const todayFollowUps = allFollowUps
      .filter((f) => {
        if (!["Pending", "Rescheduled"].includes(f.status)) return false;
        const d = new Date(f.followUpDate);
        return d >= todayStart && d <= todayEnd;
      })
      .sort((a, b) => a.followUpTime.localeCompare(b.followUpTime))
      .slice(0, 6)
      .map((f) => ({
        ...f,
        lead: leadMap.get(f.lead) ? { companyName: leadMap.get(f.lead)!.companyName, contactPerson: leadMap.get(f.lead)!.contactPerson, phone: leadMap.get(f.lead)!.phone } : undefined,
        employee: empMap.get(f.employee) ? { name: empMap.get(f.employee)!.name } : undefined,
      }));

    const recentActivities = [...allLogs]
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, 10);

    return NextResponse.json({
      range,
      stats: {
        totalEmployees: employees.length,
        activeEmployees: employees.filter((e) => e.status === "Active").length,
        totalLeads: periodLeads.length,
        newLeads: periodLeads.filter((l) => l.stage === "New Lead").length,
        callsCompleted: periodCalls.length,
        followUpsPending: allFollowUps.filter((f) =>
          ["Pending", "Overdue", "Rescheduled"].includes(f.status)
        ).length,
        meetingsScheduled: periodMeetings.filter((m) => m.status === "Scheduled").length,
        meetingsCompleted: periodMeetings.filter((m) => m.status === "Completed").length,
        proposalsSent: periodProposals.filter((p) =>
          ["Sent", "Viewed", "Negotiation", "Accepted"].includes(p.status)
        ).length,
        convertedClients: periodClients.length,
        lostLeads: allLeads.filter((l) => l.stage === "Lost" && inRange(l.updatedAt)).length,
        totalRevenue,
      },
      pipelineBreakdown: Array.from(stageCountsMap.values()),
      trend: Array.from(trendMap.values()),
      employeePerformance,
      upcomingMeetings,
      overdueFollowUps,
      todayFollowUps,
      recentActivities,
    });
  } catch (err) {
    console.error("Dashboard GET error:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load dashboard" },
      { status: 500 }
    );
  }
}
