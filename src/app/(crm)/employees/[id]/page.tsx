"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, Mail, Phone, Briefcase, Calendar } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { ErrorBanner, LoadingState } from "@/components/ui/states";
import { formatCurrency, formatDate } from "@/lib/utils";
import { STAGE_COLORS } from "@/lib/constants";

interface EmployeeProfile {
  employee: {
    _id: string;
    name: string;
    employeeId: string;
    phone: string;
    email: string;
    designation: string;
    joiningDate: string;
    status: string;
    monthlyTarget?: number;
    notes?: string;
  };
  performance: {
    assignedLeads: number;
    callsCompleted: number;
    followUpsCompleted: number;
    followUpsPending: number;
    meetingsScheduled: number;
    meetingsCompleted: number;
    proposalsSent: number;
    convertedClients: number;
    revenueGenerated: number;
  };
  leads: { _id: string; companyName: string; contactPerson: string; stage: string; expectedValue: number }[];
  calls: { _id: string; callDate: string; callType: string; outcome: string; lead?: { companyName?: string } }[];
  meetings: { _id: string; meetingDate: string; meetingTime: string; status: string; agenda: string; lead?: { companyName?: string } }[];
}

export default function EmployeeDetailPage() {
  const params = useParams<{ id: string }>();
  const [data, setData] = useState<EmployeeProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    async function load() {
      setLoading(true);
      try {
        const res = await fetch(`/api/employees/${params.id}`);
        const json = await res.json();
        if (!res.ok) setError(json.error || "Failed to load profile");
        else setData(json);
      } catch {
        setError("Network error");
      } finally {
        setLoading(false);
      }
    }
    load();
  }, [params.id]);

  if (loading) return <LoadingState label="Loading employee profile..." />;
  if (error || !data) return <ErrorBanner message={error || "Employee not found"} />;

  const { employee, performance } = data;

  return (
    <div className="space-y-5">
      <Link
        href="/employees"
        className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-blue-600"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        Back to Employees
      </Link>

      <Card>
        <CardContent className="p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-start gap-4">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-blue-600 text-lg font-bold text-white uppercase">
              {employee.name.slice(0, 1)}
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-xl font-bold text-slate-900">{employee.name}</h2>
                <Badge variant={employee.status === "Active" ? "green" : "slate"}>
                  {employee.status}
                </Badge>
              </div>
              <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-500">
                <span className="inline-flex items-center gap-1">
                  <Briefcase className="h-3.5 w-3.5" /> {employee.designation} ({employee.employeeId})
                </span>
                <span className="inline-flex items-center gap-1">
                  <Phone className="h-3.5 w-3.5" /> {employee.phone}
                </span>
                <span className="inline-flex items-center gap-1">
                  <Mail className="h-3.5 w-3.5" /> {employee.email}
                </span>
                <span className="inline-flex items-center gap-1">
                  <Calendar className="h-3.5 w-3.5" /> Joined {formatDate(employee.joiningDate)}
                </span>
              </div>
            </div>
          </div>
          <div className="text-left md:text-right">
            <div className="text-[11px] text-slate-500">Total Revenue Generated</div>
            <div className="text-2xl font-bold text-emerald-700">
              {formatCurrency(performance.revenueGenerated)}
            </div>
          </div>
        </CardContent>
      </Card>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5">
        {[
          { label: "Assigned Leads", value: performance.assignedLeads },
          { label: "Calls Completed", value: performance.callsCompleted },
          { label: "Follow-ups Done", value: performance.followUpsCompleted },
          { label: "Pending Follow-ups", value: performance.followUpsPending },
          { label: "Meetings Scheduled", value: performance.meetingsScheduled },
          { label: "Meetings Completed", value: performance.meetingsCompleted },
          { label: "Proposals Sent", value: performance.proposalsSent },
          { label: "Converted Clients", value: performance.convertedClients },
        ].map((item) => (
          <Card key={item.label}>
            <CardContent className="p-4">
              <div className="text-[11px] text-slate-500">{item.label}</div>
              <div className="mt-1 text-2xl font-bold text-slate-900">{item.value}</div>
            </CardContent>
          </Card>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card>
          <CardHeader>
            <CardTitle>Assigned Leads ({data.leads.length})</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {data.leads.length === 0 ? (
              <p className="text-xs text-slate-400 py-4 text-center">No assigned leads yet.</p>
            ) : (
              data.leads.map((l) => (
                <Link
                  key={l._id}
                  href={`/leads/${l._id}`}
                  className="flex items-center justify-between rounded-lg border border-slate-200 p-3 text-xs hover:bg-slate-50"
                >
                  <div>
                    <div className="font-semibold text-slate-900">{l.companyName}</div>
                    <div className="text-slate-500">{l.contactPerson}</div>
                  </div>
                  <div className="text-right space-y-1">
                    <span
                      className={`inline-block rounded-full border px-2 py-0.5 text-[10px] font-medium ${
                        STAGE_COLORS[l.stage] || ""
                      }`}
                    >
                      {l.stage}
                    </span>
                    <div className="text-[11px] font-medium text-slate-700">
                      {formatCurrency(l.expectedValue)}
                    </div>
                  </div>
                </Link>
              ))
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Recent Calls ({data.calls.length})</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {data.calls.length === 0 ? (
              <p className="text-xs text-slate-400 py-4 text-center">No calls recorded yet.</p>
            ) : (
              data.calls.map((c) => (
                <div key={c._id} className="rounded-lg border border-slate-200 p-3 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-slate-900">
                      {c.lead?.companyName || "Unknown"}
                    </span>
                    <Badge variant="blue">{c.outcome}</Badge>
                  </div>
                  <div className="mt-1 text-slate-500">
                    {c.callType} • {formatDate(c.callDate)}
                  </div>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
