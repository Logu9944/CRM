import { findById, insertOne, readSheet, updateById } from "./excel-db";
import type { ClientDoc, LeadDoc, ProposalDoc } from "./types";
import { DEFAULT_ONBOARDING_CHECKLIST } from "./constants";
import { createNotification, logAudit } from "./audit";

export async function ensureClientFromLead(params: {
  leadId: string;
  proposal?: ProposalDoc | null;
  performedBy?: string;
}): Promise<{ client: ClientDoc | null; created: boolean }> {
  const lead = await findById<LeadDoc>("Leads", params.leadId);
  if (!lead || lead.isArchived) return { client: null, created: false };

  const allClients = await readSheet<ClientDoc>("Clients");
  const existing = allClients.find(
    (c) =>
      !c.isArchived &&
      (c.lead === lead._id || (lead.convertedClientId && c._id === lead.convertedClientId))
  );

  const dealAmount =
    params.proposal && params.proposal.amount > 0
      ? params.proposal.amount
      : lead.expectedValue || 0;
  const serviceName =
    params.proposal?.serviceName || lead.requiredService || "General Service";
  const proposalNumber = params.proposal?.proposalNumber || "";

  if (existing) {
    const nextValue = Math.max(existing.projectValue || 0, dealAmount);
    const amountPaid = existing.amountPaid || 0;
    const remainingBalance = Math.max(0, nextValue - amountPaid);
    const paymentStatus =
      nextValue > 0 && remainingBalance === 0
        ? "Paid"
        : amountPaid > 0
        ? "Partial"
        : existing.paymentStatus === "Pending" || !existing.paymentStatus
        ? "Unpaid"
        : existing.paymentStatus;

    const updated = await updateById<ClientDoc>("Clients", existing._id, {
      projectValue: nextValue,
      remainingBalance,
      paymentStatus,
      servicePurchased: existing.servicePurchased || serviceName,
      ...(proposalNumber ? { proposalNumber } : {}),
      ...(params.proposal?.driveUrl && !existing.driveUrl
        ? {
            driveUrl: params.proposal.driveUrl,
            driveFileId: params.proposal.driveFileId || "",
            driveFolderId: params.proposal.driveFolderId || "",
            driveFileName: params.proposal.driveFileName || "",
            driveSharing: params.proposal.driveSharing || "view",
            driveSyncStatus: params.proposal.driveSyncStatus || "linked",
          }
        : {}),
    });

    if (lead.convertedClientId !== existing._id) {
      await updateById("Leads", lead._id, { convertedClientId: existing._id });
    }
    return { client: updated ?? existing, created: false };
  }

  const client = await insertOne<ClientDoc>("Clients", {
    lead: lead._id,
    proposalNumber,
    clientName: lead.companyName || lead.contactPerson || "New Client",
    contactPerson: lead.contactPerson || lead.companyName || "",
    phone: lead.phone || "",
    email: lead.email || "",
    companyLocation: lead.location || "",
    businessType: lead.businessType || "",
    servicePurchased: serviceName,
    projectValue: dealAmount,
    amountPaid: 0,
    remainingBalance: dealAmount,
    paymentHistory: [],
    assignedEmployee: lead.assignedEmployee || null,
    conversionDate: new Date().toISOString(),
    paymentStatus: "Unpaid",
    onboardingStatus: "In Progress",
    onboardingChecklist: DEFAULT_ONBOARDING_CHECKLIST.map((label) => ({
      label,
      completed: false,
      completedAt: null,
    })),
    notes: lead.notes || "",
    driveUrl: params.proposal?.driveUrl || "",
    driveFolderId: params.proposal?.driveFolderId || "",
    driveFileId: params.proposal?.driveFileId || "",
    driveFileName: params.proposal?.driveFileName || "",
    driveSharing: params.proposal?.driveSharing || "view",
    driveSyncStatus: params.proposal?.driveUrl ? "linked" : "not_linked",
    isArchived: false,
  });

  await updateById("Leads", lead._id, {
    convertedClientId: client._id,
    stage: "Client Onboarding",
    lastActivityAt: new Date().toISOString(),
  });

  await createNotification({
    type: "sales_update",
    title: "New Client in Onboarding",
    message: `${client.clientName}${proposalNumber ? ` (${proposalNumber})` : ""} moved to Client Onboarding — Total value ₹${dealAmount.toLocaleString("en-IN")}.`,
    entityType: "Client",
    entityId: client._id,
    severity: "success",
  });

  await logAudit({
    action: "AUTO_CONVERT_CLIENT",
    entityType: "Client",
    entityId: client._id,
    summary: `Auto-created onboarding client ${client.clientName}${proposalNumber ? ` from ${proposalNumber}` : ""}`,
    performedBy: params.performedBy || "Admin",
  });

  return { client, created: true };
}
