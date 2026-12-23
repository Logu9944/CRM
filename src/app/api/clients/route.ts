import { NextRequest, NextResponse } from "next/server";
import { requireSession } from "@/lib/auth";
import { insertOne, readSheet } from "@/lib/excel-db";
import type { ClientDoc, EmployeeDoc } from "@/lib/types";
import { clientSchema } from "@/lib/validation";
import { DEFAULT_ONBOARDING_CHECKLIST } from "@/lib/constants";
import { logAudit } from "@/lib/audit";

export async function GET(request: NextRequest) {
  const { error } = await requireSession();
  if (error) return error;

  try {
    const { searchParams } = new URL(request.url);
    const search = (searchParams.get("search") || "").trim().toLowerCase();
    const paymentStatus = searchParams.get("paymentStatus") || "";
    const onboardingStatus = searchParams.get("onboardingStatus") || "";

    const [allClients, employees] = await Promise.all([
      readSheet<ClientDoc>("Clients"),
      readSheet<EmployeeDoc>("Employees"),
    ]);
    const empMap = new Map(employees.map((e) => [e._id, e]));

    let clients = allClients
      .filter((c) => !c.isArchived)
      .sort((a, b) => b.conversionDate.localeCompare(a.conversionDate));

    if (paymentStatus && paymentStatus !== "all" && paymentStatus !== "balance_due") {
      clients = clients.filter((c) => c.paymentStatus === paymentStatus);
    }
    if (onboardingStatus && onboardingStatus !== "all") {
      clients = clients.filter((c) => c.onboardingStatus === onboardingStatus);
    }
    if (search) {
      clients = clients.filter(
        (c) =>
          c.clientName.toLowerCase().includes(search) ||
          c.contactPerson.toLowerCase().includes(search) ||
          c.servicePurchased.toLowerCase().includes(search) ||
          c.phone.toLowerCase().includes(search)
      );
    }

    const normalized = clients.map((c) => {
      const total = c.projectValue || 0;
      const paid = c.amountPaid || 0;
      const remaining = Math.max(0, total - paid);
      return {
        ...c,
        remainingBalance: remaining,
        paymentHistory: Array.isArray(c.paymentHistory) ? c.paymentHistory : [],
        assignedEmployee:
          c.assignedEmployee && empMap.has(c.assignedEmployee)
            ? {
                _id: c.assignedEmployee,
                name: empMap.get(c.assignedEmployee)!.name,
                employeeId: empMap.get(c.assignedEmployee)!.employeeId,
              }
            : null,
      };
    });

    const filtered =
      paymentStatus === "balance_due"
        ? normalized.filter((c) => c.remainingBalance > 0)
        : normalized;

    return NextResponse.json({
      clients: filtered,
      totalRevenue: filtered.reduce((sum, c) => sum + (c.projectValue || 0), 0),
      totalCollected: filtered.reduce((sum, c) => sum + (c.amountPaid || 0), 0),
      totalBalanceDue: filtered.reduce((sum, c) => sum + c.remainingBalance, 0),
    });
  } catch (err) {
    console.error("Clients GET error:", err);
    return NextResponse.json({ error: "Failed to load clients" }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  const { session, error } = await requireSession();
  if (error) return error;

  try {
    const body = await request.json();
    const parsed = clientSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid client data" },
        { status: 400 }
      );
    }

    const checklist =
      parsed.data.onboardingChecklist && parsed.data.onboardingChecklist.length > 0
        ? parsed.data.onboardingChecklist
        : DEFAULT_ONBOARDING_CHECKLIST.map((label) => ({
            label,
            completed: false,
            completedAt: null,
          }));

    const client = await insertOne<ClientDoc>("Clients", {
      lead: parsed.data.lead || null,
      clientName: parsed.data.clientName,
      contactPerson: parsed.data.contactPerson,
      phone: parsed.data.phone,
      email: parsed.data.email || "",
      companyLocation: parsed.data.companyLocation || "",
      businessType: parsed.data.businessType || "",
      servicePurchased: parsed.data.servicePurchased,
      projectValue: parsed.data.projectValue,
      amountPaid: parsed.data.amountPaid || 0,
      assignedEmployee: parsed.data.assignedEmployee || null,
      conversionDate: parsed.data.conversionDate
        ? new Date(parsed.data.conversionDate).toISOString()
        : new Date().toISOString(),
      paymentStatus: parsed.data.paymentStatus || "Pending",
      onboardingStatus: parsed.data.onboardingStatus || "Not Started",
      onboardingChecklist: checklist,
      notes: parsed.data.notes || "",
      isArchived: false,
    });

    await logAudit({
      action: "CREATE",
      entityType: "Client",
      entityId: client._id,
      summary: `Added client ${client.clientName}`,
      performedBy: session.name,
    });

    return NextResponse.json({ client }, { status: 201 });
  } catch (err) {
    console.error("Clients POST error:", err);
    return NextResponse.json({ error: "Failed to create client" }, { status: 500 });
  }
}
