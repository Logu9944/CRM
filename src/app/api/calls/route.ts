import { NextRequest, NextResponse } from "next/server";
import { requireSession } from "@/lib/auth";
import { findById, insertOne, readSheet, updateById } from "@/lib/excel-db";
import type { CallActivityDoc, EmployeeDoc, FollowUpDoc, LeadDoc } from "@/lib/types";
import { callActivitySchema } from "@/lib/validation";
import { logAudit } from "@/lib/audit";

export async function GET(request: NextRequest) {
  const { error } = await requireSession();
  if (error) return error;

  try {
    const { searchParams } = new URL(request.url);
    const employee = searchParams.get("employee") || "";
    const outcome = searchParams.get("outcome") || "";
    const callType = searchParams.get("callType") || "";
    const search = (searchParams.get("search") || "").trim().toLowerCase();

    const [allCalls, employees, leads] = await Promise.all([
      readSheet<CallActivityDoc>("CallActivities"),
      readSheet<EmployeeDoc>("Employees"),
      readSheet<LeadDoc>("Leads"),
    ]);

    const empMap = new Map(employees.map((e) => [e._id, e]));
    const leadMap = new Map(leads.map((l) => [l._id, l]));

    let calls = allCalls.sort((a, b) => b.callDate.localeCompare(a.callDate));
    if (employee && employee !== "all") calls = calls.filter((c) => c.employee === employee);
    if (outcome && outcome !== "all") calls = calls.filter((c) => c.outcome === outcome);
    if (callType && callType !== "all") calls = calls.filter((c) => c.callType === callType);

    const populated = calls
      .map((c) => {
        const emp = empMap.get(c.employee);
        const lead = leadMap.get(c.lead);
        return {
          ...c,
          employee: emp ? { _id: emp._id, name: emp.name, employeeId: emp.employeeId, designation: emp.designation } : undefined,
          lead: lead ? { _id: lead._id, companyName: lead.companyName, contactPerson: lead.contactPerson, phone: lead.phone, stage: lead.stage } : undefined,
        };
      })
      .filter((c) => {
        if (!search) return true;
        return (
          c.employee?.name.toLowerCase().includes(search) ||
          c.lead?.companyName.toLowerCase().includes(search) ||
          c.lead?.contactPerson.toLowerCase().includes(search) ||
          (c.discussionNotes || "").toLowerCase().includes(search)
        );
      });

    const summaryMap = new Map<string, { employeeId: string; name: string; total: number; interested: number; meetings: number }>();
    for (const c of populated) {
      if (!c.employee?._id) continue;
      const key = c.employee._id;
      const entry = summaryMap.get(key) ?? {
        employeeId: key,
        name: c.employee.name,
        total: 0,
        interested: 0,
        meetings: 0,
      };
      entry.total += 1;
      if (c.outcome === "Interested") entry.interested += 1;
      if (c.outcome === "Meeting Required") entry.meetings += 1;
      summaryMap.set(key, entry);
    }

    return NextResponse.json({
      calls: populated,
      totalCalls: populated.length,
      employeeReport: Array.from(summaryMap.values()).sort((a, b) => b.total - a.total),
    });
  } catch (err) {
    console.error("Calls GET error:", err);
    return NextResponse.json({ error: "Failed to load call activities" }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  const { session, error } = await requireSession();
  if (error) return error;

  try {
    const body = await request.json();
    const parsed = callActivitySchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid call data" },
        { status: 400 }
      );
    }

    const nextFollowUpDate = parsed.data.nextFollowUpDate
      ? new Date(parsed.data.nextFollowUpDate).toISOString()
      : null;

    const call = await insertOne<CallActivityDoc>("CallActivities", {
      employee: parsed.data.employee,
      lead: parsed.data.lead,
      callDate: new Date(parsed.data.callDate).toISOString(),
      callTime: parsed.data.callTime,
      callType: parsed.data.callType,
      outcome: parsed.data.outcome,
      discussionNotes: parsed.data.discussionNotes || "",
      nextAction: parsed.data.nextAction || "",
      nextFollowUpDate,
    });

    const lead = await updateById<LeadDoc>("Leads", parsed.data.lead, {
      lastActivityAt: new Date().toISOString(),
      ...(nextFollowUpDate ? { nextFollowUpDate } : {}),
    });

    if (body.createFollowUp && nextFollowUpDate && lead) {
      await insertOne<FollowUpDoc>("FollowUps", {
        lead: parsed.data.lead,
        employee: parsed.data.employee,
        followUpDate: nextFollowUpDate,
        followUpTime: body.followUpTime || "11:00",
        reason: parsed.data.nextAction || `Follow-up after ${parsed.data.callType}`,
        previousDiscussion: parsed.data.discussionNotes || "",
        nextAction: parsed.data.nextAction || "",
        status: "Pending",
        completedAt: null,
      });
    }

    await logAudit({
      action: "LOG_CALL",
      entityType: "CallActivity",
      entityId: call._id,
      summary: `Logged ${call.callType} for ${lead?.companyName || "lead"} (${call.outcome})`,
      performedBy: session.name,
    });

    const emp = await findById<EmployeeDoc>("Employees", call.employee);

    return NextResponse.json(
      {
        call: {
          ...call,
          employee: emp ? { _id: emp._id, name: emp.name, employeeId: emp.employeeId } : undefined,
          lead: lead ? { _id: lead._id, companyName: lead.companyName, contactPerson: lead.contactPerson, phone: lead.phone } : undefined,
        },
      },
      { status: 201 }
    );
  } catch (err) {
    console.error("Calls POST error:", err);
    return NextResponse.json({ error: "Failed to log call" }, { status: 500 });
  }
}
