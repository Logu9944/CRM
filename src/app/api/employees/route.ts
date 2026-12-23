import { NextRequest, NextResponse } from "next/server";
import { requireSession } from "@/lib/auth";
import { insertOne, readSheet } from "@/lib/excel-db";
import type {
  CallActivityDoc,
  ClientDoc,
  EmployeeDoc,
  LeadDoc,
  MeetingDoc,
  ProposalDoc,
} from "@/lib/types";
import { employeeSchema } from "@/lib/validation";
import { logAudit } from "@/lib/audit";

export async function GET(request: NextRequest) {
  const { error } = await requireSession();
  if (error) return error;

  try {
    const { searchParams } = new URL(request.url);
    const search = (searchParams.get("search") || "").trim().toLowerCase();
    const status = searchParams.get("status") || "";

    const [allEmps, leadsRaw, calls, meetings, proposalsRaw, clientsRaw] = await Promise.all([
      readSheet<EmployeeDoc>("Employees"),
      readSheet<LeadDoc>("Leads"),
      readSheet<CallActivityDoc>("CallActivities"),
      readSheet<MeetingDoc>("Meetings"),
      readSheet<ProposalDoc>("Proposals"),
      readSheet<ClientDoc>("Clients"),
    ]);

    const leads = leadsRaw.filter((l) => !l.isArchived);
    const proposals = proposalsRaw.filter((p) => !p.isArchived);
    const clients = clientsRaw.filter((c) => !c.isArchived);

    let employees = allEmps.filter((e) => !e.isArchived);
    if (status && status !== "all") employees = employees.filter((e) => e.status === status);
    if (search) {
      employees = employees.filter(
        (e) =>
          e.name.toLowerCase().includes(search) ||
          e.employeeId.toLowerCase().includes(search) ||
          e.email.toLowerCase().includes(search) ||
          e.phone.toLowerCase().includes(search) ||
          e.designation.toLowerCase().includes(search)
      );
    }

    employees.sort((a, b) => b.createdAt.localeCompare(a.createdAt));

    const enriched = employees.map((emp) => {
      const id = emp._id;
      const empClients = clients.filter((c) => c.assignedEmployee === id);
      return {
        ...emp,
        performance: {
          assignedLeads: leads.filter((l) => l.assignedEmployee === id).length,
          callsCompleted: calls.filter((c) => c.employee === id).length,
          meetingsCompleted: meetings.filter((m) => m.employee === id && m.status === "Completed").length,
          proposalsSent: proposals.filter((p) => p.employee === id && p.status !== "Draft").length,
          convertedClients: empClients.length,
          revenueGenerated: empClients.reduce((sum, c) => sum + (c.projectValue || 0), 0),
        },
      };
    });

    return NextResponse.json({ employees: enriched });
  } catch (err) {
    console.error("Employees GET error:", err);
    return NextResponse.json({ error: "Failed to load employees" }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  const { session, error } = await requireSession();
  if (error) return error;

  try {
    const body = await request.json();
    const parsed = employeeSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid employee data" },
        { status: 400 }
      );
    }

    const empIdNormalized = parsed.data.employeeId.toUpperCase();
    const all = await readSheet<EmployeeDoc>("Employees");
    if (all.some((e) => e.employeeId.toUpperCase() === empIdNormalized)) {
      return NextResponse.json(
        { error: `Employee ID "${empIdNormalized}" already exists.` },
        { status: 409 }
      );
    }

    const employee = await insertOne<EmployeeDoc>("Employees", {
      name: parsed.data.name,
      employeeId: empIdNormalized,
      phone: parsed.data.phone,
      email: parsed.data.email.toLowerCase(),
      designation: parsed.data.designation,
      joiningDate: new Date(parsed.data.joiningDate).toISOString(),
      status: parsed.data.status,
      monthlyTarget: parsed.data.monthlyTarget || 0,
      notes: parsed.data.notes || "",
      isArchived: false,
    });

    await logAudit({
      action: "CREATE",
      entityType: "Employee",
      entityId: employee._id,
      summary: `Added employee ${employee.name} (${employee.employeeId})`,
      performedBy: session.name,
    });

    return NextResponse.json({ employee }, { status: 201 });
  } catch (err) {
    console.error("Employees POST error:", err);
    return NextResponse.json({ error: "Failed to create employee" }, { status: 500 });
  }
}
