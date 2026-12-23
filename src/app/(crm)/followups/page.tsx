"use client";

import React, { useEffect, useState } from "react";
import { Plus, CalendarClock, CheckCircle2, Trash2, AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input, Label, Select, Textarea } from "@/components/ui/input";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Modal } from "@/components/ui/modal";
import { EmptyState, ErrorBanner, LoadingState, SuccessBanner } from "@/components/ui/states";
import { FOLLOW_UP_STATUSES } from "@/lib/constants";
import { formatDate, toDateInputValue } from "@/lib/utils";

interface FollowUpRow {
  _id: string;
  lead?: { _id: string; companyName: string; contactPerson: string; phone: string };
  employee?: { _id: string; name: string };
  followUpDate: string;
  followUpTime: string;
  reason: string;
  previousDiscussion?: string;
  nextAction?: string;
  status: string;
}

const emptyForm = {
  lead: "",
  employee: "",
  followUpDate: toDateInputValue(new Date()),
  followUpTime: "11:00",
  reason: "",
  previousDiscussion: "",
  nextAction: "",
  status: "Pending",
};

export default function FollowUpsPage() {
  const [followUps, setFollowUps] = useState<FollowUpRow[]>([]);
  const [todayCount, setTodayCount] = useState(0);
  const [overdueCount, setOverdueCount] = useState(0);
  const [employees, setEmployees] = useState<{ _id: string; name: string }[]>([]);
  const [leads, setLeads] = useState<{ _id: string; companyName: string }[]>([]);
  const [tab, setTab] = useState<"all" | "today" | "overdue">("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState(emptyForm);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  async function loadOptions() {
    const [eRes, lRes] = await Promise.all([fetch("/api/employees"), fetch("/api/leads")]);
    if (eRes.ok) setEmployees((await eRes.json()).employees || []);
    if (lRes.ok) setLeads((await lRes.json()).leads || []);
  }

  async function loadFollowUps() {
    setLoading(true);
    setError("");
    try {
      const params = new URLSearchParams();
      if (tab !== "all") params.set("filter", tab);
      if (statusFilter !== "all") params.set("status", statusFilter);
      const res = await fetch(`/api/followups?${params.toString()}`);
      const data = await res.json();
      if (!res.ok) setError(data.error || "Failed to load follow-ups");
      else {
        setFollowUps(data.followUps || []);
        setTodayCount(data.todayCount || 0);
        setOverdueCount(data.overdueCount || 0);
      }
    } catch {
      setError("Network error while loading follow-ups.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadOptions();
  }, []);

  useEffect(() => {
    loadFollowUps();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab, statusFilter]);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError("");
    try {
      const res = await fetch("/api/followups", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const data = await res.json();
      if (!res.ok) setError(data.error || "Failed to schedule follow-up");
      else {
        setSuccess("Follow-up scheduled.");
        setModalOpen(false);
        setForm(emptyForm);
        loadFollowUps();
      }
    } catch {
      setError("Network error");
    } finally {
      setSaving(false);
    }
  }

  async function updateStatus(id: string, status: string) {
    const res = await fetch(`/api/followups/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status }),
    });
    if (res.ok) {
      setSuccess(`Follow-up marked ${status}.`);
      loadFollowUps();
    }
  }

  async function handleDelete(id: string) {
    if (!confirm("Delete this follow-up?")) return;
    const res = await fetch(`/api/followups/${id}`, { method: "DELETE" });
    if (res.ok) {
      setSuccess("Follow-up deleted.");
      loadFollowUps();
    }
  }

  const badgeVariant = (s: string) =>
    s === "Completed" ? "green" : s === "Overdue" ? "red" : s === "Rescheduled" ? "purple" : "amber";

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Follow-up Management</h2>
          <p className="text-xs text-slate-500">
            Stay on top of today&apos;s and overdue customer follow-ups.
          </p>
        </div>
        <Button onClick={() => setModalOpen(true)}>
          <Plus className="h-4 w-4" />
          Schedule Follow-up
        </Button>
      </div>

      {/* Prominent today / overdue highlight cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
        <button
          type="button"
          onClick={() => setTab("today")}
          className={`text-left rounded-xl border p-4 transition-colors cursor-pointer ${
            tab === "today" ? "border-amber-400 bg-amber-50" : "border-slate-200 bg-white hover:bg-slate-50"
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-amber-800">Today&apos;s Follow-ups</span>
            <CalendarClock className="h-4 w-4 text-amber-600" />
          </div>
          <div className="mt-1 text-2xl font-bold text-amber-900">{todayCount}</div>
        </button>
        <button
          type="button"
          onClick={() => setTab("overdue")}
          className={`text-left rounded-xl border p-4 transition-colors cursor-pointer ${
            tab === "overdue" ? "border-rose-400 bg-rose-50" : "border-slate-200 bg-white hover:bg-slate-50"
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-rose-800">Overdue Follow-ups</span>
            <AlertTriangle className="h-4 w-4 text-rose-600" />
          </div>
          <div className="mt-1 text-2xl font-bold text-rose-900">{overdueCount}</div>
        </button>
      </div>

      <ErrorBanner message={error} />
      <SuccessBanner message={success} />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-lg border border-slate-200 bg-white p-1">
          {(["all", "today", "overdue"] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setTab(t)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium capitalize cursor-pointer ${
                tab === t ? "bg-blue-600 text-white" : "text-slate-600 hover:bg-slate-100"
              }`}
            >
              {t === "all" ? "All Follow-ups" : t}
            </button>
          ))}
        </div>
        <Select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="w-44"
        >
          <option value="all">All Statuses</option>
          {FOLLOW_UP_STATUSES.map((s) => (
            <option key={s} value={s}>{s}</option>
          ))}
        </Select>
      </div>

      {loading ? (
        <LoadingState label="Loading follow-ups..." />
      ) : followUps.length === 0 ? (
        <EmptyState
          icon={<CalendarClock className="h-5 w-5" />}
          title="No follow-ups found"
          description="Schedule a follow-up to ensure no lead goes cold."
          action={
            <Button onClick={() => setModalOpen(true)}>
              <Plus className="h-4 w-4" />
              Schedule Follow-up
            </Button>
          }
        />
      ) : (
        <Card>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-left text-slate-500">
                  <th className="px-4 py-3 font-medium">Due Date</th>
                  <th className="px-3 py-3 font-medium">Customer</th>
                  <th className="px-3 py-3 font-medium">Assigned Employee</th>
                  <th className="px-3 py-3 font-medium">Reason / Discussion</th>
                  <th className="px-3 py-3 font-medium">Status</th>
                  <th className="px-4 py-3 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {followUps.map((f) => (
                  <tr key={f._id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3 whitespace-nowrap">
                      <div className="font-semibold text-slate-900">{formatDate(f.followUpDate)}</div>
                      <div className="text-[11px] text-slate-400">{f.followUpTime}</div>
                    </td>
                    <td className="px-3 py-3">
                      <div className="font-semibold text-slate-900">{f.lead?.companyName || "—"}</div>
                      <div className="text-[11px] text-slate-400">{f.lead?.phone}</div>
                    </td>
                    <td className="px-3 py-3 text-slate-700">{f.employee?.name || "—"}</td>
                    <td className="px-3 py-3 max-w-xs">
                      <div className="font-medium text-slate-800">{f.reason}</div>
                      {f.previousDiscussion && (
                        <div className="text-[11px] text-slate-500 truncate">{f.previousDiscussion}</div>
                      )}
                    </td>
                    <td className="px-3 py-3">
                      <Badge variant={badgeVariant(f.status)}>{f.status}</Badge>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-end gap-1.5">
                        {f.status !== "Completed" && (
                          <button
                            type="button"
                            onClick={() => updateStatus(f._id, "Completed")}
                            className="inline-flex items-center gap-1 rounded-md bg-emerald-50 px-2 py-1 text-[11px] font-medium text-emerald-700 hover:bg-emerald-100 cursor-pointer"
                          >
                            <CheckCircle2 className="h-3 w-3" /> Complete
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handleDelete(f._id)}
                          className="rounded-md p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
                          title="Delete"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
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
        title="Schedule Follow-up"
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div className="space-y-1.5">
              <Label>Customer / Lead *</Label>
              <Select required value={form.lead} onChange={(e) => setForm({ ...form, lead: e.target.value })}>
                <option value="">Select customer</option>
                {leads.map((l) => (
                  <option key={l._id} value={l._id}>{l.companyName}</option>
                ))}
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Assigned Employee *</Label>
              <Select required value={form.employee} onChange={(e) => setForm({ ...form, employee: e.target.value })}>
                <option value="">Select employee</option>
                {employees.map((e) => (
                  <option key={e._id} value={e._id}>{e.name}</option>
                ))}
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Follow-up Date *</Label>
              <Input
                type="date"
                required
                value={form.followUpDate}
                onChange={(e) => setForm({ ...form, followUpDate: e.target.value })}
              />
            </div>
            <div className="space-y-1.5">
              <Label>Follow-up Time *</Label>
              <Input
                type="time"
                required
                value={form.followUpTime}
                onChange={(e) => setForm({ ...form, followUpTime: e.target.value })}
              />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label>Follow-up Reason *</Label>
            <Input
              required
              value={form.reason}
              onChange={(e) => setForm({ ...form, reason: e.target.value })}
              placeholder="e.g. Confirm proposal pricing & timeline"
            />
          </div>
          <div className="space-y-1.5">
            <Label>Previous Discussion</Label>
            <Textarea
              value={form.previousDiscussion}
              onChange={(e) => setForm({ ...form, previousDiscussion: e.target.value })}
            />
          </div>
          <div className="space-y-1.5">
            <Label>Next Action</Label>
            <Input
              value={form.nextAction}
              onChange={(e) => setForm({ ...form, nextAction: e.target.value })}
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>Cancel</Button>
            <Button type="submit" disabled={saving}>{saving ? "Saving..." : "Schedule Follow-up"}</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
