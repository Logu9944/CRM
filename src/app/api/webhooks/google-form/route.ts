import { NextRequest, NextResponse } from "next/server";
import { insertOne } from "@/lib/excel-db";
import type { LeadDoc, LeadStageHistoryDoc } from "@/lib/types";
import { createNotification, logAudit } from "@/lib/audit";

function normalizeKey(k: string): string {
  return k.toLowerCase().replace(/[^a-z0-9]/g, "");
}

function pick(obj: Record<string, unknown>, ...keys: string[]): string {
  const map = new Map<string, unknown>();
  for (const [k, v] of Object.entries(obj)) {
    map.set(normalizeKey(k), v);
  }
  for (const key of keys) {
    const val = map.get(normalizeKey(key));
    if (Array.isArray(val)) {
      const joined = val.map((x) => String(x ?? "").trim()).filter(Boolean).join(", ");
      if (joined) return joined;
    } else if (val !== undefined && val !== null && String(val).trim() !== "") {
      return String(val).trim();
    }
  }
  return "";
}

export async function GET() {
  return NextResponse.json({
    status: "ok",
    endpoint: "/api/webhooks/google-form",
    method: "POST",
    secretRequired: Boolean(process.env.GOOGLE_FORM_WEBHOOK_SECRET),
  });
}

export async function POST(request: NextRequest) {
  try {
    const expectedSecret = (process.env.GOOGLE_FORM_WEBHOOK_SECRET || "").trim();
    if (expectedSecret) {
      const headerSecret = request.headers.get("x-webhook-secret") || "";
      const { searchParams } = new URL(request.url);
      const querySecret = searchParams.get("secret") || "";
      if (headerSecret !== expectedSecret && querySecret !== expectedSecret) {
        return NextResponse.json({ error: "Invalid webhook secret." }, { status: 401 });
      }
    }

    const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
    if (!body || typeof body !== "object") {
      return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
    }

    const companyName = pick(
      body,
      "companyName",
      "company",
      "shopName",
      "shop",
      "storeName",
      "businessName",
      "organization"
    );
    const contactPerson = pick(
      body,
      "contactPerson",
      "contactName",
      "fullName",
      "name",
      "yourName",
      "customerName"
    );
    const phone = pick(
      body,
      "phone",
      "phoneNumber",
      "mobile",
      "mobileNumber",
      "whatsapp",
      "contactNumber"
    );
    const email = pick(body, "email", "emailAddress", "yourEmail").toLowerCase();
    const location = pick(body, "location", "city", "address", "companyLocation");
    const businessType = pick(body, "businessType", "industry", "category");
    const requiredService = pick(
      body,
      "requiredService",
      "service",
      "interestedIn",
      "product",
      "requirement"
    );
    const notes = pick(body, "notes", "message", "comments", "description", "remarks");
    const rawValue = pick(body, "expectedValue", "budget", "value", "amount").replace(
      /[,₹\s]/g,
      ""
    );
    const expectedValue = rawValue ? Math.max(0, Number(rawValue) || 0) : 0;

    if (!companyName && !contactPerson && !phone && !email) {
      return NextResponse.json(
        { error: "Submission is empty — no recognizable lead fields found." },
        { status: 400 }
      );
    }

    const now = new Date().toISOString();
    const lead = await insertOne<LeadDoc>("Leads", {
      companyName,
      contactPerson,
      phone,
      email,
      location,
      businessType,
      requiredService,
      source: "Google Form",
      assignedEmployee: null,
      stage: "New Lead",
      expectedValue,
      notes,
      lastActivityAt: now,
      nextFollowUpDate: null,
      convertedClientId: null,
      isArchived: false,
    });

    await insertOne<LeadStageHistoryDoc>("LeadStageHistory", {
      lead: lead._id,
      fromStage: null,
      toStage: "New Lead",
      changedBy: "Google Form",
      notes: "Lead created automatically from Google Form submission",
    });

    const displayName = companyName || contactPerson || phone || email;
    await createNotification({
      type: "sales_update",
      title: "New Google Form Lead",
      message: `${displayName}${requiredService ? ` — ${requiredService}` : ""}`,
      entityType: "Lead",
      entityId: lead._id,
      severity: "success",
    });

    await logAudit({
      action: "CREATE",
      entityType: "Lead",
      entityId: lead._id,
      summary: `New lead from Google Form: ${displayName}`,
      performedBy: "Google Form",
    });

    return NextResponse.json({ success: true, leadId: lead._id }, { status: 201 });
  } catch (err) {
    console.error("Google Form webhook error:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to save Google Form lead" },
      { status: 500 }
    );
  }
}
