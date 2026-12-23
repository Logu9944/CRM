import { NextRequest, NextResponse } from "next/server";
import { requireSession } from "@/lib/auth";
import { findById, insertOne, readSheet, updateById, updateMany } from "@/lib/excel-db";
import type { EmployeeDoc, FollowUpDoc, LeadDoc } from "@/lib/types";
import { followUpSchema } from "@/lib/validation";
import { logAudit } from "@/lib/audit";

export async function GET(request: NextRequest) {
  const { error } = await requireSession();
  if (error) return error;

  try {
    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);
    const todayEnd = new Date();
    todayEnd.setHours(23, 59, 59, 999);

    await updateMany(
      "FollowUps",
      (f) => f.status === "Pending" && Boolean(f.followUpDate) && new Date(String(f.followUpDate)) < todayStart,
      { status: "Overdue" }
    );

    const { searchParams } = new URL(request.url);
    const status = searchParams.get("status") || "";
    const employee = searchParams.get("employee") || "";
    const filter = searchParams.get("filter") || "";

    const [allFollowUps, leads, employees] = await Promise.all([
      readSheet<FollowUpDoc>("FollowUps"),
      readSheet<LeadDoc>("Leads"),
      readSheet<EmployeeDoc>("Employees"),
    ]);

    const leadMap = new Map(leads.map((l) => [l._id, l]));
    const empMap = new Map(employees.map((e) => [e._id, e]));

    let rows = [...allFollowUps].sort((a, b) => a.followUpDate.localeCompare(b.followUpDate));
    if (status && status !== "all") rows = rows.filter((f) => f.status === status);
    if (employee && employee !== "all") rows = rows.filter((f) => f.employee === employee);
    if (filter === "today") {
      rows = rows.filter((f) => {
        const d = new Date(f.followUpDate);
        return d >= todayStart && d <= todayEnd;
      });
    } else if (filter === "overdue") {
      rows = rows.filter((f) => f.status === "Overdue");
    }

    const populated = rows.map((f) => ({
      ...f,
      lead: leadMap.get(f.lead) ? { _id: f.lead, companyName: leadMap.get(f.lead)!.companyName, contactPerson: leadMap.get(f.lead)!.contactPerson, phone: leadMap.get(f.lead)!.phone, stage: leadMap.get(f.lead)!.stage } : undefined,
      employee: empMap.get(f.employee) ? { _id: f.employee, name: empMap.get(f.employee)!.name, employeeId: empMap.get(f.employee)!.employeeId } : undefined,
    }));

    const todayCount = allFollowUps.filter((f) => {
      const d = new Date(f.followUpDate);
      return d >= todayStart && d <= todayEnd && f.status !== "Completed";
    }).length;
    const overdueCount = allFollowUps.filter((f) => f.status === "Overdue").length;

    return NextResponse.json({ followUps: populated, todayCount, overdueCount });
  } catch (err) {
    console.error("FollowUps GET error:", err);
    return NextResponse.json({ error: "Failed to load follow-ups" }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  const { session, error } = await requireSession();
  if (error) return error;

  try {
    const body = await request.json();
    const parsed = followUpSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid follow-up data" },
        { status: 400 }
      );
    }

    const followUpDate = new Date(parsed.data.followUpDate).toISOString();
    const followUp = await insertOne<FollowUpDoc>("FollowUps", {
      lead: parsed.data.lead,
      employee: parsed.data.employee,
      followUpDate,
      followUpTime: parsed.data.followUpTime,
      reason: parsed.data.reason,
      previousDiscussion: parsed.data.previousDiscussion || "",
      nextAction: parsed.data.nextAction || "",
      status: parsed.data.status || "Pending",
      completedAt: null,
    });

    const lead = await updateById<LeadDoc>("Leads", parsed.data.lead, {
      nextFollowUpDate: followUpDate,
      lastActivityAt: new Date().toISOString(),
    });
    const emp = await findById<EmployeeDoc>("Employees", parsed.data.employee);

    await logAudit({
      action: "CREATE",
      entityType: "FollowUp",
      entityId: followUp._id,
      summary: `Scheduled follow-up for ${lead?.companyName || "lead"}`,
      performedBy: session.name,
    });

    return NextResponse.json(
      {
        followUp: {
          ...followUp,
          lead: lead ? { _id: lead._id, companyName: lead.companyName, contactPerson: lead.contactPerson, phone: lead.phone } : undefined,
          employee: emp ? { _id: emp._id, name: emp.name, employeeId: emp.employeeId } : undefined,
        },
      },
      { status: 201 }
    );
  } catch (err) {
    console.error("FollowUps POST error:", err);
    return NextResponse.json({ error: "Failed to schedule follow-up" }, { status: 500 });
  }
}
