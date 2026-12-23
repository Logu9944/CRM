"use client";

import React, { useEffect, useState } from "react";
import { Download, BarChart3 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { EmptyState, ErrorBanner, LoadingState } from "@/components/ui/states";
import { downloadCsv, formatCurrency } from "@/lib/utils";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
} from "recharts";

interface ReportRow {
  employeeId: string;
  empCode: string;
  name: string;
  designation: string;
  status: string;
  assignedLeads: number;
  callsCompleted: number;
  followUpsCompleted: number;
  meetingsScheduled: number;
  meetingsCompleted: number;
  proposalsSent: number;
  leadsConverted: number;
  revenueGenerated: number;
  pendingActivities: number;
  overdueActivities: number;
  revenueTarget: number;
}

export default function ReportsPage() {
  const [range, setRange] = useState<"daily" | "weekly" | "monthly">("monthly");
  const [rows, setRows] = useState<ReportRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  async function loadReport(r: string) {
    setLoading(true);
    setError("");
    try {
      const res = await fetch(`/api/reports?range=${r}`);
      const data = await res.json();
      if (!res.ok) setError(data.error || "Failed to load report");
      else setRows(data.rows || []);
    } catch {
      setError("Network error while loading report.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadReport(range);
  }, [range]);

  function handleExportCsv() {
    const headers = [
      "Employee ID",
      "Name",
      "Designation",
      "Assigned Leads",
      "Calls Completed",
      "Follow-ups Completed",
      "Meetings Scheduled",
      "Meetings Completed",
      "Proposals Sent",
      "Leads Converted",
      "Revenue Generated (INR)",
      "Pending Activities",
      "Overdue Activities",
    ];
    const data = rows.map((r) => [
      r.empCode,
      r.name,
      r.designation,
      r.assignedLeads,
      r.callsCompleted,
      r.followUpsCompleted,
      r.meetingsScheduled,
      r.meetingsCompleted,
      r.proposalsSent,
      r.leadsConverted,
      r.revenueGenerated,
      r.pendingActivities,
      r.overdueActivities,
    ]);
    downloadCsv(`levroun-sales-report-${range}.csv`, headers, data);
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Employee Performance Reports</h2>
          <p className="text-xs text-slate-500">
            Real-time metrics calculated from MongoDB records with CSV export.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <div className="inline-flex rounded-lg border border-slate-200 bg-white p-1">
            {(["daily", "weekly", "monthly"] as const).map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => setRange(r)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium capitalize cursor-pointer ${
                  range === r ? "bg-blue-600 text-white" : "text-slate-600 hover:bg-slate-100"
                }`}
              >
                {r}
              </button>
            ))}
          </div>
          <Button variant="outline" onClick={handleExportCsv} disabled={rows.length === 0}>
            <Download className="h-4 w-4" />
            Export CSV
          </Button>
        </div>
      </div>

      <ErrorBanner message={error} />

      {loading ? (
        <LoadingState label="Generating performance report..." />
      ) : rows.length === 0 ? (
        <EmptyState
          icon={<BarChart3 className="h-5 w-5" />}
          title="No report data yet"
          description="Add employees and start recording sales activities to populate performance reports."
        />
      ) : (
        <>
          <Card>
            <CardHeader>
              <CardTitle>Revenue by Employee ({range})</CardTitle>
              <CardDescription>Total converted client project value</CardDescription>
            </CardHeader>
            <CardContent className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={rows}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="name" tick={{ fontSize: 11 }} stroke="#64748b" />
                  <YAxis tick={{ fontSize: 11 }} stroke="#64748b" />
                  <Tooltip />
                  <Bar dataKey="revenueGenerated" name="Revenue (₹)" fill="#2563eb" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>

          <Card>
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/70 text-left text-slate-500">
                    <th className="px-4 py-3 font-medium">Employee</th>
                    <th className="px-2.5 py-3 font-medium text-right">Leads</th>
                    <th className="px-2.5 py-3 font-medium text-right">Calls</th>
                    <th className="px-2.5 py-3 font-medium text-right">FU Done</th>
                    <th className="px-2.5 py-3 font-medium text-right">Mtgs Sch.</th>
                    <th className="px-2.5 py-3 font-medium text-right">Mtgs Done</th>
                    <th className="px-2.5 py-3 font-medium text-right">Proposals</th>
                    <th className="px-2.5 py-3 font-medium text-right">Won</th>
                    <th className="px-2.5 py-3 font-medium text-right">Revenue</th>
                    <th className="px-2.5 py-3 font-medium text-right">Pending</th>
                    <th className="px-4 py-3 font-medium text-right">Overdue</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {rows.map((r) => (
                    <tr key={r.employeeId} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3">
                        <div className="font-semibold text-slate-900">{r.name}</div>
                        <div className="text-[11px] text-slate-400">{r.empCode} • {r.designation}</div>
                      </td>
                      <td className="px-2.5 py-3 text-right">{r.assignedLeads}</td>
                      <td className="px-2.5 py-3 text-right">{r.callsCompleted}</td>
                      <td className="px-2.5 py-3 text-right">{r.followUpsCompleted}</td>
                      <td className="px-2.5 py-3 text-right">{r.meetingsScheduled}</td>
                      <td className="px-2.5 py-3 text-right">{r.meetingsCompleted}</td>
                      <td className="px-2.5 py-3 text-right">{r.proposalsSent}</td>
                      <td className="px-2.5 py-3 text-right font-semibold text-emerald-700">{r.leadsConverted}</td>
                      <td className="px-2.5 py-3 text-right font-semibold text-slate-900 whitespace-nowrap">
                        {formatCurrency(r.revenueGenerated)}
                      </td>
                      <td className="px-2.5 py-3 text-right text-amber-700">{r.pendingActivities}</td>
                      <td className="px-4 py-3 text-right font-semibold text-rose-700">{r.overdueActivities}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </>
      )}
    </div>
  );
}
