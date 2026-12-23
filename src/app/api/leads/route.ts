import { NextRequest, NextResponse } from "next/server";
import { requireSession } from "@/lib/auth";
import { insertOne, readSheet } from "@/lib/excel-db";
import type { EmployeeDoc, LeadDoc, LeadStageHistoryDoc } from "@/lib/types";
import { leadSchema } from "@/lib/validation";
import { logAudit } from "@/lib/audit";

export async function GET(request: NextRequest) {
  const { error } = await requireSession();
  if (error) return error;

  try {
    const { searchParams } = new URL(request.url);
    const search = (searchParams.get("search") || "").trim().toLowerCase();
    const stage = searchParams.get("stage") || "";
    const employee = searchParams.get("employee") || "";
    const source = searchParams.get("source") || "";
    const sortBy = searchParams.get("sortBy") || "createdAt";
    const sortDir = searchParams.get("sortDir") === "asc" ? 1 : -1;

    const [allLeads, employees] = await Promise.all([
      readSheet<LeadDoc>("Leads"),
      readSheet<EmployeeDoc>("Employees"),
    ]);
    const empMap = new Map(employees.map((e) => [e._id, e]));

    let leads = allLeads.filter((l) => !l.isArchived);
    if (stage && stage !== "all") leads = leads.filter((l) => l.stage === stage);
    if (source && source !== "all") leads = leads.filter((l) => l.source === source);
    if (employee && employee !== "all") {
      if (employee === "unassigned") leads = leads.filter((l) => !l.assignedEmployee);
      else leads = leads.filter((l) => l.assignedEmployee === employee);
    }
    if (search) {
      leads = leads.filter(
        (l) =>
          l.companyName.toLowerCase().includes(search) ||
          l.contactPerson.toLowerCase().includes(search) ||
          l.phone.toLowerCase().includes(search) ||
          (l.email || "").toLowerCase().includes(search) ||
          l.requiredService.toLowerCase().includes(search) ||
          (l.location || "").toLowerCase().includes(search)
      );
    }

    leads.sort((a, b) => {
      if (sortBy === "expectedValue") return ((a.expectedValue || 0) - (b.expectedValue || 0)) * sortDir;
      if (sortBy === "companyName") return a.companyName.localeCompare(b.companyName) * sortDir;
      if (sortBy === "lastActivityAt") return (a.lastActivityAt || "").localeCompare(b.lastActivityAt || "") * sortDir;
      return (a.createdAt || "").localeCompare(b.createdAt || "") * sortDir;
    });

    const populated = leads.map((l) => {
      const emp = l.assignedEmployee ? empMap.get(l.assignedEmployee) : null;
      return {
        ...l,
        assignedEmployee: emp
          ? { _id: emp._id, name: emp.name, employeeId: emp.employeeId, designation: emp.designation, status: emp.status }
          : null,
      };
    });

    return NextResponse.json({ leads: populated });
  } catch (err) {
    console.error("Leads GET error:", err);
    return NextResponse.json({ error: "Failed to load leads" }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  const { session, error } = await requireSession();
  if (error) return error;

  try {
    const body = await request.json();
    const parsed = leadSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid lead data" },
        { status: 400 }
      );
    }

    const now = new Date().toISOString();
    const lead = await insertOne<LeadDoc>("Leads", {
      companyName: parsed.data.companyName,
      contactPerson: parsed.data.contactPerson,
      phone: parsed.data.phone,
      email: parsed.data.email || "",
      location: parsed.data.location || "",
      businessType: parsed.data.businessType || "",
      requiredService: parsed.data.requiredService,
      source: parsed.data.source || "Website",
      assignedEmployee: parsed.data.assignedEmployee || null,
      stage: parsed.data.stage || "New Lead",
      expectedValue: parsed.data.expectedValue || 0,
      notes: parsed.data.notes || "",
      lastActivityAt: now,
      nextFollowUpDate: parsed.data.nextFollowUpDate
        ? new Date(parsed.data.nextFollowUpDate).toISOString()
        : null,
      convertedClientId: null,
      isArchived: false,
    });

    await insertOne<LeadStageHistoryDoc>("LeadStageHistory", {
      lead: lead._id,
      fromStage: null,
      toStage: lead.stage,
      changedBy: session.name,
      notes: "Lead created",
    });

    await logAudit({
      action: "CREATE",
      entityType: "Lead",
      entityId: lead._id,
      summary: `Created lead ${lead.companyName} (${lead.stage})`,
      performedBy: session.name,
    });

    const emp = lead.assignedEmployee
      ? (await readSheet<EmployeeDoc>("Employees")).find((e) => e._id === lead.assignedEmployee)
      : null;

    return NextResponse.json(
      {
        lead: {
          ...lead,
          assignedEmployee: emp
            ? { _id: emp._id, name: emp.name, employeeId: emp.employeeId, designation: emp.designation, status: emp.status }
            : null,
        },
      },
      { status: 201 }
    );
  } catch (err) {
    console.error("Leads POST error:", err);
    return NextResponse.json({ error: "Failed to create lead" }, { status: 500 });
  }
}
