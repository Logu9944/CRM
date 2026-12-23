import { NextRequest, NextResponse } from "next/server";
import { requireSession } from "@/lib/auth";
import { findById, insertOne, updateById } from "@/lib/excel-db";
import type { LeadDoc, LeadStageHistoryDoc, ProposalDoc } from "@/lib/types";
import { proposalSchema } from "@/lib/validation";
import { extractDriveIds, normalizeDriveUrl } from "@/lib/drive-helper";
import { ensureClientFromLead } from "@/lib/client-sync";
import { logAudit } from "@/lib/audit";

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { session, error } = await requireSession();
  if (error) return error;

  const { id } = await context.params;
  try {
    const body = await request.json();
    const parsed = proposalSchema.partial().safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid update data" },
        { status: 400 }
      );
    }

    const updates: Record<string, unknown> = { ...parsed.data };
    if ("sentDate" in parsed.data) {
      updates.sentDate = parsed.data.sentDate ? new Date(parsed.data.sentDate).toISOString() : null;
    }
    if ("validUntil" in parsed.data) {
      updates.validUntil = parsed.data.validUntil ? new Date(parsed.data.validUntil).toISOString() : null;
    }
    if (updates.status === "Sent" && !updates.sentDate) {
      updates.sentDate = new Date().toISOString();
    }

    if ("driveUrl" in parsed.data) {
      const normalized = normalizeDriveUrl(parsed.data.driveUrl);
      const ids = extractDriveIds(normalized);
      updates.driveUrl = normalized;
      if (!updates.driveFileId && ids.fileId) updates.driveFileId = ids.fileId;
      if (!updates.driveFolderId && ids.folderId) updates.driveFolderId = ids.folderId;
      if (normalized && (!updates.driveSyncStatus || updates.driveSyncStatus === "not_linked")) {
        updates.driveSyncStatus = "linked";
      }
    }

    const proposal = await updateById<ProposalDoc>("Proposals", id, updates);
    if (!proposal) {
      return NextResponse.json({ error: "Proposal not found" }, { status: 404 });
    }

    if (proposal.lead && proposal.status === "Accepted") {
      const lead = await findById<LeadDoc>("Leads", proposal.lead);
      if (lead && lead.stage !== "Client Onboarding") {
        await updateById("Leads", lead._id, {
          stage: "Client Onboarding",
          lastActivityAt: new Date().toISOString(),
        });
        await insertOne<LeadStageHistoryDoc>("LeadStageHistory", {
          lead: lead._id,
          fromStage: lead.stage,
          toStage: "Client Onboarding",
          changedBy: session.name,
          notes: `Proposal ${proposal.proposalNumber} Accepted — auto-moved to Client Onboarding`,
        });
      }
      await ensureClientFromLead({
        leadId: proposal.lead,
        proposal,
        performedBy: session.name,
      });
    } else if (proposal.lead && proposal.status === "Sent") {
      const lead = await findById<LeadDoc>("Leads", proposal.lead);
      if (lead) {
        const targetStage = "Proposal Sent";
        if (
          lead.stage !== targetStage &&
          lead.stage !== "Client Onboarding" &&
          !["Negotiation", "Won"].includes(lead.stage)
        ) {
          await updateById("Leads", lead._id, {
            stage: targetStage,
            lastActivityAt: new Date().toISOString(),
          });
          await insertOne<LeadStageHistoryDoc>("LeadStageHistory", {
            lead: lead._id,
            fromStage: lead.stage,
            toStage: targetStage,
            changedBy: session.name,
            notes: `Proposal ${proposal.proposalNumber} marked ${proposal.status}`,
          });
        }
      }
    }

    await logAudit({
      action: "UPDATE",
      entityType: "Proposal",
      entityId: id,
      summary: `Updated proposal ${proposal.proposalNumber} (${proposal.status})`,
      performedBy: session.name,
    });

    return NextResponse.json({ proposal });
  } catch (err) {
    console.error("Proposal PATCH error:", err);
    return NextResponse.json({ error: "Failed to update proposal" }, { status: 500 });
  }
}

export async function DELETE(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { session, error } = await requireSession();
  if (error) return error;

  const { id } = await context.params;
  try {
    const proposal = await updateById<ProposalDoc>("Proposals", id, { isArchived: true });
    if (!proposal) {
      return NextResponse.json({ error: "Proposal not found" }, { status: 404 });
    }

    await logAudit({
      action: "ARCHIVE",
      entityType: "Proposal",
      entityId: id,
      summary: `Archived proposal ${proposal.proposalNumber}`,
      performedBy: session.name,
    });

    return NextResponse.json({ success: true });
  } catch (err) {
    console.error("Proposal DELETE error:", err);
    return NextResponse.json({ error: "Failed to archive proposal" }, { status: 500 });
  }
}
