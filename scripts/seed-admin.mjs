import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import bcrypt from "bcryptjs";
import * as XLSX from "xlsx";

const SHEET_NAMES = [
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
];

function loadEnvLocal() {
  const envPath = path.join(process.cwd(), ".env.local");
  if (!fs.existsSync(envPath)) return;
  const content = fs.readFileSync(envPath, "utf8");
  for (const line of content.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eqIdx = trimmed.indexOf("=");
    if (eqIdx === -1) continue;
    const key = trimmed.slice(0, eqIdx).trim();
    const value = trimmed.slice(eqIdx + 1).trim();
    if (!process.env[key]) {
      process.env[key] = value;
    }
  }
}

async function main() {
  loadEnvLocal();
  const configured = process.env.EXCEL_DB_PATH;
  const filePath = configured
    ? path.isAbsolute(configured)
      ? configured
      : path.join(process.cwd(), configured)
    : path.join(process.cwd(), "data", "levroun_saleshub.xlsx");

  const username = (process.env.ADMIN_USERNAME || "admin").trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD;
  const name = (process.env.ADMIN_NAME || "Levroun Admin").trim();

  if (!password) {
    console.error("Error: ADMIN_PASSWORD is not set in .env.local or environment.");
    process.exit(1);
  }

  fs.mkdirSync(path.dirname(filePath), { recursive: true });

  let wb;
  if (fs.existsSync(filePath)) {
    wb = XLSX.read(fs.readFileSync(filePath), { type: "buffer" });
  } else {
    wb = XLSX.utils.book_new();
  }

  for (const sheetName of SHEET_NAMES) {
    if (!wb.Sheets[sheetName]) {
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet([]), sheetName);
    }
  }

  const ws = wb.Sheets["AdminUsers"];
  const rows = XLSX.utils.sheet_to_json(ws, { defval: "", raw: false });
  const passwordHash = await bcrypt.hash(password, 12);
  const now = new Date().toISOString();

  const existingIdx = rows.findIndex((r) => r.role === "admin");
  if (existingIdx !== -1) {
    rows[existingIdx] = {
      ...rows[existingIdx],
      username,
      name,
      passwordHash,
      updatedAt: now,
    };
    console.log(`Updated single admin account in Excel: ${username}`);
  } else {
    rows.push({
      _id: crypto.randomUUID(),
      username,
      name,
      passwordHash,
      role: "admin",
      lastLoginAt: "",
      createdAt: now,
      updatedAt: now,
    });
    console.log(`Created single admin account in Excel: ${username}`);
  }

  wb.Sheets["AdminUsers"] = XLSX.utils.json_to_sheet(rows);
  const tmpPath = `${filePath}.tmp`;
  fs.writeFileSync(tmpPath, XLSX.write(wb, { type: "buffer", bookType: "xlsx" }));
  fs.renameSync(tmpPath, filePath);
  console.log(`Excel database ready at: ${filePath}`);
}

main().catch((err) => {
  console.error("Seed failed:", err);
  process.exit(1);
});
