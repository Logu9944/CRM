"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  X,
  ChevronLeft,
  ChevronRight,
  Phone,
  MessageCircle,
  Mail,
  ExternalLink,
  Loader2,
  MapPin,
  Clock,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { InitialAvatar } from "@/components/ui/visuals";
import { LEAD_STAGES, STAGE_COLORS } from "@/lib/constants";
import { formatCurrency, formatDate, formatDateTime } from "@/lib/utils";
import { buildMailtoUrl, buildTelUrl, buildWhatsAppUrl } from "@/lib/comm";

interface DrawerLeadData {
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
    assignedEmployee?: { name: string; employeeId: string } | null;
    createdAt: string;
  };
  history: { _id: string; fromStage?: string; toStage: string; changedBy: string; notes?: string; createdAt: string }[];
  calls: { _id: string; callDate: string; callTime: string; callType: string; outcome: string; discussionNotes?: string; employee?: { name?: string } }[];
  followUps: { _id: string; followUpDate: string; followUpTime: string; reason: string; status: string }[];
}

export function LeadDetailDrawer({
  leadId,
  onClose,
  onStageChange,
  hasPrev,
  hasNext,
  onPrev,
  onNext,
  positionLabel,
}: {
  leadId: string | null;
  onClose: () => void;
  onStageChange: (leadId: string, stage: string) => void;
  hasPrev: boolean;
  hasNext: boolean;
  onPrev: () => void;
  onNext: () => void;
  positionLabel?: string;
}) {
  const [data, setData] = useState<DrawerLeadData | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!leadId) {
      setData(null);
      return;
    }
    let cancelled = false;
    setLoading(true);
    fetch(`/api/leads/${leadId}`)
      .then((r) => r.json())
      .then((json) => {
        if (!cancelled && json?.lead) setData(json);
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [leadId]);

  useEffect(() => {
    if (!leadId) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      if (e.key === "ArrowRight" && hasNext) onNext();
      if (e.key === "ArrowLeft" && hasPrev) onPrev();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [leadId, hasPrev, hasNext, onPrev, onNext, onClose]);

  if (!leadId) return null;

  const lead = data?.lead;
  const displayName = lead?.companyName || lead?.contactPerson || "Untitled Lead";
  const telUrl = lead ? buildTelUrl(lead.phone) : null;
  const waUrl = lead
    ? buildWhatsAppUrl({
        phone: lead.phone,
        contactPerson: lead.contactPerson,
        companyName: lead.companyName,
        service: lead.requiredService,
      })
    : null;
  const mailUrl = lead
    ? buildMailtoUrl({
        email: lead.email,
        contactPerson: lead.contactPerson,
        companyName: lead.companyName,
        service: lead.requiredService,
      })
    : null;

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div
        className="fixed inset-0 bg-slate-900/25 backdrop-blur-[1px]"
        onClick={onClose}
      />
      <aside className="relative z-10 flex h-full w-full max-w-md flex-col border-l border-slate-200 bg-white shadow-2xl">
        {/* Sticky Drawer Header with Prev/Next navigation */}
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5 bg-white">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={onPrev}
              disabled={!hasPrev}
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer"
              title="Previous lead (←)"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={onNext}
              disabled={!hasNext}
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer"
              title="Next lead (→)"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
            {positionLabel && (
              <span className="ml-1.5 text-[11px] font-medium text-slate-400">
                {positionLabel}
              </span>
            )}
          </div>
          <div className="flex items-center gap-1.5">
            <Link
              href={`/leads/${leadId}`}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-[11px] font-medium text-slate-600 hover:bg-slate-50"
            >
              Full Page <ExternalLink className="h-3 w-3" />
            </Link>
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
              aria-label="Close drawer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {loading && !lead ? (
            <div className="flex flex-col items-center justify-center py-20 text-slate-400">
              <Loader2 className="h-5 w-5 animate-spin text-blue-600 mb-2" />
              <span className="text-xs">Loading lead details...</span>
            </div>
          ) : lead ? (
            <>
              <div className="flex items-start gap-3">
                <InitialAvatar name={displayName} size="lg" />
                <div className="min-w-0 flex-1">
                  <h3 className="text-base font-bold text-slate-900 leading-snug">
                    {displayName}
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {lead.contactPerson || "—"} {lead.phone ? `• ${lead.phone}` : ""}
                  </p>
                  {lead.location && (
                    <div className="mt-1 inline-flex items-center gap-1 text-[11px] text-slate-400">
                      <MapPin className="h-3 w-3" /> {lead.location}
                    </div>
                  )}
                </div>
              </div>

              {/* One-click Communicate Bar */}
              <div className="grid grid-cols-3 gap-2">
                {telUrl ? (
                  <a
                    href={telUrl}
                    className="flex items-center justify-center gap-1.5 rounded-xl border border-blue-200 bg-blue-50/70 py-2 text-xs font-semibold text-blue-700 hover:bg-blue-100"
                  >
                    <Phone className="h-3.5 w-3.5" /> Call
                  </a>
                ) : (
                  <div className="flex items-center justify-center gap-1.5 rounded-xl border border-slate-100 bg-slate-50 py-2 text-xs text-slate-300">
                    <Phone className="h-3.5 w-3.5" /> Call
                  </div>
                )}
                {waUrl ? (
                  <a
                    href={waUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="flex items-center justify-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50/70 py-2 text-xs font-semibold text-emerald-700 hover:bg-emerald-100"
                  >
                    <MessageCircle className="h-3.5 w-3.5" /> WhatsApp
                  </a>
                ) : (
                  <div className="flex items-center justify-center gap-1.5 rounded-xl border border-slate-100 bg-slate-50 py-2 text-xs text-slate-300">
                    <MessageCircle className="h-3.5 w-3.5" /> WhatsApp
                  </div>
                )}
                {mailUrl ? (
                  <a
                    href={mailUrl}
                    className="flex items-center justify-center gap-1.5 rounded-xl border border-violet-200 bg-violet-50/70 py-2 text-xs font-semibold text-violet-700 hover:bg-violet-100"
                  >
                    <Mail className="h-3.5 w-3.5" /> Email
                  </a>
                ) : (
                  <div className="flex items-center justify-center gap-1.5 rounded-xl border border-slate-100 bg-slate-50 py-2 text-xs text-slate-300">
                    <Mail className="h-3.5 w-3.5" /> Email
                  </div>
                )}
              </div>

              {/* Stage Selector + Metadata */}
              <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-4 space-y-3 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-500 font-medium">Stage</span>
                  <select
                    value={lead.stage}
                    onChange={(e) => {
                      const nextStage = e.target.value;
                      setData((prev) =>
                        prev ? { ...prev, lead: { ...prev.lead, stage: nextStage } } : prev
                      );
                      onStageChange(lead._id, nextStage);
                    }}
                    className={`rounded-full border px-2.5 py-1 text-[11px] font-semibold cursor-pointer focus:outline-none ${
                      STAGE_COLORS[lead.stage] || "bg-white"
                    }`}
                  >
                    {LEAD_STAGES.map((s) => (
                      <option key={s} value={s} className="bg-white text-slate-900">
                        {s}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-500 font-medium">Expected Value</span>
                  <span className="font-bold text-slate-900">
                    {lead.expectedValue > 0 ? formatCurrency(lead.expectedValue) : "—"}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-500 font-medium">Service</span>
                  <span className="font-medium text-slate-800">{lead.requiredService || "—"}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-500 font-medium">Owner</span>
                  <span className="font-medium text-slate-800">
                    {lead.assignedEmployee?.name || "Unassigned"}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-500 font-medium">Source</span>
                  <span className="font-medium text-slate-800">{lead.source || "—"}</span>
                </div>
              </div>

              {lead.notes && (
                <div className="space-y-1 text-xs">
                  <div className="font-semibold text-slate-800">Notes</div>
                  <p className="text-slate-600 rounded-xl border border-slate-100 bg-slate-50/50 p-3 leading-relaxed">
                    {lead.notes}
                  </p>
                </div>
              )}

              {/* Recent Calls */}
              <div className="space-y-2">
                <div className="text-xs font-semibold text-slate-800">
                  Recent Calls ({data?.calls.length || 0})
                </div>
                {!data?.calls.length ? (
                  <p className="text-[11px] text-slate-400">No calls recorded yet.</p>
                ) : (
                  data.calls.slice(0, 4).map((c) => (
                    <div key={c._id} className="rounded-xl border border-slate-200/80 p-2.5 text-xs">
                      <div className="flex items-center justify-between">
                        <span className="font-medium text-slate-900">{c.callType}</span>
                        <Badge variant="blue">{c.outcome}</Badge>
                      </div>
                      {c.discussionNotes && (
                        <p className="mt-1 text-slate-600 text-[11px]">{c.discussionNotes}</p>
                      )}
                      <div className="mt-1 text-[10px] text-slate-400">
                        {formatDate(c.callDate)} • {c.callTime}
                      </div>
                    </div>
                  ))
                )}
              </div>

              {/* Stage History */}
              <div className="space-y-2">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-800">
                  <Clock className="h-3.5 w-3.5 text-blue-600" />
                  Stage History
                </div>
                <div className="space-y-2">
                  {(data?.history || []).slice(0, 6).map((h) => (
                    <div key={h._id} className="border-l-2 border-blue-200 pl-3 text-[11px]">
                      <div className="font-semibold text-slate-800">
                        {h.fromStage ? `${h.fromStage} → ${h.toStage}` : h.toStage}
                      </div>
                      <div className="text-slate-400">
                        {h.changedBy} • {formatDateTime(h.createdAt)}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </>
          ) : null}
        </div>
      </aside>
    </div>
  );
}
