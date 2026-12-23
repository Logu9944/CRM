import fs from "node:fs";
import path from "node:path";
import { NextRequest, NextResponse } from "next/server";
import { requireSession } from "@/lib/auth";
import { extractDriveIds, normalizeDriveUrl } from "@/lib/drive-helper";
import { resolveWritableDataFile } from "@/lib/runtime-paths";

interface DriveConfig {
  workspaceFolderUrl: string;
  workspaceFolderId: string;
  defaultSharing: "private" | "view" | "comment" | "edit";
  connectedAccount: string;
  updatedAt: string;
}

const CONFIG_PATH = resolveWritableDataFile("drive_config.json");

function readConfig(): DriveConfig {
  const defaults: DriveConfig = {
    workspaceFolderUrl: process.env.GOOGLE_DRIVE_FOLDER_URL || "",
    workspaceFolderId: process.env.GOOGLE_DRIVE_FOLDER_ID || "",
    defaultSharing: "view",
    connectedAccount: "",
    updatedAt: "",
  };
  try {
    if (!fs.existsSync(CONFIG_PATH)) return defaults;
    const parsed = JSON.parse(fs.readFileSync(CONFIG_PATH, "utf8")) as Partial<DriveConfig>;
    return { ...defaults, ...parsed };
  } catch {
    return defaults;
  }
}

export async function GET() {
  const { error } = await requireSession();
  if (error) return error;

  const config = readConfig();
  const oauthConfigured = Boolean(
    process.env.GOOGLE_DRIVE_CLIENT_ID && process.env.GOOGLE_DRIVE_CLIENT_SECRET
  );
  return NextResponse.json({
    ...config,
    oauthConfigured,
    status: config.workspaceFolderId ? "linked" : "not_linked",
  });
}

export async function POST(request: NextRequest) {
  const { error } = await requireSession();
  if (error) return error;

  try {
    const body = await request.json();
    const current = readConfig();
    const rawUrl = String(body.workspaceFolderUrl ?? current.workspaceFolderUrl ?? "").trim();
    const ids = extractDriveIds(rawUrl);
    const folderId = String(body.workspaceFolderId || ids.folderId || ids.fileId || "").trim();
    const normalizedUrl = normalizeDriveUrl(rawUrl || folderId);

    const next: DriveConfig = {
      workspaceFolderUrl: normalizedUrl,
      workspaceFolderId: folderId,
      defaultSharing: ["private", "view", "comment", "edit"].includes(body.defaultSharing)
        ? body.defaultSharing
        : current.defaultSharing,
      connectedAccount: String(body.connectedAccount ?? current.connectedAccount ?? "").trim(),
      updatedAt: new Date().toISOString(),
    };

    fs.mkdirSync(path.dirname(CONFIG_PATH), { recursive: true });
    fs.writeFileSync(CONFIG_PATH, JSON.stringify(next, null, 2), "utf8");

    return NextResponse.json({
      ...next,
      oauthConfigured: Boolean(
        process.env.GOOGLE_DRIVE_CLIENT_ID && process.env.GOOGLE_DRIVE_CLIENT_SECRET
      ),
      status: next.workspaceFolderId ? "linked" : "not_linked",
    });
  } catch (err) {
    console.error("Drive config save error:", err);
    return NextResponse.json({ error: "Failed to save Drive settings" }, { status: 500 });
  }
}
