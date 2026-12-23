import fs from "node:fs";
import path from "node:path";
import { NextRequest, NextResponse } from "next/server";
import { requireSession } from "@/lib/auth";
import { findById, readSheet, updateById } from "@/lib/excel-db";
import type { LeadDoc, ProposalDoc } from "@/lib/types";
import { logAudit } from "@/lib/audit";
import { getProposalUploadsDir, resolveWritableDataFile } from "@/lib/runtime-paths";

const UPLOAD_DIR = getProposalUploadsDir();

function sanitizeFileName(name: string): string {
  return name.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 120);
}

function getDriveConfigFolderId(): string {
  try {
    const cfgPath = resolveWritableDataFile("drive_config.json");
    if (fs.existsSync(cfgPath)) {
      const cfg = JSON.parse(fs.readFileSync(cfgPath, "utf8"));
      if (cfg?.workspaceFolderId) return String(cfg.workspaceFolderId);
    }
  } catch {}
  return process.env.GOOGLE_DRIVE_FOLDER_ID || "";
}

async function getAccessToken(): Promise<string | null> {
  if (process.env.GOOGLE_DRIVE_ACCESS_TOKEN?.trim()) {
    return process.env.GOOGLE_DRIVE_ACCESS_TOKEN.trim();
  }
  const clientId = process.env.GOOGLE_DRIVE_CLIENT_ID?.trim();
  const clientSecret = process.env.GOOGLE_DRIVE_CLIENT_SECRET?.trim();
  const refreshToken = process.env.GOOGLE_DRIVE_REFRESH_TOKEN?.trim();
  if (!clientId || !clientSecret || !refreshToken) return null;

  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: clientId,
      client_secret: clientSecret,
      refresh_token: refreshToken,
      grant_type: "refresh_token",
    }),
  });
  if (!res.ok) return null;
  const data = await res.json();
  return data.access_token || null;
}

async function findOrCreateFolder(
  token: string,
  name: string,
  parentId?: string
): Promise<string> {
  const escaped = name.replace(/'/g, "\\'");
  const queryParts = [
    `mimeType = 'application/vnd.google-apps.folder'`,
    `name = '${escaped}'`,
    `trashed = false`,
  ];
  if (parentId) queryParts.push(`'${parentId}' in parents`);

  const searchRes = await fetch(
    `https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(
      queryParts.join(" and ")
    )}&fields=files(id,name)&pageSize=1`,
    { headers: { Authorization: `Bearer ${token}` } }
  );
  if (searchRes.status === 401 || searchRes.status === 403) {
    throw Object.assign(new Error("Google Drive authentication expired."), {
      code: "DRIVE_AUTH_REQUIRED",
    });
  }
  if (!searchRes.ok) {
    throw new Error(`Drive folder search failed (${searchRes.status})`);
  }
  const searchData = await searchRes.json();
  if (searchData.files?.[0]?.id) {
    return String(searchData.files[0].id);
  }

  const createRes = await fetch(
    "https://www.googleapis.com/drive/v3/files?fields=id,name",
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        name,
        mimeType: "application/vnd.google-apps.folder",
        ...(parentId ? { parents: [parentId] } : {}),
      }),
    }
  );
  if (createRes.status === 401 || createRes.status === 403) {
    throw Object.assign(new Error("Google Drive authentication expired."), {
      code: "DRIVE_AUTH_REQUIRED",
    });
  }
  if (!createRes.ok) {
    throw new Error(`Drive folder creation failed (${createRes.status})`);
  }
  const created = await createRes.json();
  return String(created.id);
}

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { session, error } = await requireSession();
  if (error) return error;

  const { id } = await context.params;
  try {
    const proposal = await findById<ProposalDoc>("Proposals", id);
    if (!proposal || proposal.isArchived) {
      return NextResponse.json({ error: "Proposal not found" }, { status: 404 });
    }

    const body = await request.json().catch(() => ({}));
    const confirmDuplicate = Boolean(body.confirmDuplicate);

    if (!proposal.localFileName) {
      return NextResponse.json(
        { error: "Upload a local quotation file first before saving to Google Drive." },
        { status: 400 }
      );
    }

    // Duplicate PDF check across other customers' proposals
    const [allProposals, allLeads] = await Promise.all([
      readSheet<ProposalDoc>("Proposals"),
      readSheet<LeadDoc>("Leads"),
    ]);
    const leadMap = new Map(allLeads.map((l) => [l._id, l]));
    const conflict = allProposals.find(
      (p) =>
        !p.isArchived &&
        p._id !== id &&
        p.lead !== proposal.lead &&
        ((p.localFileName && p.localFileName.toLowerCase() === proposal.localFileName!.toLowerCase()) ||
          (p.driveFileName && p.driveFileName.toLowerCase() === proposal.localFileName!.toLowerCase()))
    );
    if (conflict && !confirmDuplicate) {
      const conflictLead = leadMap.get(conflict.lead);
      return NextResponse.json(
        {
          code: "DUPLICATE_FILE",
          conflictProposalNumber: conflict.proposalNumber,
          conflictCustomer: conflictLead?.companyName || conflictLead?.contactPerson || "another customer",
          error: `"${proposal.localFileName}" is already linked to ${conflict.proposalNumber} (${
            conflictLead?.companyName || "another customer"
          }). Confirm to attach it here anyway.`,
        },
        { status: 409 }
      );
    }

    const lead = leadMap.get(proposal.lead);
    const customerName = (lead?.companyName || lead?.contactPerson || "Customer").trim();
    const year = String(
      (proposal.sentDate || proposal.createdAt || new Date().toISOString()).slice(0, 4)
    );
    const folderPath = `Levroun Proposals / ${year} / ${proposal.proposalNumber} - ${customerName}`;

    const token = await getAccessToken();
    if (!token) {
      return NextResponse.json(
        {
          code: "DRIVE_AUTH_REQUIRED",
          folderPath,
          error:
            "Google Drive OAuth token is not connected or has expired. Reconnect Google Drive in Settings → Integrations (set GOOGLE_DRIVE_ACCESS_TOKEN or OAuth refresh credentials in .env.local), or paste the Drive share link directly.",
        },
        { status: 401 }
      );
    }

    const localPath = path.join(
      UPLOAD_DIR,
      `${id}_${sanitizeFileName(proposal.localFileName)}`
    );
    if (!fs.existsSync(localPath)) {
      return NextResponse.json({ error: "Local file not found on disk." }, { status: 404 });
    }
    const fileBytes = fs.readFileSync(localPath);

    // Create structured hierarchy: Levroun Proposals / [Year] / [Proposal #] - [Customer Name]
    const parentRoot = getDriveConfigFolderId() || undefined;
    const rootFolderId = await findOrCreateFolder(token, "Levroun Proposals", parentRoot);
    const yearFolderId = await findOrCreateFolder(token, year, rootFolderId);
    const dealFolderId = await findOrCreateFolder(
      token,
      `${proposal.proposalNumber} - ${customerName}`,
      yearFolderId
    );

    // Multipart upload to Google Drive v3
    const boundary = `levroun_${Date.now()}`;
    const metadata = JSON.stringify({
      name: proposal.localFileName,
      parents: [dealFolderId],
    });
    const mimeType = proposal.localMimeType || "application/pdf";

    const head = Buffer.from(
      `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${metadata}\r\n--${boundary}\r\nContent-Type: ${mimeType}\r\n\r\n`,
      "utf8"
    );
    const tail = Buffer.from(`\r\n--${boundary}--`, "utf8");
    const multipartBody = Buffer.concat([head, fileBytes, tail]);

    const uploadRes = await fetch(
      "https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,webViewLink",
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": `multipart/related; boundary=${boundary}`,
        },
        body: multipartBody,
      }
    );

    if (uploadRes.status === 401 || uploadRes.status === 403) {
      return NextResponse.json(
        {
          code: "DRIVE_AUTH_REQUIRED",
          folderPath,
          error:
            "Google Drive OAuth token expired or lacks permission. Please reconnect Google Drive in Settings → Integrations.",
        },
        { status: 401 }
      );
    }
    if (!uploadRes.ok) {
      const txt = await uploadRes.text();
      throw new Error(`Drive upload failed (${uploadRes.status}): ${txt.slice(0, 180)}`);
    }

    const uploaded = await uploadRes.json();
    const driveUrl =
      uploaded.webViewLink || `https://drive.google.com/file/d/${uploaded.id}/view`;

    const updated = await updateById<ProposalDoc>("Proposals", id, {
      attachmentType: "drive",
      driveFileId: String(uploaded.id),
      driveFolderId: dealFolderId,
      driveFileName: String(uploaded.name || proposal.localFileName),
      driveUrl,
      driveSyncStatus: "synced",
    });

    await logAudit({
      action: "DRIVE_UPLOAD",
      entityType: "Proposal",
      entityId: id,
      summary: `Uploaded "${proposal.localFileName}" to Google Drive (${folderPath})`,
      performedBy: session.name,
    });

    return NextResponse.json({
      proposal: updated,
      folderPath,
      fileId: uploaded.id,
      driveUrl,
      message: `Uploaded '${proposal.localFileName}' to ${proposal.proposalNumber}`,
    });
  } catch (err) {
    const code = (err as { code?: string })?.code;
    if (code === "DRIVE_AUTH_REQUIRED") {
      return NextResponse.json(
        {
          code: "DRIVE_AUTH_REQUIRED",
          error:
            "Google Drive OAuth token expired. Please reconnect Google Drive in Settings → Integrations.",
        },
        { status: 401 }
      );
    }
    console.error("Proposal Drive upload error:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to save to Google Drive" },
      { status: 500 }
    );
  }
}
