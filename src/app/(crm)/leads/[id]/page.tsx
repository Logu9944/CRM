"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import {
  ArrowLeft,
  ArrowUpRight,
  Phone,
  PhoneCall,
  Mail,
  MapPin,
  CalendarDays,
  CalendarClock,
  FileText,
  GitCommitHorizontal,
  MessageCircle,
} from "lucide-react";
import { buildMailtoUrl, buildTelUrl, buildWhatsAppUrl } from "@/lib/comm";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { InitialAvatar } from "@/components/ui/visuals";
import { ErrorBanner, LoadingState, SuccessBanner } from "@/components/ui/states";
import { formatCurrency, formatDate, formatDateTime } from "@/lib/utils";
import { LEAD_STAGES, STAGE_COLORS } from "@/lib/constants";

interface LeadDetail {
  lead: {
    _id: string;
    companyName: string;
    contactPerson: string;
    phone: string;
    email?: string;
    location?: string;
    businessType?: string;
    requiredService: string;
    source: string;
    stage: string;
    expectedValue: number;
    notes?: string;
    convertedClientId?: string | null;
    assignedEmployee?: { name: string; employeeId: string; designation: string } | null;
    createdAt: string;
  };
  history: { _id: string; fromStage?: string; toStage: string; changedBy: string; notes?: string; createdAt: string }[];
  calls: { _id: string; callDate: string; callTime: string; callType: string; outcome: string; discussionNotes?: string; employee?: { name?: string } }[];
  followUps: { _id: string; followUpDate: string; followUpTime: string; reason: string; status: string; employee?: { name?: string } }[];
  meetings: { _id: string; meetingDate: string; meetingTime: string; agenda: string; status: string; meetingType: string; employee?: { name?: string } }[];
  proposals: { _id: string; proposalNumber: string; serviceName: string; amount: number; status: string; createdAt?: string }[];
}

interface TimelineEntry {
  id: string;
  kind: "call" | "meeting" | "followup" | "proposal" | "stage";
  title: string;
  subtitle: string;
  badge?: string;
  date: string;
  owner?: string;
}

export default function LeadDetailPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const [data, setData] = useState<LeadDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  async function load() {
    setLoading(true);
    try {
      const res = await fetch(`/api/leads/${params.id}`);
      const json = await res.json();
      if (!res.ok) setError(json.error || "Failed to load lead");
      else setData(json);
    } catch {
      setError("Network error");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params.id]);

  async function handleConvert() {
    if (!data) return;
    if (!confirm(`Convert "${data.lead.companyName}" into a client?`)) return;
    const res = await fetch(`/api/leads/${data.lead._id}/convert`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ projectValue: data.lead.expectedValue || 0 }),
    });
    const json = await res.json();
    if (!res.ok) setError(json.error || "Failed to convert lead");
    else {
      setSuccess("Lead converted to client! Redirecting...");
      setTimeout(() => router.push("/clients"), 1000);
    }
  }

  const timeline = useMemo<TimelineEntry[]>(() => {
    if (!data) return [];
    const items: TimelineEntry[] = [
      ...data.calls.map((c) => ({
        id: `call-${c._id}`,
        kind: "call" as const,
        title: `Phone Call — ${c.callType}`,
        subtitle: c.discussionNotes || "Call activity logged",
        badge: c.outcome,
        date: c.callDate,
        owner: c.employee?.name,
      })),
      ...data.meetings.map((m) => ({
        id: `mt-${m._id}`,
        kind: "meeting" as const,
        title: `Meeting — ${m.meetingType}`,
        subtitle: `${m.agenda} (${m.meetingTime})`,
        badge: m.status,
        date: m.meetingDate,
        owner: m.employee?.name,
      })),
      ...data.followUps.map((f) => ({
        id: `fu-${f._id}`,
        kind: "followup" as const,
        title: `Follow-up Scheduled`,
        subtitle: `${f.reason} (${f.followUpTime})`,
        badge: f.status,
        date: f.followUpDate,
        owner: f.employee?.name,
      })),
      ...data.proposals.map((p) => ({
        id: `pr-${p._id}`,
        kind: "proposal" as const,
        title: `Proposal ${p.proposalNumber}`,
        subtitle: `${p.serviceName} — ${formatCurrency(p.amount)}`,
        badge: p.status,
        date: p.createdAt || data.lead.createdAt,
        owner: data.lead.assignedEmployee?.name,
      })),
      ...data.history.map((h) => ({
        id: `hs-${h._id}`,
        kind: "stage" as const,
        title: h.fromStage ? `Stage: ${h.fromStage} → ${h.toStage}` : `Stage: ${h.toStage}`,
        subtitle: h.notes || "",
        date: h.createdAt,
        owner: h.changedBy,
      })),
    ];
    return items.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
  }, [data]);

  if (loading) return <LoadingState label="Loading lead timeline..." />;
  if (error && !data) return <ErrorBanner message={error} />;
  if (!data) return null;

  const { lead } = data;
  const displayName = lead.companyName || lead.contactPerson || "Untitled Lead";
  const telUrl = buildTelUrl(lead.phone);
  const waUrl = buildWhatsAppUrl({
    phone: lead.phone,
    contactPerson: lead.contactPerson,
    companyName: lead.companyName,
    service: lead.requiredService,
  });
  const mailUrl = buildMailtoUrl({
    email: lead.email,
    contactPerson: lead.contactPerson,
    companyName: lead.companyName,
    service: lead.requiredService,
  });
  const stageIdx = LEAD_STAGES.indexOf(lead.stage as (typeof LEAD_STAGES)[number]);
  const progressPct =
    lead.stage === "Lost"
      ? 0
      : Math.max(10, Math.round(((stageIdx + 1) / (LEAD_STAGES.length - 1)) * 100));

  const iconStyle = (kind: TimelineEntry["kind"]) => {
    switch (kind) {
      case "call":
        return { icon: PhoneCall, box: "bg-cyan-50 text-cyan-600 border-cyan-200" };
      case "meeting":
        return { icon: CalendarDays, box: "bg-amber-50 text-amber-600 border-amber-200" };
      case "followup":
        return { icon: CalendarClock, box: "bg-violet-50 text-violet-600 border-violet-200" };
      case "proposal":
        return { icon: FileText, box: "bg-emerald-50 text-emerald-600 border-emerald-200" };
      default:
        return { icon: GitCommitHorizontal, box: "bg-blue-50 text-blue-600 border-blue-200" };
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-3">
        <Link
          href="/leads"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-blue-600"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Leads
        </Link>
        {!lead.convertedClientId && lead.stage !== "Lost" && (
          <Button variant="success" size="sm" onClick={handleConvert}>
            Convert to Client
            <ArrowUpRight className="h-3.5 w-3.5" />
          </Button>
        )}
      </div>

      <ErrorBanner message={error} />
      <SuccessBanner message={success} />

      {/* Two-column layout inspired by Image 5 (Activity Timeline + Sticky Account Card) */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
        {/* Left: Activity Timeline */}
        <div className="lg:col-span-2 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold tracking-tight text-slate-900">Activity Timeline</h2>
            <span className="text-xs text-slate-500">{timeline.length} events</span>
          </div>

          <div className="relative space-y-3.5">
            {timeline.length === 0 ? (
              <Card>
                <CardContent className="py-12 text-center text-xs text-slate-400">
                  No activities recorded yet.
                </CardContent>
              </Card>
            ) : (
              timeline.map((item, idx) => {
                const { icon: Icon, box } = iconStyle(item.kind);
                const featured = idx === 0;
                return (
                  <div key={item.id} className="flex gap-3.5">
                    <div className="hidden sm:flex flex-col items-end w-24 pt-3 shrink-0 text-[11px] text-slate-400">
                      <span className="font-semibold text-slate-600">{formatDate(item.date)}</span>
                    </div>
                    <div className="relative flex flex-col items-center">
                      <div
                        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border ${box} shadow-xs`}
                      >
                        <Icon className="h-4 w-4" />
                      </div>
                      {idx < timeline.length - 1 && (
                        <div className="w-px flex-1 bg-slate-200 my-1.5" />
                      )}
                    </div>
                    <div
                      className={`flex-1 rounded-2xl border p-4 transition-all ${
                        featured
                          ? "border-blue-300 bg-blue-50/40 shadow-[0_4px_16px_rgba(37,99,235,0.08)]"
                          : "border-slate-200/80 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.03)]"
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-sm font-semibold text-slate-900">{item.title}</span>
                        {item.badge && (
                          <Badge variant={featured ? "blue" : "slate"}>{item.badge}</Badge>
                        )}
                      </div>
                      {item.subtitle && (
                        <p className="mt-1 text-xs text-slate-600 leading-relaxed">
                          {item.subtitle}
                        </p>
                      )}
                      <div className="mt-2 flex items-center justify-between text-[11px] text-slate-400">
                        <span>{item.owner || "Admin"}</span>
                        <span>{formatDateTime(item.date)}</span>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Right: Sticky Account Summary Card */}
        <Card className="lg:sticky lg:top-24">
          <CardContent className="p-5 space-y-5">
            <div className="flex items-start gap-3">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-blue-600 to-indigo-600 text-sm font-bold text-white shadow-sm">
                {displayName.slice(0, 2).toUpperCase()}
              </div>
              <div className="min-w-0">
                <h3 className="text-base font-bold text-slate-900 leading-tight">
                  {displayName}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">{lead.businessType || lead.requiredService || "—"}</p>
              </div>
            </div>

            {/* One-click Communication Bar */}
            {(telUrl || waUrl || mailUrl) && (
              <div className="grid grid-cols-3 gap-2">
                {telUrl ? (
                  <a
                    href={telUrl}
                    className="flex flex-col items-center gap-1 rounded-xl border border-blue-200 bg-blue-50/70 py-2 text-[11px] font-semibold text-blue-700 hover:bg-blue-100 transition-colors"
                  >
                    <Phone className="h-4 w-4" /> Call
                  </a>
                ) : (
                  <div className="flex flex-col items-center gap-1 rounded-xl border border-slate-100 bg-slate-50 py-2 text-[11px] text-slate-300">
                    <Phone className="h-4 w-4" /> Call
                  </div>
                )}
                {waUrl ? (
                  <a
                    href={waUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="flex flex-col items-center gap-1 rounded-xl border border-emerald-200 bg-emerald-50/70 py-2 text-[11px] font-semibold text-emerald-700 hover:bg-emerald-100 transition-colors"
                  >
                    <MessageCircle className="h-4 w-4" /> WhatsApp
                  </a>
                ) : (
                  <div className="flex flex-col items-center gap-1 rounded-xl border border-slate-100 bg-slate-50 py-2 text-[11px] text-slate-300">
                    <MessageCircle className="h-4 w-4" /> WhatsApp
                  </div>
                )}
                {mailUrl ? (
                  <a
                    href={mailUrl}
                    className="flex flex-col items-center gap-1 rounded-xl border border-violet-200 bg-violet-50/70 py-2 text-[11px] font-semibold text-violet-700 hover:bg-violet-100 transition-colors"
                  >
                    <Mail className="h-4 w-4" /> Email
                  </a>
                ) : (
                  <div className="flex flex-col items-center gap-1 rounded-xl border border-slate-100 bg-slate-50 py-2 text-[11px] text-slate-300">
                    <Mail className="h-4 w-4" /> Email
                  </div>
                )}
              </div>
            )}

            <div className="grid grid-cols-2 gap-3.5 text-xs pt-3 border-t border-slate-100">
              <div>
                <div className="text-[11px] text-slate-400">Lifecycle Stage</div>
                <span
                  className={`mt-1 inline-block rounded-full border px-2 py-0.5 text-[10px] font-semibold ${
                    STAGE_COLORS[lead.stage] || ""
                  }`}
                >
                  {lead.stage}
                </span>
              </div>
              <div>
                <div className="text-[11px] text-slate-400">Account Owner</div>
                <div className="mt-1 flex items-center gap-1.5 font-medium text-slate-800">
                  <InitialAvatar name={lead.assignedEmployee?.name || "U"} size="sm" />
                  <span className="truncate">{lead.assignedEmployee?.name || "Unassigned"}</span>
                </div>
              </div>
              <div>
                <div className="text-[11px] text-slate-400">Deal Size</div>
                <div className="mt-0.5 text-sm font-bold text-slate-900">
                  {formatCurrency(lead.expectedValue)}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-slate-400">Source</div>
                <div className="mt-0.5 font-medium text-slate-800">{lead.source}</div>
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between text-[11px] mb-1.5">
                <span className="text-slate-500 font-medium">Pipeline Progress</span>
                <span className="font-bold text-slate-900">{progressPct}%</span>
              </div>
              <div className="h-2 w-full rounded-full bg-slate-100 overflow-hidden">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-blue-600 to-teal-500"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
            </div>

            <div className="space-y-2 text-xs pt-3 border-t border-slate-100">
              <div className="font-semibold text-slate-800">Contact Details</div>
              <div className="text-slate-700">{lead.contactPerson}</div>
              <div className="flex items-center gap-2 text-slate-500">
                <Phone className="h-3.5 w-3.5 text-slate-400" /> {lead.phone}
              </div>
              {lead.email && (
                <div className="flex items-center gap-2 text-slate-500">
                  <Mail className="h-3.5 w-3.5 text-slate-400" /> {lead.email}
                </div>
              )}
              {lead.location && (
                <div className="flex items-center gap-2 text-slate-500">
                  <MapPin className="h-3.5 w-3.5 text-slate-400" /> {lead.location}
                </div>
              )}
            </div>

            {lead.notes && (
              <div className="space-y-1 text-xs pt-3 border-t border-slate-100">
                <div className="font-semibold text-slate-800">Notes</div>
                <p className="text-slate-600 leading-relaxed">{lead.notes}</p>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
