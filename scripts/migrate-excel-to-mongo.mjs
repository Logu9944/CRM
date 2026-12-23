import fs from "node:fs";
import path from "node:path";
import XLSX from "xlsx";
import { MongoClient } from "mongodb";

function loadEnvLocal() {
  const envPath = path.join(process.cwd(), ".env.local");
  if (!fs.existsSync(envPath)) return;
  for (const line of fs.readFileSync(envPath, "utf8").split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq === -1) continue;
    const k = trimmed.slice(0, eq).trim();
    const v = trimmed.slice(eq + 1).trim();
    if (!process.env[k]) process.env[k] = v;
  }
}

const JSON_FIELDS = new Set(["onboardingChecklist", "paymentHistory", "metadata"]);
const BOOL_FIELDS = new Set(["isArchived", "isRead"]);
const NUM_FIELDS = new Set([
  "monthlyTarget",
  "expectedValue",
  "amount",
  "localFileSize",
  "projectValue",
  "amountPaid",
  "remainingBalance",
  "revenueTarget",
  "leadsTarget",
  "callsTarget",
  "meetingsTarget",
  "dealsTarget",
]);

function parseRow(raw) {
  const out = { ...raw };
  for (const [k, v] of Object.entries(out)) {
    if (JSON_FIELDS.has(k)) {
      if (typeof v === "string" && v.trim()) {
        try {
          out[k] = JSON.parse(v);
        } catch {
          out[k] = k === "metadata" ? {} : [];
        }
      } else {
        out[k] = k === "metadata" ? {} : [];
      }
    } else if (BOOL_FIELDS.has(k)) {
      out[k] = String(v).toLowerCase() === "true";
    } else if (NUM_FIELDS.has(k)) {
      out[k] = Number(v) || 0;
    } else if (v === "") {
      out[k] =
        k.endsWith("Date") ||
        k.endsWith("At") ||
        k === "assignedEmployee" ||
        k === "employee" ||
        k === "lead" ||
        k === "convertedClientId"
          ? null
          : "";
    }
  }
  return out;
}

async function main() {
  loadEnvLocal();
  const uri = process.env.MONGODB_URI;
  if (!uri) throw new Error("MONGODB_URI is not set in .env.local");

  const client = new MongoClient(uri);
  await client.connect();
  const db = client.db("levroun_saleshub");
  console.log("Connected to MongoDB Atlas: levroun_saleshub");

  const mainPath = path.join(process.cwd(), "data", "levroun_saleshub.xlsx");
  if (fs.existsSync(mainPath)) {
    const wb = XLSX.read(fs.readFileSync(mainPath), { type: "buffer" });
    for (const sheetName of wb.SheetNames) {
      const rawRows = XLSX.utils.sheet_to_json(wb.Sheets[sheetName], {
        defval: "",
        raw: false,
      });
      const docs = rawRows.map(parseRow);
      const col = db.collection(sheetName);
      await col.deleteMany({});
      if (docs.length > 0) {
        await col.insertMany(docs);
      }
      console.log(`  Migrated ${sheetName}: ${docs.length} rows`);
    }
  }

  const csPath = path.join(process.cwd(), "data", "call_sheet.xlsx");
  if (fs.existsSync(csPath)) {
    const wb = XLSX.read(fs.readFileSync(csPath), { type: "buffer" });
    const ws = wb.Sheets.CallSheet || wb.Sheets[wb.SheetNames[0]];
    if (ws) {
      const rawRows = XLSX.utils.sheet_to_json(ws, { defval: "", raw: false });
      const docs = rawRows.map((r) => ({ ...r, _id: r.id || String(Math.random()) }));
      const col = db.collection("CallSheet");
      await col.deleteMany({});
      if (docs.length > 0) {
        await col.insertMany(docs);
      }
      console.log(`  Migrated CallSheet: ${docs.length} rows`);
    }
  }

  await client.close();
  console.log("Migration complete!");
}

main().catch((err) => {
  console.error("Migration failed:", err);
  process.exit(1);
});
