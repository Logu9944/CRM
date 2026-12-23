"use client";

import React, { useEffect, useState } from "react";
import { Plus, PhoneCall, Trash2, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input, Label, Select, Textarea } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Modal } from "@/components/ui/modal";
import { EmptyState, ErrorBanner, LoadingState, SuccessBanner } from "@/components/ui/states";
import { CALL_OUTCOMES, CALL_TYPES } from "@/lib/constants";
import { formatDate, toDateInputValue } from "@/lib/utils";

interface CallRow {
  _id: string;
  employee?: { _id: string; name: string; employeeId: string };
  lead?: { _id: string; companyName: string; contactPerson: string; phone: string };
  callDate: string;
  callTime: string;
  callType: string;
  outcome: string;
  discussionNotes?: string;
  nextAction?: string;
  nextFollowUpDate?: string | null;
}

interface EmpReport {
  employeeId: string;
  name: string;
  total: number;
  interested: number;
  meetings: number;
}

const emptyForm = {
  employee: "",
  lead: "",
  callDate: toDateInputValue(new Date()),
  callTime: "10:30",
  callType: "First Call",
  outcome: "Interested",
  discussionNotes: "",
  nextAction: "",
  nextFollowUpDate: "",
  createFollowUp: false,
};

const outcomeVariant = (outcome: string) => {
  if (outcome === "Interested" || outcome === "Meeting Required") return "green";
  if (outcome === "Not Interested") return "red";
  if (outcome === "Call Back") return "amber";
  return "slate";
};

export default function CallsPage() {
  const [calls, setCalls] = useState<CallRow[]>([]);
  const [employeeReport, setEmployeeReport] = useState<EmpReport[]>([]);
  const [employees, setEmployees] = useState<{ _id: string; name: string }[]>([]);
  const [leads, setLeads] = useState<{ _id: string; companyName: string; contactPerson: string }[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [employeeFilter, setEmployeeFilter] = useState("all");
  const [outcomeFilter, setOutcomeFilter] = useState("all");
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState(emptyForm);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  async function loadOptions() {
    const [empRes, leadRes] = await Promise.all([
      fetch("/api/employees"),
      fetch("/api/leads"),
    ]);
    if (empRes.ok) {
      const d = await empRes.json();
      setEmployees(d.employees || []);
    }
    if (leadRes.ok) {
      const d = await leadRes.json();
      setLeads(d.leads || []);
    }
  }

  async function loadCalls() {
    setLoading(true);
    setError("");
    try {
      const params = new URLSearchParams();
      if (employeeFilter !== "all") params.set("employee", employeeFilter);
      if (outcomeFilter !== "all") params.set("outcome", outcomeFilter);
      if (search) params.set("search", search);
      const res = await fetch(`/api/calls?${params.toString()}`);
      const data = await res.json();
      if (!res.ok) setError(data.error || "Failed to load calls");
      else {
        setCalls(data.calls || []);
        setEmployeeReport(data.employeeReport || []);
      }
    } catch {
      setError("Network error while loading call activities.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadOptions();
  }, []);

  useEffect(() => {
    loadCalls();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [employeeFilter, outcomeFilter]);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError("");
    setSuccess("");
    try {
      const res = await fetch("/api/calls", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...form,
          nextFollowUpDate: form.nextFollowUpDate || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Failed to record call");
      } else {
        setSuccess("Call activity recorded.");
        setModalOpen(false);
        setForm(emptyForm);
        loadCalls();
      }
    } catch {
      setError("Network error while saving call.");
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(id: string) {
    if (!confirm("Delete this call activity record?")) return;
    const res = await fetch(`/api/calls/${id}`, { method: "DELETE" });
    if (res.ok) {
      setSuccess("Call record deleted.");
      loadCalls();
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Call Activities</h2>
          <p className="text-xs text-slate-500">
            Log and monitor every sales call, outcome, and next follow-up.
          </p>
        </div>
        <Button onClick={() => setModalOpen(true)}>
          <Plus className="h-4 w-4" />
          Log Call
        </Button>
      </div>

      <ErrorBanner message={error} />
      <SuccessBanner message={success} />

      {/* Employee-wise call summary */}
      {employeeReport.length > 0 && (
        <Card>
          <CardHeader className="pb-2">
            <CardTitle>Employee-wise Call Report (Total: {calls.length})</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-wrap gap-3">
            {employeeReport.map((rep) => (
              <div
                key={rep.employeeId}
                className="rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs min-w-[160px]"
              >
                <div className="font-semibold text-slate-900">{rep.name}</div>
                <div className="mt-1 text-slate-600">
                  <strong>{rep.total}</strong> calls • {rep.interested} interested • {rep.meetings} meeting req.
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      <Card>
        <CardContent className="p-3.5 flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
            <Input
              placeholder="Search employee, customer, or notes..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && loadCalls()}
              className="pl-9"
            />
          </div>
          <Select value={employeeFilter} onChange={(e) => setEmployeeFilter(e.target.value)} className="sm:w-44">
            <option value="all">All Employees</option>
            {employees.map((e) => (
              <option key={e._id} value={e._id}>{e.name}</option>
            ))}
          </Select>
          <Select value={outcomeFilter} onChange={(e) => setOutcomeFilter(e.target.value)} className="sm:w-44">
            <option value="all">All Outcomes</option>
            {CALL_OUTCOMES.map((o) => (
              <option key={o} value={o}>{o}</option>
            ))}
          </Select>
        </CardContent>
      </Card>

      {loading ? (
        <LoadingState label="Loading call activities..." />
      ) : calls.length === 0 ? (
        <EmptyState
          icon={<PhoneCall className="h-5 w-5" />}
          title="No call activities yet"
          description="Record employee sales calls to build accurate call reports and follow-up schedules."
          action={
            <Button onClick={() => setModalOpen(true)}>
              <Plus className="h-4 w-4" />
              Log First Call
            </Button>
          }
        />
      ) : (
        <Card>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-left text-slate-500">
                  <th className="px-4 py-3 font-medium">Date & Time</th>
                  <th className="px-3 py-3 font-medium">Employee</th>
                  <th className="px-3 py-3 font-medium">Lead / Customer</th>
                  <th className="px-3 py-3 font-medium">Type</th>
                  <th className="px-3 py-3 font-medium">Outcome</th>
                  <th className="px-3 py-3 font-medium">Discussion / Next Action</th>
                  <th className="px-3 py-3 font-medium">Next Follow-up</th>
                  <th className="px-4 py-3 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {calls.map((call) => (
                  <tr key={call._id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3 whitespace-nowrap">
                      <div className="font-medium text-slate-900">{formatDate(call.callDate)}</div>
                      <div className="text-[11px] text-slate-400">{call.callTime}</div>
                    </td>
                    <td className="px-3 py-3 font-medium text-slate-800">
                      {call.employee?.name || "—"}
                    </td>
                    <td className="px-3 py-3">
                      <div className="font-semibold text-slate-900">{call.lead?.companyName || "—"}</div>
                      <div className="text-[11px] text-slate-400">{call.lead?.contactPerson}</div>
                    </td>
                    <td className="px-3 py-3 text-slate-600 whitespace-nowrap">{call.callType}</td>
                    <td className="px-3 py-3">
                      <Badge variant={outcomeVariant(call.outcome)}>{call.outcome}</Badge>
                    </td>
                    <td className="px-3 py-3 max-w-xs">
                      <div className="text-slate-700 truncate">{call.discussionNotes || "—"}</div>
                      {call.nextAction && (
                        <div className="text-[11px] text-blue-600 truncate">Next: {call.nextAction}</div>
                      )}
                    </td>
                    <td className="px-3 py-3 whitespace-nowrap text-slate-600">
                      {call.nextFollowUpDate ? formatDate(call.nextFollowUpDate) : "—"}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => handleDelete(call._id)}
                        className="rounded-md p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
                        title="Delete"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Log Sales Call"
        description="Record a completed call activity for any employee and lead."
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div className="space-y-1.5">
              <Label>Employee *</Label>
              <Select
                required
                value={form.employee}
                onChange={(e) => setForm({ ...form, employee: e.target.value })}
              >
                <option value="">Select employee</option>
                {employees.map((e) => (
                  <option key={e._id} value={e._id}>{e.name}</option>
                ))}
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Lead / Customer *</Label>
              <Select
                required
                value={form.lead}
                onChange={(e) => setForm({ ...form, lead: e.target.value })}
              >
                <option value="">Select lead</option>
                {leads.map((l) => (
                  <option key={l._id} value={l._id}>{l.companyName} — {l.contactPerson}</option>
                ))}
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Call Date *</Label>
              <Input
                type="date"
                required
                value={form.callDate}
                onChange={(e) => setForm({ ...form, callDate: e.target.value })}
              />
            </div>
            <div className="space-y-1.5">
              <Label>Call Time *</Label>
              <Input
                type="time"
                required
                value={form.callTime}
                onChange={(e) => setForm({ ...form, callTime: e.target.value })}
              />
            </div>
            <div className="space-y-1.5">
              <Label>Call Type *</Label>
              <Select
                value={form.callType}
                onChange={(e) => setForm({ ...form, callType: e.target.value })}
              >
                {CALL_TYPES.map((t) => (
                  <option key={t} value={t}>{t}</option>
                ))}
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Call Outcome *</Label>
              <Select
                value={form.outcome}
                onChange={(e) => setForm({ ...form, outcome: e.target.value })}
              >
                {CALL_OUTCOMES.map((o) => (
                  <option key={o} value={o}>{o}</option>
                ))}
              </Select>
            </div>
          </div>
          <div className="space-y-1.5">
            <Label>Discussion Notes</Label>
            <Textarea
              value={form.discussionNotes}
              onChange={(e) => setForm({ ...form, discussionNotes: e.target.value })}
              placeholder="Summary of the call conversation..."
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div className="space-y-1.5">
              <Label>Next Action</Label>
              <Input
                value={form.nextAction}
                onChange={(e) => setForm({ ...form, nextAction: e.target.value })}
                placeholder="Send brochure / Schedule demo"
              />
            </div>
            <div className="space-y-1.5">
              <Label>Next Follow-up Date</Label>
              <Input
                type="date"
                value={form.nextFollowUpDate}
                onChange={(e) => setForm({ ...form, nextFollowUpDate: e.target.value })}
              />
            </div>
          </div>
          {form.nextFollowUpDate && (
            <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={form.createFollowUp}
                onChange={(e) => setForm({ ...form, createFollowUp: e.target.checked })}
              />
              Also add this date automatically to Follow-ups
            </label>
          )}
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? "Saving..." : "Save Call"}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
