"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  Plus,
  IndianRupee,
  Layers,
  TrendingUp,
  Trophy,
  ChevronLeft,
  ChevronRight,
  Search,
  ChevronDown,
} from "lucide-react";
import { LEAD_STAGES } from "@/lib/constants";
import { formatCurrency, formatDate } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent } from "@/components/ui/card";
import { InitialAvatar } from "@/components/ui/visuals";
import { ErrorBanner, LoadingState, SuccessBanner } from "@/components/ui/states";
import { LeadDetailDrawer } from "@/components/LeadDetailDrawer";

interface PipelineLead {
  _id: string;
  companyName: string;
  contactPerson: string;
  phone?: string;
  assignedEmployee?: { name: string } | null;
  expectedValue: number;
  stage: string;
  lastActivityAt: string;
  nextFollowUpDate?: string | null;
}

const INITIAL_COLUMN_LIMIT = 15;
const LOAD_MORE_STEP = 20;

const STAGE_ACCENTS: Record<string, { border: string; bar: string; badge: string; pct: number }> = {
  "New Lead": { border: "border-t-sky-500", bar: "bg-sky-500", badge: "bg-sky-50 text-sky-700", pct: 10 },
  Contacted: { border: "border-t-indigo-500", bar: "bg-indigo-500", badge: "bg-indigo-50 text-indigo-700", pct: 20 },
  Interested: { border: "border-t-blue-500", bar: "bg-blue-500", badge: "bg-blue-50 text-blue-700", pct: 32 },
  "Follow-up Required": { border: "border-t-amber-500", bar: "bg-amber-500", badge: "bg-amber-50 text-amber-700", pct: 40 },
  "Meeting Scheduled": { border: "border-t-violet-500", bar: "bg-violet-500", badge: "bg-violet-50 text-violet-700", pct: 52 },
  "Meeting Completed": { border: "border-t-purple-500", bar: "bg-purple-500", badge: "bg-purple-50 text-purple-700", pct: 64 },
  "Proposal Sent": { border: "border-t-cyan-500", bar: "bg-cyan-500", badge: "bg-cyan-50 text-cyan-700", pct: 76 },
  Negotiation: { border: "border-t-orange-500", bar: "bg-orange-500", badge: "bg-orange-50 text-orange-700", pct: 88 },
  Won: { border: "border-t-emerald-500", bar: "bg-emerald-500", badge: "bg-emerald-50 text-emerald-700", pct: 100 },
  "Client Onboarding": { border: "border-t-teal-500", bar: "bg-teal-500", badge: "bg-teal-50 text-teal-700", pct: 100 },
  Lost: { border: "border-t-rose-500", bar: "bg-rose-500", badge: "bg-rose-50 text-rose-700", pct: 100 },
};

export default function PipelinePage() {
  const boardRef = useRef<HTMLDivElement>(null);
  const [leads, setLeads] = useState<PipelineLead[]>([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [hoverStage, setHoverStage] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [columnLimits, setColumnLimits] = useState<Record<string, number>>({});
  const [selectedLeadId, setSelectedLeadId] = useState<string | null>(null);

  async function loadLeads() {
    setLoading(true);
    setError("");
    try {
      const res = await fetch("/api/leads");
      const data = await res.json();
      if (!res.ok) setError(data.error || "Failed to load pipeline");
      else setLeads(data.leads || []);
    } catch {
      setError("Network error while loading pipeline.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadLeads();
  }, []);

  async function moveLead(leadId: string, toStage: string) {
    const current = leads.find((l) => l._id === leadId);
    if (!current || current.stage === toStage) return;

    const prevStage = current.stage;
    setLeads((prev) => prev.map((l) => (l._id === leadId ? { ...l, stage: toStage } : l)));
    try {
      const res = await fetch(`/api/leads/${leadId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ stage: toStage }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => null);
        setLeads((prev) => prev.map((l) => (l._id === leadId ? { ...l, stage: prevStage } : l)));
        setError(data?.error || "Failed to update lead stage. Reverted.");
      } else {
        setSuccess(
          `Moved "${current.companyName || current.contactPerson || "Lead"}" to ${toStage}.`
        );
      }
    } catch {
      setLeads((prev) => prev.map((l) => (l._id === leadId ? { ...l, stage: prevStage } : l)));
      setError("Network error while updating lead stage.");
    }
  }

  function scrollBoard(direction: "left" | "right") {
    if (!boardRef.current) return;
    const offset = direction === "right" ? 580 : -580;
    boardRef.current.scrollBy({ left: offset, behavior: "smooth" });
  }

  function handleBoardWheel(e: React.WheelEvent<HTMLDivElement>) {
    // Allow Shift+Wheel or horizontal trackpad swipe naturally, and convert vertical wheel
    // only when hovering directly on the outer horizontal strip (not inside a tall column list)
    const el = boardRef.current;
    if (!el) return;
    if (e.shiftKey && e.deltaY !== 0) {
      el.scrollLeft += e.deltaY;
      e.preventDefault();
    }
  }

  const filteredLeads = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return leads;
    return leads.filter(
      (l) =>
        (l.companyName || "").toLowerCase().includes(q) ||
        (l.contactPerson || "").toLowerCase().includes(q) ||
        (l.phone || "").toLowerCase().includes(q) ||
        (l.assignedEmployee?.name || "").toLowerCase().includes(q)
    );
  }, [leads, search]);

  const leadsByStage = useMemo(() => {
    const map = new Map<string, PipelineLead[]>();
    for (const s of LEAD_STAGES) map.set(s, []);
    for (const l of filteredLeads) {
      const list = map.get(l.stage) ?? map.get("New Lead")!;
      list.push(l);
    }
    return map;
  }, [filteredLeads]);

  // Prev / Next navigation within the currently open lead's stage column
  const selectedLead = selectedLeadId
    ? filteredLeads.find((l) => l._id === selectedLeadId) ?? null
    : null;
  const selectedStageList = selectedLead ? leadsByStage.get(selectedLead.stage) ?? [] : [];
  const selectedIdx = selectedLead
    ? selectedStageList.findIndex((l) => l._id === selectedLead._id)
    : -1;

  const totalPipelineValue = filteredLeads
    .filter((l) => l.stage !== "Lost")
    .reduce((sum, l) => sum + (l.expectedValue || 0), 0);
  const avgDealSize =
    filteredLeads.length > 0 ? Math.round(totalPipelineValue / filteredLeads.length) : 0;
  const wonCount = filteredLeads.filter((l) =>
    ["Won", "Client Onboarding"].includes(l.stage)
  ).length;
  const lostCount = filteredLeads.filter((l) => l.stage === "Lost").length;
  const winRate =
    wonCount + lostCount > 0 ? Math.round((wonCount / (wonCount + lostCount)) * 100) : 0;

  return (
    <div className="flex flex-col -mt-2">
      {/* 1. Sticky Top Area: Header, Search, Scroll Controls & KPI Summary */}
      <div className="sticky top-[68px] z-20 -mx-4 lg:-mx-7 px-4 lg:px-7 pt-2 pb-3 bg-[#f4f6fb]/95 backdrop-blur-md border-b border-slate-200/70 shadow-[0_4px_12px_rgba(15,23,42,0.03)] space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div>
            <h2 className="text-xl font-bold tracking-tight text-slate-900">Sales Pipeline</h2>
            <p className="text-[11px] text-slate-500">
              Drag cards between stages or click any card to open details without losing your scroll position.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Filter deals..."
                className="h-8.5 w-44 sm:w-52 pl-8 rounded-full bg-white text-xs"
              />
            </div>
            <div className="inline-flex items-center rounded-full border border-slate-200 bg-white p-0.5 shadow-xs">
              <button
                type="button"
                onClick={() => scrollBoard("left")}
                className="flex h-7 w-7 items-center justify-center rounded-full text-slate-600 hover:bg-slate-100 cursor-pointer"
                title="Scroll stages left"
                aria-label="Scroll left"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => scrollBoard("right")}
                className="flex h-7 w-7 items-center justify-center rounded-full text-slate-600 hover:bg-slate-100 cursor-pointer"
                title="Scroll stages right"
                aria-label="Scroll right"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
            <Link href="/leads">
              <Button size="sm">
                <Plus className="h-3.5 w-3.5" /> New Deal
              </Button>
            </Link>
          </div>
        </div>

        {/* Sticky KPI Summary Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {[
            { label: "Total Pipeline", value: formatCurrency(totalPipelineValue), icon: IndianRupee, tone: "bg-blue-50 text-blue-600" },
            { label: "Total Deals", value: filteredLeads.length, icon: Layers, tone: "bg-violet-50 text-violet-600" },
            { label: "Avg. Deal Size", value: formatCurrency(avgDealSize), icon: TrendingUp, tone: "bg-amber-50 text-amber-600" },
            { label: "Win Rate", value: `${winRate}%`, icon: Trophy, tone: "bg-emerald-50 text-emerald-600" },
          ].map((kpi) => {
            const Icon = kpi.icon;
            return (
              <Card key={kpi.label}>
                <CardContent className="p-3 flex items-center gap-2.5">
                  <div className={`flex h-9 w-9 items-center justify-center rounded-xl shrink-0 ${kpi.tone}`}>
                    <Icon className="h-4 w-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-[10px] font-medium text-slate-500">{kpi.label}</div>
                    <div className="text-base font-bold tracking-tight text-slate-900 truncate">
                      {kpi.value}
                    </div>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>

        <ErrorBanner message={error} />
        <SuccessBanner message={success} />
      </div>

      {/* 2. Horizontally Scrollable Board with Sticky Stage Headers & Right-Edge Scroll Affordance */}
      {loading ? (
        <LoadingState label="Loading Kanban pipeline..." />
      ) : (
        <div className="relative pt-4">
          {/* Floating Right-Edge Scroll Button */}
          <button
            type="button"
            onClick={() => scrollBoard("right")}
            aria-label="Scroll pipeline right"
            title="Scroll to more stages →"
            className="hidden md:flex absolute right-1 top-1/2 -translate-y-1/2 z-20 h-10 w-10 items-center justify-center rounded-full border border-slate-200 bg-white/95 text-slate-700 shadow-lg hover:bg-blue-50 hover:text-blue-700 hover:border-blue-300 transition-all cursor-pointer"
          >
            <ChevronRight className="h-5 w-5" />
          </button>

          <div
            ref={boardRef}
            onWheel={handleBoardWheel}
            className="flex gap-3.5 overflow-x-auto pb-6 pr-12 scroll-smooth"
          >
            {LEAD_STAGES.map((stage) => {
              const accent = STAGE_ACCENTS[stage] || STAGE_ACCENTS["New Lead"];
              const stageLeads = leadsByStage.get(stage) ?? [];
              const totalValue = stageLeads.reduce((sum, l) => sum + (l.expectedValue || 0), 0);
              const limit = columnLimits[stage] ?? INITIAL_COLUMN_LIMIT;
              const visibleLeads = stageLeads.slice(0, limit);
              const remaining = Math.max(0, stageLeads.length - visibleLeads.length);

              return (
                <div
                  key={stage}
                  onDragOver={(e) => {
                    e.preventDefault();
                    setHoverStage(stage);
                  }}
                  onDragLeave={() => setHoverStage(null)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setHoverStage(null);
                    if (draggingId) moveLead(draggingId, stage);
                    setDraggingId(null);
                  }}
                  className={`w-[280px] shrink-0 rounded-2xl border border-t-[3px] ${accent.border} bg-white/80 transition-all flex flex-col max-h-[calc(100vh-265px)] ${
                    hoverStage === stage
                      ? "border-blue-400 bg-blue-50/70 shadow-md"
                      : "border-slate-200/80"
                  }`}
                >
                  {/* Sticky Column Header */}
                  <div className="sticky top-0 z-10 rounded-t-[13px] bg-white px-3 pt-3 pb-2.5 border-b border-slate-100">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-slate-900 truncate">{stage}</span>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-bold shrink-0 ${accent.badge}`}
                      >
                        {stageLeads.length}
                      </span>
                    </div>
                    <div className="mt-1 flex items-center justify-between text-[11px] font-semibold text-slate-500">
                      <span>{formatCurrency(totalValue)}</span>
                      {remaining > 0 && (
                        <span className="text-[10px] font-normal text-slate-400">
                          showing {visibleLeads.length}
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Batched Vertical Lead List */}
                  <div className="flex-1 overflow-y-auto p-2.5 space-y-2.5">
                    {visibleLeads.length === 0 ? (
                      <div className="py-8 text-center text-[11px] text-slate-400">
                        Drop a deal here
                      </div>
                    ) : (
                      visibleLeads.map((lead) => {
                        const displayName =
                          lead.companyName || lead.contactPerson || "Untitled Lead";
                        const isSelected = selectedLeadId === lead._id;
                        return (
                          <div
                            key={lead._id}
                            draggable
                            onDragStart={() => setDraggingId(lead._id)}
                            onDragEnd={() => {
                              setDraggingId(null);
                              setHoverStage(null);
                            }}
                            onClick={() => setSelectedLeadId(lead._id)}
                            className={`rounded-xl border bg-white p-3.5 shadow-[0_1px_2px_rgba(15,23,42,0.03)] cursor-pointer transition-all hover:border-blue-300 hover:shadow-md ${
                              isSelected
                                ? "border-blue-500 ring-2 ring-blue-500/20"
                                : "border-slate-200/80"
                            }`}
                          >
                            <div className="flex items-start justify-between gap-2">
                              <span className="text-[13px] font-semibold text-slate-900 leading-snug line-clamp-2">
                                {displayName}
                              </span>
                              <InitialAvatar name={lead.assignedEmployee?.name || "U"} size="sm" />
                            </div>
                            <div className="mt-0.5 text-[11px] text-slate-500 truncate">
                              {lead.contactPerson || "—"} •{" "}
                              {lead.assignedEmployee?.name || "Unassigned"}
                            </div>

                            <div className="mt-2.5 flex items-center justify-between text-[11px]">
                              <span className="font-bold text-slate-900">
                                {lead.expectedValue > 0
                                  ? formatCurrency(lead.expectedValue)
                                  : "—"}
                              </span>
                              <span className="text-slate-400">
                                {lead.nextFollowUpDate
                                  ? `FU: ${formatDate(lead.nextFollowUpDate)}`
                                  : formatDate(lead.lastActivityAt)}
                              </span>
                            </div>

                            <div className="mt-2 h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
                              <div
                                className={`h-full rounded-full ${accent.bar}`}
                                style={{ width: `${accent.pct}%` }}
                              />
                            </div>

                            <div
                              className="mt-2"
                              onClick={(e) => e.stopPropagation()}
                            >
                              <select
                                value={lead.stage}
                                onChange={(e) => moveLead(lead._id, e.target.value)}
                                className="w-full rounded-lg border border-slate-200/80 bg-slate-50/80 px-2 py-1 text-[10px] font-medium text-slate-600 focus:outline-none focus:border-blue-400 cursor-pointer"
                                aria-label="Move stage"
                              >
                                {LEAD_STAGES.map((s) => (
                                  <option key={s} value={s}>
                                    Move to: {s}
                                  </option>
                                ))}
                              </select>
                            </div>
                          </div>
                        );
                      })
                    )}

                    {/* Show More / Pagination button */}
                    {remaining > 0 && (
                      <div className="pt-1 flex flex-col gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            setColumnLimits((prev) => ({
                              ...prev,
                              [stage]: (prev[stage] ?? INITIAL_COLUMN_LIMIT) + LOAD_MORE_STEP,
                            }))
                          }
                          className="w-full inline-flex items-center justify-center gap-1 rounded-xl border border-blue-200 bg-blue-50/80 py-2 text-[11px] font-semibold text-blue-700 hover:bg-blue-100 transition-colors cursor-pointer"
                        >
                          <ChevronDown className="h-3.5 w-3.5" />
                          Show {Math.min(LOAD_MORE_STEP, remaining)} more ({remaining} remaining)
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Slide-over Lead Detail Drawer with Next/Previous Navigation */}
      <LeadDetailDrawer
        leadId={selectedLeadId}
        onClose={() => setSelectedLeadId(null)}
        onStageChange={moveLead}
        hasPrev={selectedIdx > 0}
        hasNext={selectedIdx >= 0 && selectedIdx < selectedStageList.length - 1}
        onPrev={() => {
          if (selectedIdx > 0) setSelectedLeadId(selectedStageList[selectedIdx - 1]._id);
        }}
        onNext={() => {
          if (selectedIdx >= 0 && selectedIdx < selectedStageList.length - 1) {
            setSelectedLeadId(selectedStageList[selectedIdx + 1]._id);
          }
        }}
        positionLabel={
          selectedIdx >= 0 && selectedStageList.length > 0
            ? `${selectedIdx + 1} / ${selectedStageList.length}`
            : undefined
        }
      />
    </div>
  );
}
