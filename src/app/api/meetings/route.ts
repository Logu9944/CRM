import { NextRequest, NextResponse } from "next/server";
import { requireSession } from "@/lib/auth";
import { findById, insertOne, readSheet, updateById } from "@/lib/excel-db";
import type { EmployeeDoc, LeadDoc, LeadStageHistoryDoc, MeetingDoc } from "@/lib/types";
import { meetingSchema } from "@/lib/validation";
import { logAudit } from "@/lib/audit";

export async function GET(request: NextRequest) {
  const { error } = await requireSession();
  if (error) return error;

  try {
    const { searchParams } = new URL(request.url);
    const status = searchParams.get("status") || "";
    const employee = searchParams.get("employee") || "";

    const [allMeetings, leads, employees] = await Promise.all([
      readSheet<MeetingDoc>("Meetings"),
      readSheet<LeadDoc>("Leads"),
      readSheet<EmployeeDoc>("Employees"),
    ]);

    const leadMap = new Map(leads.map((l) => [l._id, l]));
    const empMap = new Map(employees.map((e) => [e._id, e]));

    let rows = [...allMeetings].sort((a, b) => a.meetingDate.localeCompare(b.meetingDate));
    if (status && status !== "all") rows = rows.filter((m) => m.status === status);
    if (employee && employee !== "all") rows = rows.filter((m) => m.employee === employee);

    const populated = rows.map((m) => ({
      ...m,
      lead: leadMap.get(m.lead) ? { _id: m.lead, companyName: leadMap.get(m.lead)!.companyName, contactPerson: leadMap.get(m.lead)!.contactPerson, phone: leadMap.get(m.lead)!.phone, stage: leadMap.get(m.lead)!.stage } : undefined,
      employee: empMap.get(m.employee) ? { _id: m.employee, name: empMap.get(m.employee)!.name, employeeId: empMap.get(m.employee)!.employeeId } : undefined,
    }));

    return NextResponse.json({ meetings: populated });
  } catch (err) {
    console.error("Meetings GET error:", err);
    return NextResponse.json({ error: "Failed to load meetings" }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  const { session, error } = await requireSession();
  if (error) return error;

  try {
    const body = await request.json();
    const parsed = meetingSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid meeting data" },
        { status: 400 }
      );
    }

    const meeting = await insertOne<MeetingDoc>("Meetings", {
      lead: parsed.data.lead,
      employee: parsed.data.employee,
      meetingDate: new Date(parsed.data.meetingDate).toISOString(),
      meetingTime: parsed.data.meetingTime,
      meetingType: parsed.data.meetingType || "Online (Video)",
      locationOrLink: parsed.data.locationOrLink || "",
      agenda: parsed.data.agenda,
      discussionNotes: parsed.data.discussionNotes || "",
      result: parsed.data.result || "",
      nextAction: parsed.data.nextAction || "",
      status: parsed.data.status || "Scheduled",
    });

    const lead = await findById<LeadDoc>("Leads", parsed.data.lead);
    if (lead) {
      const prevStage = lead.stage;
      const shouldMove = ["New Lead", "Contacted", "Interested", "Follow-up Required"].includes(lead.stage);
      await updateById("Leads", lead._id, {
        lastActivityAt: new Date().toISOString(),
        ...(shouldMove ? { stage: "Meeting Scheduled" } : {}),
      });
      if (shouldMove) {
        await insertOne<LeadStageHistoryDoc>("LeadStageHistory", {
          lead: lead._id,
          fromStage: prevStage,
          toStage: "Meeting Scheduled",
          changedBy: session.name,
          notes: `Meeting scheduled for ${parsed.data.meetingDate}`,
        });
      }
    }

    const emp = await findById<EmployeeDoc>("Employees", parsed.data.employee);

    await logAudit({
      action: "CREATE",
      entityType: "Meeting",
      entityId: meeting._id,
      summary: `Scheduled meeting with ${lead?.companyName || "lead"}`,
      performedBy: session.name,
    });

    return NextResponse.json(
      {
        meeting: {
          ...meeting,
          lead: lead ? { _id: lead._id, companyName: lead.companyName, contactPerson: lead.contactPerson } : undefined,
          employee: emp ? { _id: emp._id, name: emp.name } : undefined,
        },
      },
      { status: 201 }
    );
  } catch (err) {
    console.error("Meetings POST error:", err);
    return NextResponse.json({ error: "Failed to schedule meeting" }, { status: 500 });
  }
}
