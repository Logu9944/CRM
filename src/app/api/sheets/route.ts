import { NextResponse } from "next/server";
import { requireSession } from "@/lib/auth";
import { SHEET_NAMES, readSheet } from "@/lib/excel-db";

export async function GET() {
  const { error } = await requireSession();
  if (error) return error;

  const spreadsheetId = process.env.GOOGLE_SHEETS_SPREADSHEET_ID || "";
  const url =
    process.env.GOOGLE_SHEETS_URL ||
    (spreadsheetId
      ? `https://docs.google.com/spreadsheets/d/${spreadsheetId}/edit`
      : "");
  const webhookConfigured = Boolean(process.env.GOOGLE_SHEETS_WEBHOOK_URL);

  const counts: Record<string, number> = {};
  for (const name of SHEET_NAMES) {
    const rows = await readSheet(name);
    counts[name] = rows.length;
  }

  return NextResponse.json({
    spreadsheetId,
    url,
    webhookConfigured,
    counts,
  });
}

export async function POST() {
  const { error } = await requireSession();
  if (error) return error;

  const webhookUrl = process.env.GOOGLE_SHEETS_WEBHOOK_URL;
  if (!webhookUrl) {
    return NextResponse.json(
      {
        error:
          "GOOGLE_SHEETS_WEBHOOK_URL is not configured yet. Download the Excel (.xlsx) backup to import into Google Sheets, or add a Google Apps Script Web App URL in .env.local for one-click push sync.",
      },
      { status: 400 }
    );
  }

  try {
    const sheets: Record<string, Record<string, unknown>[]> = {};
    for (const name of SHEET_NAMES) {
      if (name === "AdminUsers") continue; // never send password hashes externally
      sheets[name] = await readSheet(name);
    }

    const res = await fetch(webhookUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "sync_all",
        syncedAt: new Date().toISOString(),
        sheets,
      }),
    });

    if (!res.ok) {
      const text = await res.text();
      return NextResponse.json(
        { error: `Google Sheets webhook returned ${res.status}: ${text.slice(0, 200)}` },
        { status: 502 }
      );
    }

    return NextResponse.json({
      success: true,
      syncedAt: new Date().toISOString(),
      tabsSynced: Object.keys(sheets).length,
    });
  } catch (err) {
    console.error("Google Sheets sync error:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to sync with Google Sheets" },
      { status: 500 }
    );
  }
}
