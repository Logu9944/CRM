"use client";

import React, { useEffect, useState } from "react";
import {
  FileSpreadsheet,
  History,
  Download,
  ExternalLink,
  RefreshCw,
  Copy,
  Check,
  Inbox,
  HardDrive,
} from "lucide-react";
import { Select } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { ErrorBanner, SuccessBanner } from "@/components/ui/states";
import { formatDateTime } from "@/lib/utils";

interface AuditRow {
  _id: string;
  action: string;
  entityType: string;
  summary: string;
  performedBy: string;
  createdAt: string;
}

interface SheetInfo {
  spreadsheetId: string;
  url: string;
  webhookConfigured: boolean;
  counts: Record<string, number>;
}

interface DriveConfig {
  workspaceFolderUrl: string;
  workspaceFolderId: string;
  defaultSharing: "private" | "view" | "comment" | "edit";
  connectedAccount: string;
  oauthConfigured: boolean;
  status: string;
}

export default function SettingsPage() {
  const [dbStatus, setDbStatus] = useState<"checking" | "connected" | "disconnected">("checking");
  const [dbFile, setDbFile] = useState("data/levroun_saleshub.xlsx");
  const [logs, setLogs] = useState<AuditRow[]>([]);
  const [sheetInfo, setSheetInfo] = useState<SheetInfo | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [syncMsg, setSyncMsg] = useState("");
  const [syncErr, setSyncErr] = useState("");
  const [copiedScript, setCopiedScript] = useState(false);
  const [driveConfig, setDriveConfig] = useState<DriveConfig>({
    workspaceFolderUrl: "",
    workspaceFolderId: "",
    defaultSharing: "view",
    connectedAccount: "",
    oauthConfigured: false,
    status: "not_linked",
  });
  const [driveSaving, setDriveSaving] = useState(false);
  const [driveMsg, setDriveMsg] = useState("");
  const [driveErr, setDriveErr] = useState("");

  const webhookScript = `function onFormSubmit(e) {
  var sheetUrl = "https://YOUR-PUBLIC-CRM-URL/api/webhooks/google-form";
  var data = {};
  if (e && e.namedValues) {
    for (var key in e.namedValues) {
      data[key] = e.namedValues[key].join(", ");
    }
  }
  UrlFetchApp.fetch(sheetUrl, {
    method: "post",
    contentType: "application/json",
    payload: JSON.stringify(data),
    muteHttpExceptions: true
  });
}`;

  useEffect(() => {
    fetch("/api/health")
      .then(async (r) => {
        setDbStatus(r.ok ? "connected" : "disconnected");
        const d = await r.json().catch(() => null);
        if (d?.file) setDbFile(d.file);
      })
      .catch(() => setDbStatus("disconnected"));
    fetch("/api/audit-logs")
      .then((r) => r.json())
      .then((d) => setLogs(d.logs || []))
      .catch(() => {});
    fetch("/api/sheets")
      .then((r) => r.json())
      .then((d) => setSheetInfo(d))
      .catch(() => {});
    fetch("/api/drive/config")
      .then((r) => r.json())
      .then((d) => {
        if (d && typeof d === "object") setDriveConfig((prev) => ({ ...prev, ...d }));
      })
      .catch(() => {});
  }, []);

  async function handleSaveDrive(e: React.FormEvent) {
    e.preventDefault();
    setDriveSaving(true);
    setDriveErr("");
    setDriveMsg("");
    try {
      const res = await fetch("/api/drive/config", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(driveConfig),
      });
      const data = await res.json();
      if (!res.ok) setDriveErr(data.error || "Failed to save Drive settings");
      else {
        setDriveConfig((prev) => ({ ...prev, ...data }));
        setDriveMsg("Google Drive workspace folder saved.");
      }
    } catch {
      setDriveErr("Network error while saving Drive settings.");
    } finally {
      setDriveSaving(false);
    }
  }

  async function handlePushSync() {
    setSyncing(true);
    setSyncErr("");
    setSyncMsg("");
    try {
      const res = await fetch("/api/sheets", { method: "POST" });
      const data = await res.json();
      if (!res.ok) setSyncErr(data.error || "Sync failed");
      else setSyncMsg(`Synced ${data.tabsSynced} tabs to Google Sheets.`);
    } catch {
      setSyncErr("Network error during sync.");
    } finally {
      setSyncing(false);
    }
  }

  return (
    <div className="space-y-5 max-w-4xl">
      <div>
        <h2 className="text-2xl font-bold tracking-tight text-slate-900">
          Settings, Excel & Google Sheets
        </h2>
        <p className="text-xs text-slate-500">
          Manage your Excel workbook backup, Google Sheets sync link, and activity audit logs.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <FileSpreadsheet className="h-4 w-4 text-emerald-600" />
              Excel (.xlsx) Database
            </CardTitle>
            <CardDescription>Primary local workbook storing all 12 CRM sheets</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 text-xs">
            <div className="flex items-center justify-between">
              <span className="text-slate-600">Status</span>
              <Badge
                variant={
                  dbStatus === "connected"
                    ? "green"
                    : dbStatus === "disconnected"
                    ? "red"
                    : "amber"
                }
              >
                {dbStatus === "connected"
                  ? "Ready"
                  : dbStatus === "disconnected"
                  ? "Error"
                  : "Checking..."}
              </Badge>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-600">Access Mode</span>
              <Badge variant="blue">Direct Access (No Login)</Badge>
            </div>
            <div className="rounded-xl bg-slate-50 border border-slate-200 px-3 py-2 font-mono text-[11px] text-slate-700 break-all">
              {dbFile}
            </div>
            <a href="/api/excel/download" className="inline-block">
              <Button variant="outline" size="sm" type="button">
                <Download className="h-3.5 w-3.5" />
                Download Excel Backup (.xlsx)
              </Button>
            </a>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <FileSpreadsheet className="h-4 w-4 text-blue-600" />
              Google Sheets Sync
            </CardTitle>
            <CardDescription>Connected Levroun SalesHub CRM spreadsheet</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 text-xs">
            <ErrorBanner message={syncErr} />
            <SuccessBanner message={syncMsg} />
            <div className="flex items-center justify-between">
              <span className="text-slate-600">Google Sheet</span>
              <Badge variant={sheetInfo?.spreadsheetId ? "green" : "amber"}>
                {sheetInfo?.spreadsheetId ? "Linked" : "Not Linked"}
              </Badge>
            </div>
            {sheetInfo?.spreadsheetId && (
              <div className="rounded-xl bg-slate-50 border border-slate-200 px-3 py-2 font-mono text-[11px] text-slate-700 break-all">
                ID: {sheetInfo.spreadsheetId}
              </div>
            )}
            <div className="flex flex-wrap gap-2">
              {sheetInfo?.url && (
                <a href={sheetInfo.url} target="_blank" rel="noreferrer">
                  <Button variant="outline" size="sm" type="button">
                    <ExternalLink className="h-3.5 w-3.5" />
                    Open Google Sheet
                  </Button>
                </a>
              )}
              <Button
                size="sm"
                type="button"
                onClick={handlePushSync}
                disabled={syncing || !sheetInfo?.webhookConfigured}
              >
                <RefreshCw className={`h-3.5 w-3.5 ${syncing ? "animate-spin" : ""}`} />
                {syncing ? "Syncing..." : "Push Sync Now"}
              </Button>
            </div>
            {!sheetInfo?.webhookConfigured && (
              <p className="text-[11px] text-slate-400">
                To enable in-app Push Sync, add <code className="text-slate-600">GOOGLE_SHEETS_WEBHOOK_URL</code> in <code className="text-slate-600">.env.local</code>.
              </p>
            )}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <HardDrive className="h-4 w-4 text-blue-600" />
            Integrations — Google Drive (Quotations)
          </CardTitle>
          <CardDescription>
            Link your workspace / client Drive folder to attach and share quotations on Proposals and Clients
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant={driveConfig.status === "linked" ? "green" : "amber"}>
              Folder: {driveConfig.status === "linked" ? "Linked" : "Not Linked"}
            </Badge>
            <Badge variant={driveConfig.oauthConfigured ? "green" : "slate"}>
              OAuth: {driveConfig.oauthConfigured ? "Configured" : "Env Vars Pending"}
            </Badge>
            {driveConfig.workspaceFolderId && (
              <span className="font-mono text-[11px] text-slate-500">
                ID: {driveConfig.workspaceFolderId}
              </span>
            )}
          </div>
          <ErrorBanner message={driveErr} />
          <SuccessBanner message={driveMsg} />
          <form onSubmit={handleSaveDrive} className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="sm:col-span-2 space-y-1">
              <label className="text-[11px] font-medium text-slate-700">
                Workspace / Client Quotations Folder URL or ID
              </label>
              <input
                type="text"
                value={driveConfig.workspaceFolderUrl}
                onChange={(e) =>
                  setDriveConfig({ ...driveConfig, workspaceFolderUrl: e.target.value })
                }
                placeholder="https://drive.google.com/drive/folders/..."
                className="flex h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
              />
            </div>
            <div className="space-y-1">
              <label className="text-[11px] font-medium text-slate-700">
                Connected Google Account Email
              </label>
              <input
                type="email"
                value={driveConfig.connectedAccount}
                onChange={(e) =>
                  setDriveConfig({ ...driveConfig, connectedAccount: e.target.value })
                }
                placeholder="sales@levroun.com"
                className="flex h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
              />
            </div>
            <div className="space-y-1">
              <label className="text-[11px] font-medium text-slate-700">
                Default Sharing Permission
              </label>
              <Select
                value={driveConfig.defaultSharing}
                onChange={(e) =>
                  setDriveConfig({
                    ...driveConfig,
                    defaultSharing: e.target.value as DriveConfig["defaultSharing"],
                  })
                }
              >
                <option value="view">Anyone with link — Viewer</option>
                <option value="comment">Anyone with link — Commenter</option>
                <option value="edit">Anyone with link — Editor</option>
                <option value="private">Private (restricted)</option>
              </Select>
            </div>
            <div className="sm:col-span-2 flex flex-wrap items-center gap-2 pt-1">
              <Button type="submit" size="sm" disabled={driveSaving}>
                {driveSaving ? "Saving..." : "Save Drive Settings"}
              </Button>
              {driveConfig.workspaceFolderUrl && (
                <a
                  href={driveConfig.workspaceFolderUrl}
                  target="_blank"
                  rel="noreferrer"
                >
                  <Button type="button" size="sm" variant="outline">
                    <ExternalLink className="h-3.5 w-3.5" /> Open Drive Folder
                  </Button>
                </a>
              )}
            </div>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Inbox className="h-4 w-4 text-violet-600" />
            Google Form Integration
          </CardTitle>
          <CardDescription>
            Automatically send every Google Form submission straight into Leads
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-slate-600">Webhook Endpoint</span>
            <code className="rounded-lg bg-slate-100 px-2.5 py-1 text-[11px] font-mono text-slate-800">
              POST /api/webhooks/google-form
            </code>
          </div>
          <ol className="list-decimal list-inside space-y-1 text-slate-600">
            <li>Open your Google Form → <strong>Responses</strong> → <strong>Link to Sheets</strong>.</li>
            <li>In the linked sheet, click <strong>Extensions → Apps Script</strong> and paste the script below.</li>
            <li>Replace <code className="text-slate-800">YOUR-PUBLIC-CRM-URL</code> with your live/tunnel URL, then add a trigger: <strong>On form submit</strong>.</li>
          </ol>
          <div className="relative">
            <pre className="overflow-x-auto rounded-xl border border-slate-200 bg-slate-900 p-3.5 text-[11px] text-slate-100 leading-relaxed">
              {webhookScript}
            </pre>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => {
                navigator.clipboard.writeText(webhookScript);
                setCopiedScript(true);
                setTimeout(() => setCopiedScript(false), 2000);
              }}
              className="absolute right-2.5 top-2.5 h-7 bg-white/95"
            >
              {copiedScript ? (
                <>
                  <Check className="h-3 w-3 text-emerald-600" /> Copied
                </>
              ) : (
                <>
                  <Copy className="h-3 w-3" /> Copy Script
                </>
              )}
            </Button>
          </div>
          <p className="text-[11px] text-slate-400">
            Supports flexible field names: <strong>Shop Name / Company Name</strong>, <strong>Name / Contact Person</strong>, <strong>Phone / Mobile</strong>, <strong>Email</strong>, <strong>Location / City</strong>, <strong>Service</strong>, <strong>Budget</strong>, and <strong>Notes / Message</strong>.
          </p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <History className="h-4 w-4 text-blue-600" />
            Recent Audit Logs
          </CardTitle>
          <CardDescription>Recorded actions across Levroun SalesHub</CardDescription>
        </CardHeader>
        <CardContent>
          {logs.length === 0 ? (
            <p className="text-xs text-slate-400 py-6 text-center">No audit logs recorded yet.</p>
          ) : (
            <div className="divide-y divide-slate-100 max-h-96 overflow-y-auto">
              {logs.map((log) => (
                <div key={log._id} className="py-2.5 flex items-start justify-between gap-3 text-xs">
                  <div>
                    <div className="font-medium text-slate-900">{log.summary}</div>
                    <div className="text-[11px] text-slate-400">
                      {log.performedBy} • {log.entityType}
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <Badge variant="slate">{log.action}</Badge>
                    <div className="mt-1 text-[10px] text-slate-400">
                      {formatDateTime(log.createdAt)}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
