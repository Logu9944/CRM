import { NextRequest, NextResponse } from "next/server";
import { requireSession } from "@/lib/auth";
import { findById, insertOne, readSheet, updateById } from "@/lib/excel-db";
import type { EmployeeDoc, LeadDoc, LeadStageHistoryDoc, ProposalDoc } from "@/lib/types";
import { proposalSchema } from "@/lib/validation";
import { extractDriveIds, normalizeDriveUrl } from "@/lib/drive-helper";
import { ensureClientFromLead } from "@/lib/client-sync";
import { logAudit } from "@/lib/audit";

export async function GET(request: NextRequest) {
  const { error } = await requireSession();
  if (error) return error;

  try {
    const { searchParams } = new URL(request.url);
    const status = searchParams.get("status") || "";
    const search = (searchParams.get("search") || "").trim().toLowerCase();

    const [allProposals, leads, employees] = await Promise.all([
      readSheet<ProposalDoc>("Proposals"),
      readSheet<LeadDoc>("Leads"),
      readSheet<EmployeeDoc>("Employees"),
    ]);

    const leadMap = new Map(leads.map((l) => [l._id, l]));
    const empMap = new Map(employees.map((e) => [e._id, e]));

    let rows = allProposals
      .filter((p) => !p.isArchived)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

    if (status && status !== "all") rows = rows.filter((p) => p.status === status);
    if (search) {
      rows = rows.filter(
        (p) =>
          p.proposalNumber.toLowerCase().includes(search) ||
          p.serviceName.toLowerCase().includes(search)
      );
    }

    const populated = rows.map((p) => ({
      ...p,
      lead: leadMap.get(p.lead) ? { _id: p.lead, companyName: leadMap.get(p.lead)!.companyName, contactPerson: leadMap.get(p.lead)!.contactPerson } : undefined,
      employee: p.employee && empMap.get(p.employee) ? { _id: p.employee, name: empMap.get(p.employee)!.name } : null,
    }));

    return NextResponse.json({ proposals: populated });
  } catch (err) {
    console.error("Proposals GET error:", err);
    return NextResponse.json({ error: "Failed to load proposals" }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  const { session, error } = await requireSession();
  if (error) return error;

  try {
    const body = await request.json();
    const parsed = proposalSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid proposal data" },
        { status: 400 }
      );
    }

    const propNum = parsed.data.proposalNumber.toUpperCase();
    const all = await readSheet<ProposalDoc>("Proposals");
    if (all.some((p) => p.proposalNumber.toUpperCase() === propNum)) {
      return NextResponse.json(
        { error: `Proposal number "${propNum}" already exists.` },
        { status: 409 }
      );
    }

    const lead = await findById<LeadDoc>("Leads", parsed.data.lead);
    const employee = parsed.data.employee || lead?.assignedEmployee || null;

    const driveUrl = normalizeDriveUrl(parsed.data.driveUrl);
    const extracted = extractDriveIds(driveUrl);
    const driveFileId = parsed.data.driveFileId || extracted.fileId;
    const driveFolderId = parsed.data.driveFolderId || extracted.folderId;
    const driveSyncStatus =
      parsed.data.driveSyncStatus && parsed.data.driveSyncStatus !== "not_linked"
        ? parsed.data.driveSyncStatus
        : driveUrl || driveFileId || driveFolderId
        ? "linked"
        : "not_linked";

    const proposal = await insertOne<ProposalDoc>("Proposals", {
      proposalNumber: propNum,
      lead: parsed.data.lead,
      employee,
      serviceName: parsed.data.serviceName,
      amount: parsed.data.amount,
      sentDate: parsed.data.sentDate
        ? new Date(parsed.data.sentDate).toISOString()
        : parsed.data.status === "Sent"
        ? new Date().toISOString()
        : null,
      validUntil: parsed.data.validUntil ? new Date(parsed.data.validUntil).toISOString() : null,
      status: parsed.data.status || "Draft",
      notes: parsed.data.notes || "",
      driveUrl,
      driveFolderId,
      driveFileId,
      driveFileName: parsed.data.driveFileName || "",
      driveSharing: parsed.data.driveSharing || "view",
      driveSyncStatus,
      isArchived: false,
    });

    if (lead && parsed.data.status === "Accepted") {
      await ensureClientFromLead({
        leadId: lead._id,
        proposal,
        performedBy: session.name,
      });
    } else if (lead && parsed.data.status === "Sent") {
      const prevStage = lead.stage;
      const shouldMove = !["Negotiation", "Won", "Client Onboarding", "Lost"].includes(lead.stage);
      await updateById("Leads", lead._id, {
        lastActivityAt: new Date().toISOString(),
        ...(shouldMove ? { stage: "Proposal Sent" } : {}),
      });
      if (shouldMove) {
        await insertOne<LeadStageHistoryDoc>("LeadStageHistory", {
          lead: lead._id,
          fromStage: prevStage,
          toStage: "Proposal Sent",
          changedBy: session.name,
          notes: `Proposal ${propNum} sent`,
        });
      }
    }

    await logAudit({
      action: "CREATE",
      entityType: "Proposal",
      entityId: proposal._id,
      summary: `Created proposal ${propNum} (${proposal.status})`,
      performedBy: session.name,
    });

    return NextResponse.json({ proposal }, { status: 201 });
  } catch (err) {
    console.error("Proposals POST error:", err);
    return NextResponse.json({ error: "Failed to create proposal" }, { status: 500 });
  }
}
