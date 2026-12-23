"use client";

import React, { useEffect, useMemo, useState } from "react";
import { Plus, CalendarDays, List, CheckCircle2, Trash2, MapPin } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input, Label, Select, Textarea } from "@/components/ui/input";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Modal } from "@/components/ui/modal";
import { EmptyState, ErrorBanner, LoadingState, SuccessBanner } from "@/components/ui/states";
import { MEETING_STATUSES, MEETING_TYPES } from "@/lib/constants";
import { formatDate, toDateInputValue } from "@/lib/utils";

interface MeetingRow {
  _id: string;
  lead?: { _id: string; companyName: string; contactPerson: string };
  employee?: { _id: string; name: string };
  meetingDate: string;
  meetingTime: string;
  meetingType: string;
  locationOrLink?: string;
  agenda: string;
  discussionNotes?: string;
  result?: string;
  nextAction?: string;
  status: string;
}

const emptyForm = {
  lead: "",
  employee: "",
  meetingDate: toDateInputValue(new Date()),
  meetingTime: "14:00",
  meetingType: "Online (Video)",
  locationOrLink: "",
  agenda: "",
  discussionNotes: "",
  result: "",
  nextAction: "",
  status: "Scheduled",
};

export default function MeetingsPage() {
  const [meetings, setMeetings] = useState<MeetingRow[]>([]);
  const [employees, setEmployees] = useState<{ _id: string; name: string }[]>([]);
  const [leads, setLeads] = useState<{ _id: string; companyName: string }[]>([]);
  const [view, setView] = useState<"list" | "calendar">("list");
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

  async function loadMeetings() {
    setLoading(true);
    setError("");
    try {
      const params = new URLSearchParams();
      if (statusFilter !== "all") params.set("status", statusFilter);
      const res = await fetch(`/api/meetings?${params.toString()}`);
      const data = await res.json();
      if (!res.ok) setError(data.error || "Failed to load meetings");
      else setMeetings(data.meetings || []);
    } catch {
      setError("Network error while loading meetings.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadOptions();
  }, []);

  useEffect(() => {
    loadMeetings();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [statusFilter]);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError("");
    try {
      const res = await fetch("/api/meetings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const data = await res.json();
      if (!res.ok) setError(data.error || "Failed to schedule meeting");
      else {
        setSuccess("Meeting scheduled.");
        setModalOpen(false);
        setForm(emptyForm);
        loadMeetings();
      }
    } catch {
      setError("Network error");
    } finally {
      setSaving(false);
    }
  }

  async function markCompleted(id: string) {
    const res = await fetch(`/api/meetings/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: "Completed" }),
    });
    if (res.ok) {
      setSuccess("Meeting marked completed.");
      loadMeetings();
    }
  }

  async function handleDelete(id: string) {
    if (!confirm("Delete this meeting?")) return;
    const res = await fetch(`/api/meetings/${id}`, { method: "DELETE" });
    if (res.ok) {
      setSuccess("Meeting deleted.");
      loadMeetings();
    }
  }

  // Group meetings by date for calendar view
  const calendarDays = useMemo(() => {
    const now = new Date();
    const year = now.getFullYear();
    const month = now.getMonth();
    const firstDay = new Date(year, month, 1).getDay();
    const totalDays = new Date(year, month + 1, 0).getDate();
    const cells: { day: number | null; items: MeetingRow[] }[] = [];
    for (let i = 0; i < firstDay; i++) cells.push({ day: null, items: [] });
    for (let d = 1; d <= totalDays; d++) {
      const items = meetings.filter((m) => {
        const md = new Date(m.meetingDate);
        return md.getFullYear() === year && md.getMonth() === month && md.getDate() === d;
      });
      cells.push({ day: d, items });
    }
    return {
      monthLabel: now.toLocaleDateString("en-IN", { month: "long", year: "numeric" }),
      cells,
    };
  }, [meetings]);

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Meeting Management</h2>
          <p className="text-xs text-slate-500">
            Schedule and track customer meetings in list or calendar view.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <div className="inline-flex rounded-lg border border-slate-200 bg-white p-1">
            <button
              type="button"
              onClick={() => setView("list")}
              className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium cursor-pointer ${
                view === "list" ? "bg-blue-600 text-white" : "text-slate-600"
              }`}
            >
              <List className="h-3.5 w-3.5" /> List
            </button>
            <button
              type="button"
              onClick={() => setView("calendar")}
              className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium cursor-pointer ${
                view === "calendar" ? "bg-blue-600 text-white" : "text-slate-600"
              }`}
            >
              <CalendarDays className="h-3.5 w-3.5" /> Calendar
            </button>
          </div>
          <Button onClick={() => setModalOpen(true)}>
            <Plus className="h-4 w-4" />
            Schedule Meeting
          </Button>
        </div>
      </div>

      <ErrorBanner message={error} />
      <SuccessBanner message={success} />

      <div className="flex justify-end">
        <Select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="w-44">
          <option value="all">All Statuses</option>
          {MEETING_STATUSES.map((s) => (
            <option key={s} value={s}>{s}</option>
          ))}
        </Select>
      </div>

      {loading ? (
        <LoadingState label="Loading meetings..." />
      ) : view === "calendar" ? (
        <Card>
          <CardContent className="p-4">
            <div className="mb-3 text-sm font-semibold text-slate-900">{calendarDays.monthLabel}</div>
            <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-medium text-slate-500 mb-1">
              {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d) => (
                <div key={d} className="py-1">{d}</div>
              ))}
            </div>
            <div className="grid grid-cols-7 gap-1">
              {calendarDays.cells.map((cell, idx) => (
                <div
                  key={idx}
                  className={`min-h-[88px] rounded-lg border p-1.5 text-[10px] ${
                    cell.day ? "border-slate-200 bg-white" : "border-transparent bg-slate-50/50"
                  }`}
                >
                  {cell.day && (
                    <>
                      <div className="font-semibold text-slate-700 mb-1">{cell.day}</div>
                      <div className="space-y-1">
                        {cell.items.map((m) => (
                          <div
                            key={m._id}
                            className="rounded bg-blue-50 border border-blue-200 px-1.5 py-0.5 text-blue-800 truncate"
                            title={`${m.meetingTime} — ${m.lead?.companyName}: ${m.agenda}`}
                          >
                            {m.meetingTime} {m.lead?.companyName}
                          </div>
                        ))}
                      </div>
                    </>
                  )}
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      ) : meetings.length === 0 ? (
        <EmptyState
          icon={<CalendarDays className="h-5 w-5" />}
          title="No meetings scheduled"
          description="Schedule meetings with qualified leads to move deals forward."
          action={
            <Button onClick={() => setModalOpen(true)}>
              <Plus className="h-4 w-4" />
              Schedule Meeting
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
                  <th className="px-3 py-3 font-medium">Customer</th>
                  <th className="px-3 py-3 font-medium">Employee</th>
                  <th className="px-3 py-3 font-medium">Type & Location</th>
                  <th className="px-3 py-3 font-medium">Agenda</th>
                  <th className="px-3 py-3 font-medium">Status</th>
                  <th className="px-4 py-3 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {meetings.map((m) => (
                  <tr key={m._id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3 whitespace-nowrap">
                      <div className="font-semibold text-slate-900">{formatDate(m.meetingDate)}</div>
                      <div className="text-[11px] text-slate-400">{m.meetingTime}</div>
                    </td>
                    <td className="px-3 py-3 font-semibold text-slate-900">{m.lead?.companyName || "—"}</td>
                    <td className="px-3 py-3 text-slate-700">{m.employee?.name || "—"}</td>
                    <td className="px-3 py-3">
                      <Badge variant="purple">{m.meetingType}</Badge>
                      {m.locationOrLink && (
                        <div className="mt-1 flex items-center gap-1 text-[11px] text-slate-500 truncate max-w-[180px]">
                          <MapPin className="h-3 w-3 shrink-0" /> {m.locationOrLink}
                        </div>
                      )}
                    </td>
                    <td className="px-3 py-3 max-w-xs truncate text-slate-700">{m.agenda}</td>
                    <td className="px-3 py-3">
                      <Badge
                        variant={
                          m.status === "Completed"
                            ? "green"
                            : m.status === "Missed" || m.status === "Cancelled"
                            ? "red"
                            : "blue"
                        }
                      >
                        {m.status}
                      </Badge>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-end gap-1">
                        {m.status === "Scheduled" && (
                          <button
                            type="button"
                            onClick={() => markCompleted(m._id)}
                            className="inline-flex items-center gap-1 rounded-md bg-emerald-50 px-2 py-1 text-[11px] font-medium text-emerald-700 hover:bg-emerald-100 cursor-pointer"
                          >
                            <CheckCircle2 className="h-3 w-3" /> Complete
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handleDelete(m._id)}
                          className="rounded-md p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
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

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Schedule Meeting" maxWidthClass="max-w-2xl">
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div className="space-y-1.5">
              <Label>Customer / Company *</Label>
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
              <Label>Meeting Date *</Label>
              <Input type="date" required value={form.meetingDate} onChange={(e) => setForm({ ...form, meetingDate: e.target.value })} />
            </div>
            <div className="space-y-1.5">
              <Label>Meeting Time *</Label>
              <Input type="time" required value={form.meetingTime} onChange={(e) => setForm({ ...form, meetingTime: e.target.value })} />
            </div>
            <div className="space-y-1.5">
              <Label>Meeting Type</Label>
              <Select value={form.meetingType} onChange={(e) => setForm({ ...form, meetingType: e.target.value })}>
                {MEETING_TYPES.map((t) => (
                  <option key={t} value={t}>{t}</option>
                ))}
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Location / Online Link</Label>
              <Input value={form.locationOrLink} onChange={(e) => setForm({ ...form, locationOrLink: e.target.value })} placeholder="Google Meet link or office address" />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label>Meeting Agenda *</Label>
            <Input required value={form.agenda} onChange={(e) => setForm({ ...form, agenda: e.target.value })} placeholder="Product demo & requirements walkthrough" />
          </div>
          <div className="space-y-1.5">
            <Label>Discussion Notes</Label>
            <Textarea value={form.discussionNotes} onChange={(e) => setForm({ ...form, discussionNotes: e.target.value })} />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>Cancel</Button>
            <Button type="submit" disabled={saving}>{saving ? "Saving..." : "Schedule Meeting"}</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
