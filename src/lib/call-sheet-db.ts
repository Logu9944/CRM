import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import * as XLSX from "xlsx";
import { IS_VERCEL, resolveWritableDataFile } from "./runtime-paths";
import { isMongoEnabled, mongoReadCollection, mongoReplaceAll } from "./mongo-store";

export const CALL_SHEET_STATUSES = [
  "Not Called",
  "Connected",
  "No Answer",
  "Busy",
  "Callback",
  "Interested",
  "Not Interested",
  "Wrong Number",
] as const;

export interface CallSheetRow {
  id: string;
  date: string;
  name: string;
  company: string;
  phone: string;
  status: string;
  notes: string;
  followUpDate: string;
  sentToLeadId?: string;
}

const SHEET_NAME = "CallSheet";

export function getCallSheetPath(): string {
  const configured = process.env.CALL_SHEET_DB_PATH;
  if (!IS_VERCEL && configured && configured.trim()) {
    return path.isAbsolute(configured)
      ? configured
      : path.join(process.cwd(), configured);
  }
  return resolveWritableDataFile("call_sheet.xlsx");
}

function ensureDir(filePath: string) {
  const dir = path.dirname(filePath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
}

function sleepSync(ms: number) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    // brief wait for Windows handle release
  }
}

function writeWorkbookSafe(wb: XLSX.WorkBook, filePath: string) {
  ensureDir(filePath);
  const tmpPath = `${filePath}.${process.pid}.${Date.now()}.${Math.random().toString(36).slice(2, 6)}.tmp`;
  const buf = XLSX.write(wb, { type: "buffer", bookType: "xlsx" }) as Buffer;
  fs.writeFileSync(tmpPath, buf);

  let lastErr: unknown = null;
  for (let attempt = 1; attempt <= 6; attempt++) {
    try {
      fs.renameSync(tmpPath, filePath);
      return;
    } catch (err) {
      lastErr = err;
      const code = (err as NodeJS.ErrnoException)?.code;
      if (code === "EPERM" || code === "EBUSY" || code === "EACCES") {
        sleepSync(attempt * 50);
        continue;
      }
      break;
    }
  }

  try {
    fs.copyFileSync(tmpPath, filePath);
    try {
      fs.unlinkSync(tmpPath);
    } catch {}
    return;
  } catch (copyErr) {
    lastErr = copyErr;
  }

  try {
    if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath);
  } catch {}
  throw lastErr;
}

declare global {
  // eslint-disable-next-line no-var
  var _callSheetLock: Promise<unknown> | undefined;
}

function withLock<T>(fn: () => T | Promise<T>): Promise<T> {
  const prev = globalThis._callSheetLock ?? Promise.resolve();
  const next = prev.then(() => fn());
  globalThis._callSheetLock = next.catch(() => {});
  return next;
}

function toCleanRow(raw: Record<string, unknown>): CallSheetRow {
  return {
    id: String(raw.id || crypto.randomUUID()),
    date: String(raw.date ?? ""),
    name: String(raw.name ?? ""),
    company: String(raw.company ?? ""),
    phone: String(raw.phone ?? ""),
    status: String(raw.status || "Not Called"),
    notes: String(raw.notes ?? ""),
    followUpDate: String(raw.followUpDate ?? ""),
    sentToLeadId: String(raw.sentToLeadId ?? ""),
  };
}

export async function readCallSheetRows(): Promise<CallSheetRow[]> {
  if (isMongoEnabled()) {
    const docs = await mongoReadCollection<Record<string, unknown>>(SHEET_NAME);
    if (docs.length === 0) {
      return Array.from({ length: 10 }, () => ({
        id: crypto.randomUUID(),
        date: "",
        name: "",
        company: "",
        phone: "",
        status: "Not Called",
        notes: "",
        followUpDate: "",
      }));
    }
    return docs.map(toCleanRow);
  }
  return withLock(() => {
    const filePath = getCallSheetPath();
    ensureDir(filePath);
    if (!fs.existsSync(filePath)) {
      const wb = XLSX.utils.book_new();
      const initial: CallSheetRow[] = Array.from({ length: 10 }, () => ({
        id: crypto.randomUUID(),
        date: "",
        name: "",
        company: "",
        phone: "",
        status: "Not Called",
        notes: "",
        followUpDate: "",
      }));
      const ws = XLSX.utils.json_to_sheet(initial);
      XLSX.utils.book_append_sheet(wb, ws, SHEET_NAME);
      writeWorkbookSafe(wb, filePath);
      return initial;
    }

    const wb = XLSX.read(fs.readFileSync(filePath), { type: "buffer" });
    const ws = wb.Sheets[SHEET_NAME] || wb.Sheets[wb.SheetNames[0]];
    if (!ws) return [];
    const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(ws, {
      defval: "",
      raw: false,
    });
    return rows.map(toCleanRow);
  });
}

export async function writeCallSheetRows(rows: CallSheetRow[]): Promise<CallSheetRow[]> {
  const cleaned = rows.map((r) => toCleanRow(r as unknown as Record<string, unknown>));
  if (isMongoEnabled()) {
    await mongoReplaceAll(
      SHEET_NAME,
      cleaned.map((r) => ({ ...r, _id: r.id }))
    );
    return cleaned;
  }
  return withLock(() => {
    const filePath = getCallSheetPath();
    const cleaned = rows.map((r) => toCleanRow(r as unknown as Record<string, unknown>));
    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.json_to_sheet(cleaned);
    ws["!cols"] = [
      { wch: 36 },
      { wch: 13 },
      { wch: 24 },
      { wch: 26 },
      { wch: 18 },
      { wch: 16 },
      { wch: 34 },
      { wch: 14 },
    ];
    XLSX.utils.book_append_sheet(wb, ws, SHEET_NAME);
    writeWorkbookSafe(wb, filePath);
    return cleaned;
  });
}

export function buildExportBuffer(rows: CallSheetRow[], format: "xlsx" | "csv"): Buffer {
  const exportRows = rows.map((r, idx) => ({
    "Row #": idx + 1,
    Date: r.date,
    "Name / Contact Person": r.name,
    "Company / Shop Name": r.company,
    "Phone Number": r.phone,
    "Call Status": r.status,
    "Notes / Remarks": r.notes,
    "Follow-up Date": r.followUpDate,
  }));
  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.json_to_sheet(exportRows);
  XLSX.utils.book_append_sheet(wb, ws, SHEET_NAME);
  if (format === "csv") {
    const csv = XLSX.utils.sheet_to_csv(ws);
    return Buffer.from(csv, "utf8");
  }
  return XLSX.write(wb, { type: "buffer", bookType: "xlsx" }) as Buffer;
}
