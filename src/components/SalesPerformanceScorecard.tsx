"use client";

import React from "react";
import Link from "next/link";
import { ArrowUpRight, Activity, Flame } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { InitialAvatar } from "@/components/ui/visuals";
import { formatCurrency } from "@/lib/utils";

interface RepRow {
  _id: string;
  name: string;
  employeeId: string;
  designation: string;
  assignedLeads: number;
  calls: number;
  conversions: number;
  revenue: number;
}

const SEGMENTS = [
  { start: 180, end: 147, color: "#1d4ed8" },
  { start: 142, end: 109, color: "#2563eb" },
  { start: 104, end: 71, color: "#0284c7" },
  { start: 66, end: 33, color: "#0d9488" },
  { start: 28, end: 0, color: "#10b981" },
];

function polarToCartesian(cx: number, cy: number, r: number, angleDeg: number) {
  const rad = (angleDeg * Math.PI) / 180;
  return {
    x: cx + r * Math.cos(rad),
    y: cy - r * Math.sin(rad),
  };
}

function describeArc(cx: number, cy: number, r: number, startAngle: number, endAngle: number) {
  const s = polarToCartesian(cx, cy, r, startAngle);
  const e = polarToCartesian(cx, cy, r, endAngle);
  return `M ${s.x.toFixed(2)} ${s.y.toFixed(2)} A ${r} ${r} 0 0 1 ${e.x.toFixed(2)} ${e.y.toFixed(2)}`;
}

export function SalesPerformanceScorecard({
  winRate,
  wonCount,
  lostCount,
  totalLeads,
  callsCompleted,
  range,
  reps,
}: {
  winRate: number;
  wonCount: number;
  lostCount: number;
  totalLeads: number;
  callsCompleted: number;
  range: string;
  reps: RepRow[];
}) {
  const clamped = Math.max(0, Math.min(100, Math.round(winRate)));
  const activeSegments = Math.max(
    clamped > 0 ? 1 : 0,
    Math.round((clamped / 100) * SEGMENTS.length)
  );
  const decided = wonCount + lostCount;
  const winShare = decided > 0 ? Math.round((wonCount / decided) * 100) : 0;
  const lossShare = decided > 0 ? 100 - winShare : 0;
  const callsPerLead = totalLeads > 0 ? (callsCompleted / totalLeads).toFixed(1) : "0.0";
  const maxActivity = Math.max(
    1,
    ...reps.map((r) => Math.max(r.revenue, r.calls * 1000, r.assignedLeads * 500))
  );

  return (
    <Card className="lg:col-span-2 overflow-hidden">
      <CardContent className="p-0">
        <div className="grid grid-cols-1 md:grid-cols-12 divide-y md:divide-y-0 md:divide-x divide-slate-100">
          {/* Left: Segmented Radial Conversion Meter + Win/Loss Bar + Velocity */}
          <div className="md:col-span-7 p-5 flex flex-col justify-between gap-4">
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="text-[10px] font-semibold uppercase tracking-widest text-slate-400">
                  Sales Performance Scorecard
                </div>
                <h3 className="text-base font-bold tracking-tight text-slate-900 mt-0.5">
                  Conversion & Deal Velocity
                </h3>
              </div>
              <span className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wide text-slate-600">
                <Activity className="h-3 w-3 text-blue-600" />
                {range}
              </span>
            </div>

            {/* Segmented Arc Meter */}
            <div className="flex flex-col sm:flex-row items-center gap-5">
              <div className="relative w-[196px] h-[112px] shrink-0">
                <svg viewBox="0 0 200 112" className="w-full h-full">
                  {SEGMENTS.map((seg, idx) => (
                    <path
                      key={idx}
                      d={describeArc(100, 100, 76, seg.start, seg.end)}
                      fill="none"
                      stroke={idx < activeSegments ? seg.color : "#eef2f6"}
                      strokeWidth="15"
                      strokeLinecap="butt"
                    />
                  ))}
                </svg>
                <div className="absolute inset-x-0 bottom-0 flex flex-col items-center">
                  <span className="text-3xl font-bold tracking-tight text-slate-900 leading-none">
                    {clamped}%
                  </span>
                  <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 mt-1">
                    Win Rate
                  </span>
                </div>
              </div>

              <div className="flex-1 w-full space-y-3">
                {/* Win vs Loss Ratio Bar */}
                <div>
                  <div className="flex items-center justify-between text-[11px] font-semibold mb-1.5">
                    <span className="text-emerald-700">Won · {wonCount} ({winShare}%)</span>
                    <span className="text-rose-600">Lost · {lostCount} ({lossShare}%)</span>
                  </div>
                  <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                    {winShare > 0 && (
                      <div
                        className="h-full bg-emerald-500 transition-all"
                        style={{ width: `${winShare}%` }}
                      />
                    )}
                    {lossShare > 0 && (
                      <div
                        className="h-full bg-rose-500 transition-all"
                        style={{ width: `${lossShare}%` }}
                      />
                    )}
                  </div>
                </div>

                {/* Deal Velocity Delta Tiles */}
                <div className="grid grid-cols-2 gap-2.5">
                  <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 px-3 py-2">
                    <div className="text-[10px] font-medium text-slate-500">Deal Velocity</div>
                    <div className="mt-0.5 flex items-baseline gap-1.5">
                      <span className="text-sm font-bold text-slate-900">{callsPerLead}</span>
                      <span className="text-[10px] text-slate-400">calls / lead</span>
                    </div>
                  </div>
                  <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 px-3 py-2">
                    <div className="text-[10px] font-medium text-slate-500">Active Pipeline</div>
                    <div className="mt-0.5 flex items-baseline gap-1.5">
                      <span className="text-sm font-bold text-slate-900">
                        {Math.max(0, totalLeads - wonCount - lostCount)}
                      </span>
                      <span className="text-[10px] text-emerald-600 font-semibold">open</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Right: Compact Rep Leaderboard Tile with Sparklines */}
          <div className="md:col-span-5 p-5 bg-slate-50/40 flex flex-col">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-1.5">
                <Flame className="h-3.5 w-3.5 text-amber-500" />
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-700">
                  Rep Leaderboard
                </span>
              </div>
              <Link
                href="/reports"
                className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-blue-600 hover:underline"
              >
                Full Report <ArrowUpRight className="h-3 w-3" />
              </Link>
            </div>

            {reps.length === 0 ? (
              <div className="flex-1 flex items-center justify-center text-xs text-slate-400 py-8">
                Add employees to see rankings.
              </div>
            ) : (
              <div className="space-y-2.5 flex-1">
                {reps.slice(0, 4).map((rep, idx) => {
                  const score = Math.max(rep.revenue, rep.calls * 1000, rep.assignedLeads * 500);
                  const pct = Math.max(8, Math.round((score / maxActivity) * 100));
                  // Deterministic mini 6-bar sparkline derived from rep's actual metrics
                  const spark = [
                    Math.max(20, Math.round(pct * 0.45)),
                    Math.max(25, Math.round(pct * 0.65)),
                    Math.max(22, Math.round(pct * 0.55)),
                    Math.max(30, Math.round(pct * 0.8)),
                    Math.max(28, Math.round(pct * 0.72)),
                    pct,
                  ];
                  return (
                    <Link
                      key={rep._id}
                      href={`/employees/${rep._id}`}
                      className="flex items-center gap-2.5 rounded-xl border border-slate-200/80 bg-white px-3 py-2 hover:border-blue-300 transition-colors"
                    >
                      <span className="w-4 text-[10px] font-bold text-slate-400">
                        {idx + 1}
                      </span>
                      <InitialAvatar name={rep.name} size="sm" />
                      <div className="min-w-0 flex-1">
                        <div className="text-[11px] font-bold tracking-wide text-slate-900 truncate uppercase">
                          {rep.name}
                        </div>
                        <div className="text-[10px] text-slate-400 truncate">
                          {rep.calls} calls · {rep.assignedLeads} leads
                        </div>
                      </div>
                      <div className="flex items-end gap-0.5 h-5 shrink-0" aria-hidden="true">
                        {spark.map((h, i) => (
                          <span
                            key={i}
                            className={`w-1 rounded-sm ${i === spark.length - 1 ? "bg-blue-600" : "bg-blue-200"}`}
                            style={{ height: `${Math.max(18, h)}%` }}
                          />
                        ))}
                      </div>
                      <div className="text-right shrink-0 min-w-[54px]">
                        <div className="text-[11px] font-bold text-slate-900">
                          {formatCurrency(rep.revenue)}
                        </div>
                      </div>
                    </Link>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
