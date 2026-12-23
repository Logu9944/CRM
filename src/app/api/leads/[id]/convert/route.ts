import { NextRequest, NextResponse } from "next/server";
import { requireSession } from "@/lib/auth";
import { findById, insertOne, updateById } from "@/lib/excel-db";
import type { ClientDoc, LeadDoc, LeadStageHistoryDoc } from "@/lib/types";
import { DEFAULT_ONBOARDING_CHECKLIST } from "@/lib/constants";
import { createNotification, logAudit } from "@/lib/audit";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { session, error } = await requireSession();
  if (error) return error;

  const { id } = await context.params;
  try {
    const body = await request.json().catch(() => ({}));
    const lead = await findById<LeadDoc>("Leads", id);
    if (!lead || lead.isArchived) {
      return NextResponse.json({ error: "Lead not found" }, { status: 404 });
    }

    if (lead.convertedClientId) {
      const existingClient = await findById<ClientDoc>("Clients", lead.convertedClientId);
      if (existingClient) {
        return NextResponse.json(
          { error: "This lead has already been converted to a client.", client: existingClient },
          { status: 409 }
        );
      }
    }

    const projectValue =
      typeof body.projectValue === "number" && body.projectValue >= 0
        ? body.projectValue
        : lead.expectedValue || 0;

    const client = await insertOne<ClientDoc>("Clients", {
      lead: lead._id,
      clientName: body.clientName || lead.companyName,
      contactPerson: lead.contactPerson,
      phone: lead.phone,
      email: lead.email || "",
      companyLocation: lead.location || "",
      businessType: lead.businessType || "",
      servicePurchased: body.servicePurchased || lead.requiredService,
      projectValue,
      amountPaid: Number(body.amountPaid) || 0,
      assignedEmployee: lead.assignedEmployee || null,
      conversionDate: body.conversionDate
        ? new Date(body.conversionDate).toISOString()
        : new Date().toISOString(),
      paymentStatus: body.paymentStatus || "Pending",
      onboardingStatus: "In Progress",
      onboardingChecklist: DEFAULT_ONBOARDING_CHECKLIST.map((label) => ({
        label,
        completed: false,
        completedAt: null,
      })),
      notes: body.notes || lead.notes || "",
      isArchived: false,
    });

    const previousStage = lead.stage;
    const updatedLead = await updateById<LeadDoc>("Leads", lead._id, {
      stage: "Client Onboarding",
      convertedClientId: client._id,
      lastActivityAt: new Date().toISOString(),
    });

    await insertOne<LeadStageHistoryDoc>("LeadStageHistory", {
      lead: lead._id,
      fromStage: previousStage,
      toStage: "Client Onboarding",
      changedBy: session.name,
      notes: `Converted lead to client (${client.clientName})`,
    });

    await createNotification({
      type: "sales_update",
      title: "Lead Converted to Client",
      message: `${client.clientName} converted with project value ₹${projectValue.toLocaleString("en-IN")}.`,
      entityType: "Client",
      entityId: client._id,
      severity: "success",
    });

    await logAudit({
      action: "CONVERT_CLIENT",
      entityType: "Client",
      entityId: client._id,
      summary: `Converted lead ${lead.companyName} into client ${client.clientName}`,
      performedBy: session.name,
    });

    return NextResponse.json({ client, lead: updatedLead }, { status: 201 });
  } catch (err) {
    console.error("Convert lead error:", err);
    return NextResponse.json({ error: "Failed to convert lead" }, { status: 500 });
  }
}
