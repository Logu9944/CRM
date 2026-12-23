import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import * as XLSX from "xlsx";
import { IS_VERCEL, resolveWritableDataFile } from "./runtime-paths";
import {
  isMongoEnabled,
  mongoDeleteById,
  mongoFindById,
  mongoInsertOne,
  mongoReadCollection,
  mongoUpdateById,
} from "./mongo-store";

export const SHEET_NAMES = [
  "AdminUsers",
  "Employees",
  "Leads",
  "CallActivities",
  "FollowUps",
  "Meetings",
  "Proposals",
  "Clients",
  "SalesTargets",
  "LeadStageHistory",
  "Notifications",
  "AuditLogs",
] as const;

export type SheetName = (typeof SHEET_NAMES)[number];

const JSON_FIELDS: Partial<Record<SheetName, string[]>> = {
  Clients: ["onboardingChecklist", "paymentHistory"],
  AuditLogs: ["metadata"],
};

const BOOLEAN_FIELDS: Partial<Record<SheetName, string[]>> = {
  Employees: ["isArchived"],
  Leads: ["isArchived"],
  Proposals: ["isArchived"],
  Clients: ["isArchived"],
  Notifications: ["isRead"],
};

const NUMBER_FIELDS: Partial<Record<SheetName, string[]>> = {
  Employees: ["monthlyTarget"],
  Leads: ["expectedValue"],
  Proposals: ["amount", "localFileSize"],
  Clients: ["projectValue", "amountPaid", "remainingBalance"],
  SalesTargets: [
    "revenueTarget",
    "leadsTarget",
    "callsTarget",
    "meetingsTarget",
    "dealsTarget",
  ],
};

export function getExcelFilePath(): string {
  const configured = process.env.EXCEL_DB_PATH;
  if (!IS_VERCEL && configured && configured.trim()) {
    return path.isAbsolute(configured)
      ? configured
      : path.join(process.cwd(), configured);
  }
  return resolveWritableDataFile("levroun_saleshub.xlsx");
}

function ensureDir(filePath: string) {
  const dir = path.dirname(filePath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
}

function createEmptyWorkbook(): XLSX.WorkBook {
  const wb = XLSX.utils.book_new();
  for (const name of SHEET_NAMES) {
    const ws = XLSX.utils.json_to_sheet([]);
    XLSX.utils.book_append_sheet(wb, ws, name);
  }
  return wb;
}

function loadWorkbook(): XLSX.WorkBook {
  const filePath = getExcelFilePath();
  ensureDir(filePath);
  if (!fs.existsSync(filePath)) {
    const wb = createEmptyWorkbook();
    writeWorkbookAtomic(wb, filePath);
    return wb;
  }
  const buffer = fs.readFileSync(filePath);
  const wb = XLSX.read(buffer, { type: "buffer" });
  let changed = false;
  for (const name of SHEET_NAMES) {
    if (!wb.Sheets[name]) {
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet([]), name);
      changed = true;
    }
  }
  if (changed) {
    writeWorkbookAtomic(wb, filePath);
  }
  return wb;
}

function sleepSync(ms: number) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    // brief busy wait for Windows antivirus/reader lock release
  }
}

function writeWorkbookAtomic(wb: XLSX.WorkBook, filePath: string) {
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
        // Brief backoff so concurrent reader / Windows Defender releases handle
        sleepSync(attempt * 60);
        continue;
      }
      break;
    }
  }

  // Fallback on Windows when rename is blocked by a transient handle
  try {
    fs.copyFileSync(tmpPath, filePath);
    try {
      fs.unlinkSync(tmpPath);
    } catch {
      // ignore temp cleanup failure
    }
    return;
  } catch (copyErr) {
    lastErr = copyErr;
  }

  try {
    if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath);
  } catch {
    // ignore
  }

  const code = (lastErr as NodeJS.ErrnoException)?.code;
  if (code === "EPERM" || code === "EBUSY" || code === "EACCES") {
    throw new Error(
      "data/levroun_saleshub.xlsx is currently locked by another program (such as Microsoft Excel). Please close the Excel file and try again."
    );
  }
  throw lastErr;
}

// Global promise queue so ALL Next.js route bundles serialize reads/writes safely
declare global {
  // eslint-disable-next-line no-var
  var _excelDbLock: Promise<unknown> | undefined;
}

function withLock<T>(fn: () => T | Promise<T>): Promise<T> {
  const prev = globalThis._excelDbLock ?? Promise.resolve();
  const next = prev.then(() => fn());
  globalThis._excelDbLock = next.catch(() => {});
  return next;
}

function serializeRow(sheet: SheetName, row: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  const jsonSet = new Set(JSON_FIELDS[sheet] ?? []);
  for (const [k, v] of Object.entries(row)) {
    if (v === undefined) continue;
    if (v === null) {
      out[k] = "";
    } else if (v instanceof Date) {
      out[k] = v.toISOString();
    } else if (jsonSet.has(k) || typeof v === "object") {
      out[k] = JSON.stringify(v);
    } else if (typeof v === "boolean") {
      out[k] = v ? "true" : "false";
    } else {
      out[k] = v;
    }
  }
  return out;
}

function deserializeRow<T>(sheet: SheetName, raw: Record<string, unknown>): T {
  const out: Record<string, unknown> = { ...raw };
  const jsonSet = new Set(JSON_FIELDS[sheet] ?? []);
  const boolSet = new Set(BOOLEAN_FIELDS[sheet] ?? []);
  const numSet = new Set(NUMBER_FIELDS[sheet] ?? []);

  for (const key of Object.keys(out)) {
    const val = out[key];
    if (jsonSet.has(key)) {
      if (typeof val === "string" && val.trim()) {
        try {
          out[key] = JSON.parse(val);
        } catch {
          out[key] = key === "onboardingChecklist" ? [] : {};
        }
      } else if (!val) {
        out[key] = key === "onboardingChecklist" ? [] : {};
      }
    } else if (boolSet.has(key)) {
      if (typeof val === "boolean") out[key] = val;
      else if (typeof val === "string") out[key] = val.toLowerCase() === "true";
      else out[key] = Boolean(val);
    } else if (numSet.has(key)) {
      out[key] = Number(val) || 0;
    } else if (val === "") {
      out[key] = key.endsWith("Date") || key.endsWith("At") || key === "assignedEmployee" || key === "employee" || key === "lead" || key === "convertedClientId"
        ? null
        : "";
    }
  }
  return out as T;
}

export async function readSheet<T = Record<string, unknown>>(
  sheet: SheetName
): Promise<T[]> {
  if (isMongoEnabled()) {
    return mongoReadCollection<T>(sheet);
  }
  return withLock(() => {
    const wb = loadWorkbook();
    const ws = wb.Sheets[sheet];
    if (!ws) return [];
    const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(ws, {
      defval: "",
      raw: false,
    });
    return rows.map((r) => deserializeRow<T>(sheet, r));
  });
}

export async function insertOne<T extends Record<string, unknown>>(
  sheet: SheetName,
  data: Omit<T, "_id" | "createdAt" | "updatedAt"> & { _id?: string; createdAt?: string; updatedAt?: string }
): Promise<T> {
  if (isMongoEnabled()) {
    const now = new Date().toISOString();
    const record = {
      _id: data._id || crypto.randomUUID(),
      ...data,
      createdAt: data.createdAt || now,
      updatedAt: data.updatedAt || now,
    } as Record<string, unknown> & { _id: string };
    await mongoInsertOne(sheet, record);
    return record as T;
  }
  return withLock(() => {
    const wb = loadWorkbook();
    const ws = wb.Sheets[sheet];
    const rows = ws
      ? XLSX.utils.sheet_to_json<Record<string, unknown>>(ws, { defval: "", raw: false })
      : [];
    const now = new Date().toISOString();
    const record = {
      _id: data._id || crypto.randomUUID(),
      ...data,
      createdAt: data.createdAt || now,
      updatedAt: data.updatedAt || now,
    } as Record<string, unknown>;

    rows.push(serializeRow(sheet, record));
    wb.Sheets[sheet] = XLSX.utils.json_to_sheet(rows);
    writeWorkbookAtomic(wb, getExcelFilePath());
    return deserializeRow<T>(sheet, serializeRow(sheet, record));
  });
}

export async function findById<T = Record<string, unknown>>(
  sheet: SheetName,
  id: string
): Promise<T | null> {
  if (isMongoEnabled()) {
    return mongoFindById<T>(sheet, id);
  }
  const rows = await readSheet<T & { _id: string }>(sheet);
  return rows.find((r) => String(r._id) === String(id)) ?? null;
}

export async function updateById<T = Record<string, unknown>>(
  sheet: SheetName,
  id: string,
  patch: Record<string, unknown>
): Promise<T | null> {
  if (isMongoEnabled()) {
    return mongoUpdateById<T>(sheet, id, patch);
  }
  return withLock(() => {
    const wb = loadWorkbook();
    const ws = wb.Sheets[sheet];
    if (!ws) return null;
    const rows = XLSX.utils
      .sheet_to_json<Record<string, unknown>>(ws, { defval: "", raw: false })
      .map((r) => deserializeRow<Record<string, unknown>>(sheet, r));

    const idx = rows.findIndex((r) => String(r._id) === String(id));
    if (idx === -1) return null;

    const updated = {
      ...rows[idx],
      ...patch,
      _id: rows[idx]._id,
      updatedAt: new Date().toISOString(),
    };
    rows[idx] = updated;
    wb.Sheets[sheet] = XLSX.utils.json_to_sheet(
      rows.map((r) => serializeRow(sheet, r))
    );
    writeWorkbookAtomic(wb, getExcelFilePath());
    return updated as T;
  });
}

export async function updateMany(
  sheet: SheetName,
  predicate: (row: Record<string, unknown>) => boolean,
  patch: Record<string, unknown>
): Promise<number> {
  if (isMongoEnabled()) {
    const rows = await mongoReadCollection<Record<string, unknown>>(sheet);
    let count = 0;
    for (const row of rows) {
      if (predicate(row) && row._id) {
        await mongoUpdateById(sheet, String(row._id), patch);
        count++;
      }
    }
    return count;
  }
  return withLock(() => {
    const wb = loadWorkbook();
    const ws = wb.Sheets[sheet];
    if (!ws) return 0;
    const rows = XLSX.utils
      .sheet_to_json<Record<string, unknown>>(ws, { defval: "", raw: false })
      .map((r) => deserializeRow<Record<string, unknown>>(sheet, r));

    let count = 0;
    const now = new Date().toISOString();
    for (let i = 0; i < rows.length; i++) {
      if (predicate(rows[i])) {
        rows[i] = { ...rows[i], ...patch, updatedAt: now };
        count++;
      }
    }
    if (count > 0) {
      wb.Sheets[sheet] = XLSX.utils.json_to_sheet(
        rows.map((r) => serializeRow(sheet, r))
      );
      writeWorkbookAtomic(wb, getExcelFilePath());
    }
    return count;
  });
}

export async function deleteById(sheet: SheetName, id: string): Promise<boolean> {
  if (isMongoEnabled()) {
    return mongoDeleteById(sheet, id);
  }
  return withLock(() => {
    const wb = loadWorkbook();
    const ws = wb.Sheets[sheet];
    if (!ws) return false;
    const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(ws, {
      defval: "",
      raw: false,
    });
    const next = rows.filter((r) => String(r._id) !== String(id));
    if (next.length === rows.length) return false;
    wb.Sheets[sheet] = XLSX.utils.json_to_sheet(next);
    writeWorkbookAtomic(wb, getExcelFilePath());
    return true;
  });
}

export function getExcelBuffer(): Buffer {
  const filePath = getExcelFilePath();
  if (!fs.existsSync(filePath)) {
    const wb = createEmptyWorkbook();
    writeWorkbookAtomic(wb, filePath);
  }
  return fs.readFileSync(filePath);
}

export function isValidId(id: string | undefined | null): boolean {
  return Boolean(id && id.trim().length > 0);
}
