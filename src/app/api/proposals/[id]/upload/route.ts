import fs from "node:fs";
import path from "node:path";
import { NextRequest, NextResponse } from "next/server";
import { requireSession } from "@/lib/auth";
import { findById, updateById } from "@/lib/excel-db";
import type { ProposalDoc } from "@/lib/types";
import { logAudit } from "@/lib/audit";
import { getProposalUploadsDir } from "@/lib/runtime-paths";

const UPLOAD_DIR = getProposalUploadsDir();
const MAX_FILE_SIZE = 10 * 1024 * 1024; // 10 MB
const ALLOWED_EXT = new Set([".pdf", ".doc", ".docx", ".xls", ".xlsx", ".png", ".jpg", ".jpeg"]);

function sanitizeFileName(name: string): string {
  return name.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 120);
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

    const formData = await request.formData();
    const file = formData.get("file");
    if (!file || !(file instanceof File)) {
      return NextResponse.json({ error: "Please select a file to upload." }, { status: 400 });
    }

    const ext = path.extname(file.name).toLowerCase();
    if (!ALLOWED_EXT.has(ext)) {
      return NextResponse.json(
        {
          error:
            "Unsupported file type. Allowed: PDF, DOC, DOCX, XLS, XLSX, PNG, JPG.",
        },
        { status: 400 }
      );
    }

    if (file.size > MAX_FILE_SIZE) {
      return NextResponse.json(
        { error: "File exceeds the 10 MB maximum upload limit." },
        { status: 400 }
      );
    }

    fs.mkdirSync(UPLOAD_DIR, { recursive: true });

    // Remove previous local file if replacing
    if (proposal.localFileName) {
      const oldPath = path.join(UPLOAD_DIR, `${id}_${sanitizeFileName(proposal.localFileName)}`);
      if (fs.existsSync(oldPath)) {
        try {
          fs.unlinkSync(oldPath);
        } catch {}
      }
    }

    const safeName = sanitizeFileName(file.name);
    const storedName = `${id}_${safeName}`;
    const fullPath = path.join(UPLOAD_DIR, storedName);
    const buffer = Buffer.from(await file.arrayBuffer());
    fs.writeFileSync(fullPath, buffer);

    const updated = await updateById<ProposalDoc>("Proposals", id, {
      attachmentType: "local",
      localFileName: file.name,
      localFileSize: file.size,
      localMimeType: file.type || "application/octet-stream",
      localStorageUrl: `/api/proposals/${id}/file`,
      localUploadedAt: new Date().toISOString(),
    });

    await logAudit({
      action: "UPLOAD_QUOTATION",
      entityType: "Proposal",
      entityId: id,
      summary: `Uploaded quotation file "${file.name}" for ${proposal.proposalNumber}`,
      performedBy: session.name,
    });

    return NextResponse.json({ proposal: updated });
  } catch (err) {
    console.error("Proposal upload error:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Upload failed" },
      { status: 500 }
    );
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
    const proposal = await findById<ProposalDoc>("Proposals", id);
    if (!proposal || proposal.isArchived) {
      return NextResponse.json({ error: "Proposal not found" }, { status: 404 });
    }

    if (proposal.localFileName) {
      const fullPath = path.join(
        UPLOAD_DIR,
        `${id}_${sanitizeFileName(proposal.localFileName)}`
      );
      if (fs.existsSync(fullPath)) {
        try {
          fs.unlinkSync(fullPath);
        } catch {}
      }
    }

    const updated = await updateById<ProposalDoc>("Proposals", id, {
      attachmentType: proposal.driveUrl ? "drive" : "",
      localFileName: "",
      localFileSize: 0,
      localMimeType: "",
      localStorageUrl: "",
      localUploadedAt: "",
    });

    await logAudit({
      action: "REMOVE_QUOTATION_FILE",
      entityType: "Proposal",
      entityId: id,
      summary: `Removed local quotation file from ${proposal.proposalNumber}`,
      performedBy: session.name,
    });

    return NextResponse.json({ proposal: updated });
  } catch (err) {
    console.error("Proposal delete file error:", err);
    return NextResponse.json({ error: "Failed to remove file" }, { status: 500 });
  }
}
