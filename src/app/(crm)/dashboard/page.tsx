"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  Users,
  UserPlus,
  Sparkles,
  PhoneCall,
  CalendarClock,
  CalendarDays,
  CalendarCheck2,
  FileText,
  Trophy,
  XCircle,
  IndianRupee,
  AlertTriangle,
  ArrowRight,
  Clock,
  TrendingUp,
} from "lucide-react";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
  AreaChart,
  Area,
  PieChart,
  Pie,
  Cell,
} from "recharts";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { ErrorBanner, LoadingState } from "@/components/ui/states";
import { InitialAvatar } from "@/components/ui/visuals";
import { SalesPerformanceScorecard } from "@/components/SalesPerformanceScorecard";
import { formatCurrency, formatDate, formatDateTime } from "@/lib/utils";

interface DashboardData {
  range: string;
  stats: {
    totalEmployees: number;
    activeEmployees: number;
    totalLeads: number;
    newLeads: number;
    callsCompleted: number;
    followUpsPending: number;
    meetingsScheduled: number;
    meetingsCompleted: number;
    proposalsSent: number;
    convertedClients: number;
    lostLeads: number;
    totalRevenue: number;
  };
  pipelineBreakdown: { stage: string; count: number; value: number }[];
  trend: { label: string; leads: number; calls: number; revenue: number }[];
  employeePerformance: {
    _id: string;
    name: string;
    employeeId: string;
    designation: string;
    status: string;
    assignedLeads: number;
    calls: number;
    followUpsDone: number;
    meetings: number;
    proposals: number;
    conversions: number;
    revenue: number;
  }[];
  upcomingMeetings: {
    _id: string;
    meetingDate: string;
    meetingTime: string;
    meetingType: string;
    agenda: string;
    lead?: { companyName?: string; contactPerson?: string };
    employee?: { name?: string };
  }[];
  overdueFollowUps: {
    _id: string;
    followUpDate: string;
    followUpTime: string;
    reason: string;
    lead?: { companyName?: string; contactPerson?: string; phone?: string };
    employee?: { name?: string };
  }[];
  todayFollowUps: {
    _id: string;
    followUpDate: string;
    followUpTime: string;
    reason: string;
    lead?: { companyName?: string; contactPerson?: string; phone?: string };
    employee?: { name?: string };
  }[];
  recentActivities: {
    _id: string;
    action: string;
    entityType: string;
    summary: string;
    performedBy: string;
    createdAt: string;
  }[];
}

function MiniSparkline({
  data,
  dataKey,
  color,
  fill,
}: {
  data: { leads: number; calls: number; revenue: number }[];
  dataKey: "leads" | "calls" | "revenue";
  color: string;
  fill: string;
}) {
  return (
    <div className="h-11 w-full mt-2">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 2, right: 0, bottom: 0, left: 0 }}>
          <Area
            type="monotone"
            dataKey={dataKey}
            stroke={color}
            strokeWidth={2}
            fill={fill}
            fillOpacity={0.35}
            isAnimationActive={false}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

export default function DashboardPage() {
  const [range, setRange] = useState<"daily" | "weekly" | "monthly">("monthly");
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  async function loadDashboard(selectedRange: string) {
    setLoading(true);
    setError("");
    try {
      const res = await fetch(`/api/dashboard?range=${selectedRange}`);
      const json = await res.json();
      if (!res.ok) setError(json.error || "Failed to load dashboard");
      else setData(json);
    } catch {
      setError("Network error while loading dashboard.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadDashboard(range);
  }, [range]);

  const winDenom = data ? data.stats.convertedClients + data.stats.lostLeads : 0;
  const winRate =
    data && winDenom > 0
      ? Math.round((data.stats.convertedClients / winDenom) * 100)
      : data && data.stats.totalLeads > 0
      ? Math.round((data.stats.convertedClients / data.stats.totalLeads) * 100)
      : 0;

  const outcomePie = data
    ? [
        { name: "Won", value: data.stats.convertedClients, color: "#10b981" },
        {
          name: "Active",
          value: Math.max(0, data.stats.totalLeads - data.stats.convertedClients - data.stats.lostLeads),
          color: "#2563eb",
        },
        { name: "Lost", value: data.stats.lostLeads, color: "#f43f5e" },
      ].filter((d) => d.value > 0)
    : [];

  const maxEmpRevenue = data
    ? Math.max(1, ...data.employeePerformance.map((e) => e.revenue))
    : 1;

  const sortedEmps = data
    ? [...data.employeePerformance].sort((a, b) => b.revenue - a.revenue || b.calls - a.calls)
    : [];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-slate-900">
            Performance Overview
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Monitor every sales employee, deal stage, and live Excel-backed metric.
          </p>
        </div>

        <div className="inline-flex rounded-full border border-slate-200/90 bg-white p-1 shadow-[0_1px_2px_rgba(15,23,42,0.03)] self-start">
          {(["daily", "weekly", "monthly"] as const).map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => setRange(r)}
              className={`rounded-full px-4 py-1.5 text-xs font-medium capitalize transition-all cursor-pointer ${
                range === r
                  ? "bg-blue-600 text-white shadow-[0_2px_6px_rgba(37,99,235,0.3)]"
                  : "text-slate-600 hover:bg-slate-100"
              }`}
            >
              {r}
            </button>
          ))}
        </div>
      </div>

      <ErrorBanner message={error} />

      {loading && !data ? (
        <LoadingState label="Loading live dashboard insights..." />
      ) : data ? (
        <>
          {/* Hero 4 KPI Sparkline Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            <Card className="overflow-hidden">
              <CardContent className="p-5 pb-0">
                <div className="flex items-start justify-between">
                  <div>
                    <div className="text-xs font-medium text-slate-500">Total Sales Revenue</div>
                    <div className="mt-1.5 text-2xl font-bold tracking-tight text-slate-900">
                      {formatCurrency(data.stats.totalRevenue)}
                    </div>
                  </div>
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
                    <IndianRupee className="h-5 w-5" />
                  </div>
                </div>
                <MiniSparkline data={data.trend} dataKey="revenue" color="#10b981" fill="#a7f3d0" />
              </CardContent>
            </Card>

            <Card className="overflow-hidden">
              <CardContent className="p-5 pb-0">
                <div className="flex items-start justify-between">
                  <div>
                    <div className="text-xs font-medium text-slate-500">Total Leads</div>
                    <div className="mt-1.5 text-2xl font-bold tracking-tight text-slate-900">
                      {data.stats.totalLeads}
                    </div>
                  </div>
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
                    <UserPlus className="h-5 w-5" />
                  </div>
                </div>
                <MiniSparkline data={data.trend} dataKey="leads" color="#2563eb" fill="#bfdbfe" />
              </CardContent>
            </Card>

            <Card className="overflow-hidden">
              <CardContent className="p-5 pb-0">
                <div className="flex items-start justify-between">
                  <div>
                    <div className="text-xs font-medium text-slate-500">Calls Completed</div>
                    <div className="mt-1.5 text-2xl font-bold tracking-tight text-slate-900">
                      {data.stats.callsCompleted}
                    </div>
                  </div>
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-cyan-50 text-cyan-600">
                    <PhoneCall className="h-5 w-5" />
                  </div>
                </div>
                <MiniSparkline data={data.trend} dataKey="calls" color="#0891b2" fill="#a5f3fc" />
              </CardContent>
            </Card>

            <Card className="overflow-hidden">
              <CardContent className="p-5 pb-0">
                <div className="flex items-start justify-between">
                  <div>
                    <div className="text-xs font-medium text-slate-500">Converted Clients</div>
                    <div className="mt-1.5 text-2xl font-bold tracking-tight text-slate-900">
                      {data.stats.convertedClients}
                    </div>
                  </div>
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-violet-50 text-violet-600">
                    <Trophy className="h-5 w-5" />
                  </div>
                </div>
                <div className="mt-4 mb-5 flex items-center gap-2 text-[11px] font-medium text-emerald-700">
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5">
                    <TrendingUp className="h-3 w-3" /> {winRate}% win rate
                  </span>
                  <span className="text-slate-400">in {range} period</span>
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Secondary compact KPI pills */}
          <div className="grid grid-cols-2 sm:grid-cols-4 xl:grid-cols-7 gap-3">
            {[
              { label: "Employees", value: `${data.stats.activeEmployees}/${data.stats.totalEmployees}`, icon: Users, tone: "text-blue-600 bg-blue-50" },
              { label: "New Leads", value: data.stats.newLeads, icon: Sparkles, tone: "text-sky-600 bg-sky-50" },
              { label: "Follow-ups", value: data.stats.followUpsPending, icon: CalendarClock, tone: "text-amber-600 bg-amber-50" },
              { label: "Mtgs Sched.", value: data.stats.meetingsScheduled, icon: CalendarDays, tone: "text-violet-600 bg-violet-50" },
              { label: "Mtgs Done", value: data.stats.meetingsCompleted, icon: CalendarCheck2, tone: "text-purple-600 bg-purple-50" },
              { label: "Proposals", value: data.stats.proposalsSent, icon: FileText, tone: "text-teal-600 bg-teal-50" },
              { label: "Lost Leads", value: data.stats.lostLeads, icon: XCircle, tone: "text-rose-600 bg-rose-50" },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.label}
                  className="flex items-center gap-2.5 rounded-2xl border border-slate-200/80 bg-white px-3.5 py-3 shadow-[0_1px_2px_rgba(15,23,42,0.03)]"
                >
                  <div className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${item.tone}`}>
                    <Icon className="h-4 w-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-[10px] font-medium text-slate-400 truncate">{item.label}</div>
                    <div className="text-sm font-bold text-slate-900">{item.value}</div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* 3-Column Visual Performance Row: Unique Scorecard + Deal Status Donut */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <SalesPerformanceScorecard
              winRate={winRate}
              wonCount={data.stats.convertedClients}
              lostCount={data.stats.lostLeads}
              totalLeads={data.stats.totalLeads}
              callsCompleted={data.stats.callsCompleted}
              range={range}
              reps={sortedEmps}
            />

            {/* Win / Active / Lost Donut Chart */}
            <Card>
              <CardHeader>
                <CardTitle>Deal Status Breakdown</CardTitle>
                <CardDescription>Won vs Active vs Lost distribution</CardDescription>
              </CardHeader>
              <CardContent className="flex flex-col items-center">
                {outcomePie.length === 0 ? (
                  <div className="h-44 flex items-center justify-center text-xs text-slate-400">
                    No lead data yet.
                  </div>
                ) : (
                  <>
                    <div className="h-44 w-full">
                      <ResponsiveContainer width="100%" height="100%">
                        <PieChart>
                          <Pie
                            data={outcomePie}
                            dataKey="value"
                            nameKey="name"
                            innerRadius={46}
                            outerRadius={68}
                            paddingAngle={3}
                          >
                            {outcomePie.map((entry) => (
                              <Cell key={entry.name} fill={entry.color} />
                            ))}
                          </Pie>
                          <Tooltip />
                        </PieChart>
                      </ResponsiveContainer>
                    </div>
                    <div className="flex flex-wrap justify-center gap-4 text-[11px] font-medium text-slate-600 mt-1">
                      {outcomePie.map((entry) => (
                        <span key={entry.name} className="inline-flex items-center gap-1.5">
                          <span
                            className="h-2.5 w-2.5 rounded-full"
                            style={{ backgroundColor: entry.color }}
                          />
                          {entry.name}: <strong className="text-slate-900">{entry.value}</strong>
                        </span>
                      ))}
                    </div>
                  </>
                )}
              </CardContent>
            </Card>
          </div>

          {/* Pipeline Chart + Schedule/Alerts Rail */}
          <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
            <div className="xl:col-span-2 space-y-4">
              <Card>
                <CardHeader>
                  <CardTitle>Activity & Lead Velocity</CardTitle>
                  <CardDescription>Daily leads created and calls logged ({range})</CardDescription>
                </CardHeader>
                <CardContent className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={data.trend}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#eef2f6" vertical={false} />
                      <XAxis dataKey="label" tick={{ fontSize: 11 }} stroke="#94a3b8" />
                      <YAxis allowDecimals={false} tick={{ fontSize: 11 }} stroke="#94a3b8" />
                      <Tooltip
                        contentStyle={{
                          borderRadius: "12px",
                          border: "1px solid #e2e8f0",
                          fontSize: "12px",
                        }}
                      />
                      <Area
                        type="monotone"
                        dataKey="leads"
                        name="Leads"
                        stroke="#2563eb"
                        fill="#dbeafe"
                        strokeWidth={2}
                      />
                      <Area
                        type="monotone"
                        dataKey="calls"
                        name="Calls"
                        stroke="#0891b2"
                        fill="#cffafe"
                        strokeWidth={2}
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle>Leads by Pipeline Stage</CardTitle>
                  <CardDescription>Current distribution across all active stages</CardDescription>
                </CardHeader>
                <CardContent className="h-56">
                  {data.pipelineBreakdown.length === 0 ? (
                    <div className="flex h-full items-center justify-center text-xs text-slate-400">
                      No leads yet. Add leads to populate pipeline chart.
                    </div>
                  ) : (
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={data.pipelineBreakdown}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#eef2f6" vertical={false} />
                        <XAxis dataKey="stage" tick={{ fontSize: 10 }} stroke="#94a3b8" />
                        <YAxis allowDecimals={false} tick={{ fontSize: 11 }} stroke="#94a3b8" />
                        <Tooltip
                          contentStyle={{
                            borderRadius: "12px",
                            border: "1px solid #e2e8f0",
                            fontSize: "12px",
                          }}
                        />
                        <Bar dataKey="count" name="Leads" fill="#2563eb" radius={[6, 6, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  )}
                </CardContent>
              </Card>
            </div>

            {/* Right Schedule & Tasks Rail (styled like Image 6 meeting cards) */}
            <div className="space-y-4">
              <Card>
                <CardHeader className="flex flex-row items-center justify-between space-y-0">
                  <CardTitle className="flex items-center gap-1.5">
                    <CalendarDays className="h-4 w-4 text-blue-600" />
                    Upcoming Meetings
                  </CardTitle>
                  <Link href="/meetings" className="text-[11px] font-medium text-blue-600 hover:underline">
                    View all
                  </Link>
                </CardHeader>
                <CardContent className="space-y-2.5">
                  {data.upcomingMeetings.length === 0 ? (
                    <p className="text-xs text-slate-400 py-4 text-center">No upcoming meetings.</p>
                  ) : (
                    data.upcomingMeetings.slice(0, 3).map((m, idx) => (
                      <div
                        key={m._id}
                        className={`rounded-2xl border p-3.5 text-xs ${
                          idx === 0
                            ? "border-blue-100 bg-blue-50/70"
                            : "border-orange-100 bg-orange-50/60"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-slate-900 truncate">
                            {m.lead?.companyName || "Customer"}
                          </span>
                          <Badge variant={idx === 0 ? "blue" : "amber"}>{m.meetingType}</Badge>
                        </div>
                        <div className="mt-1 text-slate-600 truncate">{m.agenda}</div>
                        <div className="mt-2 flex items-center justify-between text-[11px] text-slate-500">
                          <span>{formatDate(m.meetingDate)} • {m.meetingTime}</span>
                          <span className="font-medium text-slate-700">{m.employee?.name || "—"}</span>
                        </div>
                      </div>
                    ))
                  )}
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="flex flex-row items-center justify-between space-y-0">
                  <CardTitle className="flex items-center gap-1.5 text-rose-700">
                    <AlertTriangle className="h-4 w-4" />
                    Overdue Follow-ups
                  </CardTitle>
                  <Link href="/followups" className="text-[11px] font-medium text-blue-600 hover:underline">
                    Manage
                  </Link>
                </CardHeader>
                <CardContent className="space-y-2">
                  {data.overdueFollowUps.length === 0 ? (
                    <p className="text-xs text-slate-400 py-3 text-center">Zero overdue tasks.</p>
                  ) : (
                    data.overdueFollowUps.slice(0, 4).map((f) => (
                      <div key={f._id} className="rounded-xl border border-rose-100 bg-rose-50/50 p-2.5 text-xs">
                        <div className="font-semibold text-slate-900">{f.lead?.companyName || "Lead"}</div>
                        <div className="text-slate-600 truncate">{f.reason}</div>
                        <div className="mt-1 text-[10px] text-rose-700">
                          {formatDate(f.followUpDate)} • {f.employee?.name || "—"}
                        </div>
                      </div>
                    ))
                  )}
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="flex flex-row items-center justify-between space-y-0">
                  <CardTitle className="flex items-center gap-1.5">
                    <Clock className="h-4 w-4 text-amber-600" />
                    Today&apos;s Tasks
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-2">
                  {data.todayFollowUps.length === 0 ? (
                    <p className="text-xs text-slate-400 py-3 text-center">No follow-ups due today.</p>
                  ) : (
                    data.todayFollowUps.slice(0, 4).map((f) => (
                      <div key={f._id} className="rounded-xl border border-slate-200/80 bg-slate-50/60 p-2.5 text-xs">
                        <div className="font-semibold text-slate-900">{f.lead?.companyName || "Lead"}</div>
                        <div className="text-slate-600 truncate">{f.reason}</div>
                        <div className="mt-1 text-[10px] text-slate-500">
                          {f.followUpTime} • {f.employee?.name || "—"}
                        </div>
                      </div>
                    ))
                  )}
                </CardContent>
              </Card>
            </div>
          </div>

          {/* Recent Activity Log */}
          <Card>
            <CardHeader>
              <CardTitle>Recent Activity</CardTitle>
              <CardDescription>Latest actions recorded across Levroun SalesHub</CardDescription>
            </CardHeader>
            <CardContent className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {data.recentActivities.length === 0 ? (
                <p className="text-xs text-slate-400 py-4">No recent activity yet.</p>
              ) : (
                data.recentActivities.slice(0, 6).map((act) => (
                  <div
                    key={act._id}
                    className="flex items-start gap-3 rounded-xl border border-slate-100 bg-slate-50/60 p-3 text-xs"
                  >
                    <InitialAvatar name={act.performedBy} size="sm" />
                    <div className="min-w-0 flex-1">
                      <div className="font-medium text-slate-900">{act.summary}</div>
                      <div className="mt-0.5 text-[11px] text-slate-400">
                        {act.performedBy} • {formatDateTime(act.createdAt)}
                      </div>
                    </div>
                    <Badge variant="slate">{act.action}</Badge>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </>
      ) : null}
    </div>
  );
}
