import fs from "node:fs";
import path from "node:path";
import { NextRequest, NextResponse } from "next/server";
import { requireSession } from "@/lib/auth";
import { findById } from "@/lib/excel-db";
import type { ProposalDoc } from "@/lib/types";
import { getProposalUploadsDir } from "@/lib/runtime-paths";

const UPLOAD_DIR = getProposalUploadsDir();

function sanitizeFileName(name: string): string {
  return name.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 120);
}

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { error } = await requireSession();
  if (error) return error;

  const { id } = await context.params;
  try {
    const proposal = await findById<ProposalDoc>("Proposals", id);
    if (!proposal || !proposal.localFileName) {
      return NextResponse.json({ error: "No local quotation file attached." }, { status: 404 });
    }

    const fullPath = path.join(
      UPLOAD_DIR,
      `${id}_${sanitizeFileName(proposal.localFileName)}`
    );
    if (!fs.existsSync(fullPath)) {
      return NextResponse.json({ error: "File not found on disk." }, { status: 404 });
    }

    const buffer = fs.readFileSync(fullPath);
    const { searchParams } = new URL(request.url);
    const download = searchParams.get("download") === "1";

    const asciiName = proposal.localFileName
      .replace(/[^\x20-\x7E]/g, "-")
      .replace(/"/g, "");
    const encodedName = encodeURIComponent(proposal.localFileName);
    const disposition = download ? "attachment" : "inline";

    return new NextResponse(new Uint8Array(buffer), {
      status: 200,
      headers: {
        "Content-Type": proposal.localMimeType || "application/octet-stream",
        "Content-Disposition": `${disposition}; filename="${asciiName}"; filename*=UTF-8''${encodedName}`,
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    console.error("Proposal file GET error:", err);
    return NextResponse.json({ error: "Failed to read file" }, { status: 500 });
  }
}
