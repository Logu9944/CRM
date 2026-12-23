"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  Plus,
  Search,
  UserPlus,
  Edit2,
  Eye,
  Trash2,
  ArrowUpRight,
  Upload,
  Phone,
  MessageCircle,
  Mail,
  PhoneCall,
  Zap,
  X,
} from "lucide-react";
import { BulkImportModal } from "@/components/BulkImportModal";
import { Button } from "@/components/ui/button";
import { Input, Label, Select, Textarea } from "@/components/ui/input";
import { Card, CardContent } from "@/components/ui/card";
import { Modal } from "@/components/ui/modal";
import { InitialAvatar } from "@/components/ui/visuals";
import { EmptyState, ErrorBanner, LoadingState, SuccessBanner } from "@/components/ui/states";
import {
  CALL_OUTCOMES,
  CALL_TYPES,
  LEAD_SOURCES,
  LEAD_STAGES,
  STAGE_COLORS,
} from "@/lib/constants";
import { formatCurrency, formatDate, toDateInputValue } from "@/lib/utils";
import { buildMailtoUrl, buildTelUrl, buildWhatsAppUrl } from "@/lib/comm";

interface EmployeeOption {
  _id: string;
  name: string;
  employeeId: string;
  status: string;
}

interface LeadRow {
  _id: string;
  companyName: string;
  contactPerson: string;
  phone: string;
  email?: string;
  location?: string;
  businessType?: string;
  requiredService: string;
  source: string;
  assignedEmployee?: EmployeeOption | null;
  stage: string;
  expectedValue: number;
  notes?: string;
  convertedClientId?: string | null;
  createdAt: string;
  lastActivityAt: string;
}

const emptyForm = {
  companyName: "",
  contactPerson: "",
  phone: "",
  email: "",
  location: "",
  businessType: "",
  requiredService: "",
  source: "Website",
  assignedEmployee: "",
  stage: "New Lead",
  expectedValue: "",
  notes: "",
};

const emptyQuick = {
  companyName: "",
  contactPerson: "",
  phone: "",
  requiredService: "",
  expectedValue: "",
  assignedEmployee: "",
};

export default function LeadsPage() {
  const [leads, setLeads] = useState<LeadRow[]>([]);
  const [employees, setEmployees] = useState<EmployeeOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [stageFilter, setStageFilter] = useState("all");
  const [employeeFilter, setEmployeeFilter] = useState("all");
  const [sortBy, setSortBy] = useState("createdAt");
  const [modalOpen, setModalOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [editing, setEditing] = useState<LeadRow | null>(null);
  const [form, setForm] = useState(emptyForm);
  const [quick, setQuick] = useState(emptyQuick);
  const [quickSaving, setQuickSaving] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  // Quick Log Call modal state
  const [callLead, setCallLead] = useState<LeadRow | null>(null);
  const [callForm, setCallForm] = useState({
    employee: "",
    callType: "First Call",
    outcome: "Interested",
    discussionNotes: "",
    nextAction: "",
    nextFollowUpDate: "",
    createFollowUp: true,
  });
  const [callSaving, setCallSaving] = useState(false);

  async function loadEmployees() {
    try {
      const res = await fetch("/api/employees");
      if (res.ok) {
        const data = await res.json();
        setEmployees(data.employees || []);
      }
    } catch {
      // silent
    }
  }

  async function loadLeads(overrideSearch?: string) {
    setLoading(true);
    setError("");
    try {
      const params = new URLSearchParams();
      const q = overrideSearch !== undefined ? overrideSearch : search;
      if (q) params.set("search", q);
      if (stageFilter !== "all") params.set("stage", stageFilter);
      if (employeeFilter !== "all") params.set("employee", employeeFilter);
      params.set("sortBy", sortBy);
      const res = await fetch(`/api/leads?${params.toString()}`);
      const data = await res.json();
      if (!res.ok) setError(data.error || "Failed to load leads");
      else setLeads(data.leads || []);
    } catch {
      setError("Network error while loading leads.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadEmployees();
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      loadLeads();
    }, 200);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search, stageFilter, employeeFilter, sortBy]);

  function openCreate() {
    setEditing(null);
    setForm(emptyForm);
    setError("");
    setModalOpen(true);
  }

  function openEdit(lead: LeadRow) {
    setEditing(lead);
    setForm({
      companyName: lead.companyName || "",
      contactPerson: lead.contactPerson || "",
      phone: lead.phone || "",
      email: lead.email || "",
      location: lead.location || "",
      businessType: lead.businessType || "",
      requiredService: lead.requiredService || "",
      source: lead.source || "Website",
      assignedEmployee: lead.assignedEmployee?._id || "",
      stage: lead.stage || "New Lead",
      expectedValue: lead.expectedValue ? String(lead.expectedValue) : "",
      notes: lead.notes || "",
    });
    setError("");
    setModalOpen(true);
  }

  function openQuickCall(lead: LeadRow) {
    setCallLead(lead);
    setCallForm({
      employee: lead.assignedEmployee?._id || employees[0]?._id || "",
      callType: "First Call",
      outcome: "Interested",
      discussionNotes: "",
      nextAction: "",
      nextFollowUpDate: "",
      createFollowUp: true,
    });
  }

  async function handleQuickAdd(e: React.FormEvent) {
    e.preventDefault();
    if (!quick.companyName.trim() || !quick.phone.trim()) {
      setError("Please enter at least Company/Shop Name and Phone.");
      return;
    }
    setQuickSaving(true);
    setError("");
    setSuccess("");
    try {
      const res = await fetch("/api/leads", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          companyName: quick.companyName.trim(),
          contactPerson: quick.contactPerson.trim() || quick.companyName.trim(),
          phone: quick.phone.trim(),
          requiredService: quick.requiredService.trim() || "General Inquiry",
          source: "Direct",
          stage: "New Lead",
          expectedValue: quick.expectedValue ? Number(quick.expectedValue) : 0,
          assignedEmployee: quick.assignedEmployee || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Failed to add lead");
      } else {
        setSuccess(`Quickly added "${quick.companyName.trim()}"!`);
        // Keep assignedEmployee sticky for rapid batch entry
        setQuick({
          ...emptyQuick,
          assignedEmployee: quick.assignedEmployee,
        });
        loadLeads();
      }
    } catch {
      setError("Network error while adding lead.");
    } finally {
      setQuickSaving(false);
    }
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError("");
    setSuccess("");
    try {
      const payload = {
        ...form,
        assignedEmployee: form.assignedEmployee || null,
        expectedValue: form.expectedValue ? Number(form.expectedValue) : 0,
      };
      const res = await fetch(editing ? `/api/leads/${editing._id}` : "/api/leads", {
        method: editing ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Failed to save lead");
      } else {
        setSuccess(editing ? "Lead updated." : "Lead created successfully.");
        setModalOpen(false);
        loadLeads();
      }
    } catch {
      setError("Network error while saving lead.");
    } finally {
      setSaving(false);
    }
  }

  async function handleQuickCallSave(e: React.FormEvent) {
    e.preventDefault();
    if (!callLead) return;
    if (!callForm.employee) {
      setError("Please select an employee before logging a call.");
      return;
    }
    setCallSaving(true);
    setError("");
    try {
      const now = new Date();
      const callTime = `${String(now.getHours()).padStart(2, "0")}:${String(
        now.getMinutes()
      ).padStart(2, "0")}`;
      const res = await fetch("/api/calls", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          employee: callForm.employee,
          lead: callLead._id,
          callDate: toDateInputValue(now),
          callTime,
          callType: callForm.callType,
          outcome: callForm.outcome,
          discussionNotes: callForm.discussionNotes,
          nextAction: callForm.nextAction,
          nextFollowUpDate: callForm.nextFollowUpDate || null,
          createFollowUp: callForm.createFollowUp,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Failed to log call");
      } else {
        setSuccess(
          `Call logged for ${callLead.companyName || callLead.contactPerson} (${callForm.outcome}).`
        );
        setCallLead(null);
        loadLeads();
      }
    } catch {
      setError("Network error while logging call.");
    } finally {
      setCallSaving(false);
    }
  }

  async function handleStageChange(leadId: string, stage: string) {
    try {
      const res = await fetch(`/api/leads/${leadId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ stage }),
      });
      if (res.ok) {
        setLeads((prev) => prev.map((l) => (l._id === leadId ? { ...l, stage } : l)));
        setSuccess(`Stage updated to "${stage}".`);
      }
    } catch {
      setError("Network error while updating stage.");
    }
  }

  async function handleConvert(lead: LeadRow) {
    const displayName = lead.companyName || lead.contactPerson || "this lead";
    if (!confirm(`Convert "${displayName}" into a client?`)) return;
    try {
      const res = await fetch(`/api/leads/${lead._id}/convert`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ projectValue: lead.expectedValue || 0 }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Failed to convert lead");
      } else {
        setSuccess(`${displayName} converted to a client and moved to onboarding.`);
        loadLeads();
      }
    } catch {
      setError("Network error while converting lead.");
    }
  }

  async function handleArchive(lead: LeadRow) {
    const displayName = lead.companyName || lead.contactPerson || "this lead";
    if (!confirm(`Archive lead "${displayName}"?`)) return;
    try {
      const res = await fetch(`/api/leads/${lead._id}`, { method: "DELETE" });
      if (res.ok) {
        setSuccess(`Archived ${displayName}.`);
        loadLeads();
      }
    } catch {
      setError("Network error while archiving lead.");
    }
  }

  const hasFilters = Boolean(search || stageFilter !== "all" || employeeFilter !== "all");

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-slate-900">Lead Management</h2>
          <p className="text-xs text-slate-500">
            Quickly add leads, reach out via Call / WhatsApp / Email, and track every stage.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" onClick={() => setImportOpen(true)}>
            <Upload className="h-4 w-4" />
            Bulk Import
          </Button>
          <Button onClick={openCreate}>
            <Plus className="h-4 w-4" />
            Full Form
          </Button>
        </div>
      </div>

      {/* Quick Fill Lead Bar */}
      <Card className="border-blue-200/80 bg-gradient-to-r from-blue-50/60 via-white to-white">
        <CardContent className="p-4">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-blue-700 mb-3">
            <Zap className="h-3.5 w-3.5" />
            Quick Fill Lead
            <span className="text-[11px] font-normal text-slate-400 ml-1">
              (Press Enter to save fast — assigned owner stays selected for rapid entry)
            </span>
          </div>
          <form
            onSubmit={handleQuickAdd}
            className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-2.5"
          >
            <Input
              className="lg:col-span-3 bg-white"
              placeholder="Shop / Company Name *"
              value={quick.companyName}
              onChange={(e) => setQuick({ ...quick, companyName: e.target.value })}
              required
            />
            <Input
              className="lg:col-span-2 bg-white"
              placeholder="Contact Person"
              value={quick.contactPerson}
              onChange={(e) => setQuick({ ...quick, contactPerson: e.target.value })}
            />
            <Input
              className="lg:col-span-2 bg-white"
              placeholder="Phone Number *"
              value={quick.phone}
              onChange={(e) => setQuick({ ...quick, phone: e.target.value })}
              required
            />
            <Input
              className="lg:col-span-2 bg-white"
              placeholder="Required Service"
              value={quick.requiredService}
              onChange={(e) => setQuick({ ...quick, requiredService: e.target.value })}
            />
            <Input
              className="lg:col-span-1 bg-white"
              type="number"
              min="0"
              placeholder="Value ₹"
              value={quick.expectedValue}
              onChange={(e) => setQuick({ ...quick, expectedValue: e.target.value })}
            />
            <Select
              className="lg:col-span-1 bg-white"
              value={quick.assignedEmployee}
              onChange={(e) => setQuick({ ...quick, assignedEmployee: e.target.value })}
              aria-label="Assign employee"
            >
              <option value="">Owner</option>
              {employees.map((emp) => (
                <option key={emp._id} value={emp._id}>
                  {emp.name}
                </option>
              ))}
            </Select>
            <Button type="submit" disabled={quickSaving} className="lg:col-span-1">
              {quickSaving ? "..." : "Add"}
            </Button>
          </form>
        </CardContent>
      </Card>

      <ErrorBanner message={error} />
      <SuccessBanner message={success} />

      {/* Search & Filters */}
      <Card>
        <CardContent className="p-3.5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5">
          <div className="relative lg:col-span-2">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
            <Input
              placeholder="Instant search company, contact, phone..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-10 rounded-full bg-slate-50/70"
            />
          </div>
          <Select
            value={stageFilter}
            onChange={(e) => setStageFilter(e.target.value)}
            className="rounded-full"
          >
            <option value="all">All Stages</option>
            {LEAD_STAGES.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </Select>
          <Select
            value={employeeFilter}
            onChange={(e) => setEmployeeFilter(e.target.value)}
            className="rounded-full"
          >
            <option value="all">All Employees</option>
            <option value="unassigned">Unassigned</option>
            {employees.map((emp) => (
              <option key={emp._id} value={emp._id}>
                {emp.name}
              </option>
            ))}
          </Select>
          <Select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value)}
            className="rounded-full"
          >
            <option value="createdAt">Newest First</option>
            <option value="expectedValue">Highest Value</option>
            <option value="lastActivityAt">Recent Activity</option>
            <option value="companyName">Company A–Z</option>
          </Select>
          {hasFilters ? (
            <Button
              variant="outline"
              className="rounded-full"
              onClick={() => {
                setSearch("");
                setStageFilter("all");
                setEmployeeFilter("all");
              }}
            >
              <X className="h-3.5 w-3.5" /> Clear
            </Button>
          ) : (
            <div className="hidden lg:flex items-center justify-end pr-2 text-xs font-medium text-slate-400">
              {leads.length} lead{leads.length === 1 ? "" : "s"}
            </div>
          )}
        </CardContent>
      </Card>

      {loading ? (
        <LoadingState label="Loading leads..." />
      ) : leads.length === 0 ? (
        <EmptyState
          icon={<UserPlus className="h-5 w-5" />}
          title="No leads found"
          description="Use the Quick Fill bar above, bulk import an Excel file, or adjust your filters."
          action={
            <Button onClick={openCreate}>
              <Plus className="h-4 w-4" />
              Add First Lead
            </Button>
          }
        />
      ) : (
        <Card>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50/70 text-left text-slate-500">
                  <th className="px-4 py-3.5 font-semibold">Company / Contact</th>
                  <th className="px-3 py-3.5 font-semibold">Communicate</th>
                  <th className="px-3 py-3.5 font-semibold">Service / Owner</th>
                  <th className="px-3 py-3.5 font-semibold">Stage</th>
                  <th className="px-3 py-3.5 font-semibold text-right">Value</th>
                  <th className="px-3 py-3.5 font-semibold">Added</th>
                  <th className="px-4 py-3.5 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {leads.map((lead) => {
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

                  return (
                    <tr key={lead._id} className="hover:bg-blue-50/25 transition-colors">
                      <td className="px-4 py-3.5">
                        <Link
                          href={`/leads/${lead._id}`}
                          className="flex items-center gap-2.5 group"
                        >
                          <InitialAvatar name={displayName} size="sm" />
                          <div className="min-w-0">
                            <div className="font-semibold text-slate-900 group-hover:text-blue-600 truncate max-w-[180px]">
                              {displayName}
                            </div>
                            <div className="text-[11px] text-slate-400 truncate max-w-[180px]">
                              {lead.contactPerson || "—"} {lead.phone ? `• ${lead.phone}` : ""}
                            </div>
                          </div>
                        </Link>
                      </td>

                      {/* One-click proper communication buttons */}
                      <td className="px-3 py-3.5">
                        <div className="flex items-center gap-1.5">
                          {telUrl && (
                            <a
                              href={telUrl}
                              title={`Call ${lead.phone}`}
                              className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-blue-200 bg-blue-50 text-blue-600 hover:bg-blue-100 transition-colors"
                            >
                              <Phone className="h-3.5 w-3.5" />
                            </a>
                          )}
                          {waUrl && (
                            <a
                              href={waUrl}
                              target="_blank"
                              rel="noreferrer"
                              title="Message on WhatsApp"
                              className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-emerald-200 bg-emerald-50 text-emerald-600 hover:bg-emerald-100 transition-colors"
                            >
                              <MessageCircle className="h-3.5 w-3.5" />
                            </a>
                          )}
                          {mailUrl && (
                            <a
                              href={mailUrl}
                              title={`Email ${lead.email}`}
                              className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-violet-200 bg-violet-50 text-violet-600 hover:bg-violet-100 transition-colors"
                            >
                              <Mail className="h-3.5 w-3.5" />
                            </a>
                          )}
                          <button
                            type="button"
                            onClick={() => openQuickCall(lead)}
                            title="Log Call Activity"
                            className="inline-flex items-center gap-1 h-7 rounded-lg border border-slate-200 bg-white px-2 text-[10px] font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
                          >
                            <PhoneCall className="h-3 w-3 text-cyan-600" />
                            Log
                          </button>
                        </div>
                      </td>

                      <td className="px-3 py-3.5">
                        <div className="text-slate-800 font-medium truncate max-w-[160px]">
                          {lead.requiredService || "—"}
                        </div>
                        <div className="text-[11px] text-slate-400 truncate max-w-[160px]">
                          {lead.assignedEmployee?.name || "Unassigned"}
                          {lead.source ? ` • ${lead.source}` : ""}
                        </div>
                      </td>

                      <td className="px-3 py-3.5">
                        <select
                          value={lead.stage}
                          onChange={(e) => handleStageChange(lead._id, e.target.value)}
                          className={`rounded-full border px-2.5 py-1 text-[11px] font-medium cursor-pointer focus:outline-none ${
                            STAGE_COLORS[lead.stage] || "bg-slate-100"
                          }`}
                        >
                          {LEAD_STAGES.map((s) => (
                            <option key={s} value={s} className="bg-white text-slate-900">
                              {s}
                            </option>
                          ))}
                        </select>
                      </td>

                      <td className="px-3 py-3.5 text-right font-bold text-slate-900 whitespace-nowrap">
                        {lead.expectedValue > 0 ? formatCurrency(lead.expectedValue) : "—"}
                      </td>

                      <td className="px-3 py-3.5 text-slate-500 whitespace-nowrap">
                        {formatDate(lead.createdAt)}
                      </td>

                      <td className="px-4 py-3.5">
                        <div className="flex items-center justify-end gap-1">
                          {!lead.convertedClientId && lead.stage !== "Lost" && (
                            <button
                              type="button"
                              onClick={() => handleConvert(lead)}
                              className="rounded-lg px-2 py-1 text-[11px] font-semibold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 cursor-pointer inline-flex items-center gap-0.5"
                              title="Convert to Client"
                            >
                              Convert <ArrowUpRight className="h-3 w-3" />
                            </button>
                          )}
                          <Link
                            href={`/leads/${lead._id}`}
                            className="rounded-lg border border-slate-200 p-1.5 text-slate-500 hover:bg-blue-50 hover:text-blue-600 hover:border-blue-200"
                            title="View timeline & details"
                          >
                            <Eye className="h-3.5 w-3.5" />
                          </Link>
                          <button
                            type="button"
                            onClick={() => openEdit(lead)}
                            className="rounded-lg border border-slate-200 p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
                            title="Edit"
                          >
                            <Edit2 className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleArchive(lead)}
                            className="rounded-lg border border-slate-200 p-1.5 text-slate-500 hover:bg-rose-50 hover:text-rose-600 hover:border-rose-200 cursor-pointer"
                            title="Archive"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* Full Add/Edit Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? "Edit Lead" : "Add New Lead"}
        description="Complete lead details saved directly to your Excel workbook."
        maxWidthClass="max-w-2xl"
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div className="space-y-1.5">
              <Label>Shop / Company Name *</Label>
              <Input
                required
                value={form.companyName}
                onChange={(e) => setForm({ ...form, companyName: e.target.value })}
                placeholder="e.g. Acme Tech Solutions"
              />
            </div>
            <div className="space-y-1.5">
              <Label>Contact Person *</Label>
              <Input
                required
                value={form.contactPerson}
                onChange={(e) => setForm({ ...form, contactPerson: e.target.value })}
                placeholder="e.g. Priya Sharma"
              />
            </div>
            <div className="space-y-1.5">
              <Label>Phone Number *</Label>
              <Input
                required
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                placeholder="+91 98765 43210"
              />
            </div>
            <div className="space-y-1.5">
              <Label>Email</Label>
              <Input
                type="email"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                placeholder="contact@company.com"
              />
            </div>
            <div className="space-y-1.5">
              <Label>Company Location</Label>
              <Input
                value={form.location}
                onChange={(e) => setForm({ ...form, location: e.target.value })}
                placeholder="e.g. Bengaluru, KA"
              />
            </div>
            <div className="space-y-1.5">
              <Label>Business Type</Label>
              <Input
                value={form.businessType}
                onChange={(e) => setForm({ ...form, businessType: e.target.value })}
                placeholder="e.g. Retail / Manufacturing"
              />
            </div>
            <div className="space-y-1.5">
              <Label>Required Service *</Label>
              <Input
                required
                value={form.requiredService}
                onChange={(e) => setForm({ ...form, requiredService: e.target.value })}
                placeholder="e.g. Website & CRM Development"
              />
            </div>
            <div className="space-y-1.5">
              <Label>Lead Source *</Label>
              <Select
                value={form.source}
                onChange={(e) => setForm({ ...form, source: e.target.value })}
              >
                {LEAD_SOURCES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Assigned Employee</Label>
              <Select
                value={form.assignedEmployee}
                onChange={(e) => setForm({ ...form, assignedEmployee: e.target.value })}
              >
                <option value="">Unassigned</option>
                {employees.map((emp) => (
                  <option key={emp._id} value={emp._id}>
                    {emp.name} ({emp.employeeId})
                  </option>
                ))}
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Lead Stage</Label>
              <Select
                value={form.stage}
                onChange={(e) => setForm({ ...form, stage: e.target.value })}
              >
                {LEAD_STAGES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </Select>
            </div>
            <div className="space-y-1.5 sm:col-span-2">
              <Label>Expected Project Value (₹)</Label>
              <Input
                type="number"
                min="0"
                value={form.expectedValue}
                onChange={(e) => setForm({ ...form, expectedValue: e.target.value })}
                placeholder="250000"
              />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label>Notes</Label>
            <Textarea
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
              placeholder="Requirements, budget notes, decision maker info..."
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? "Saving..." : editing ? "Update Lead" : "Create Lead"}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Quick Log Call Modal */}
      <Modal
        open={Boolean(callLead)}
        onClose={() => setCallLead(null)}
        title={
          callLead
            ? `Log Call — ${callLead.companyName || callLead.contactPerson}`
            : "Log Call"
        }
        description="Record the call outcome and optionally schedule the next follow-up right away."
      >
        <form onSubmit={handleQuickCallSave} className="space-y-3.5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label>Employee *</Label>
              <Select
                required
                value={callForm.employee}
                onChange={(e) => setCallForm({ ...callForm, employee: e.target.value })}
              >
                <option value="">Select employee</option>
                {employees.map((e) => (
                  <option key={e._id} value={e._id}>
                    {e.name}
                  </option>
                ))}
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Call Type</Label>
              <Select
                value={callForm.callType}
                onChange={(e) => setCallForm({ ...callForm, callType: e.target.value })}
              >
                {CALL_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </Select>
            </div>
            <div className="space-y-1.5 sm:col-span-2">
              <Label>Call Outcome *</Label>
              <Select
                value={callForm.outcome}
                onChange={(e) => setCallForm({ ...callForm, outcome: e.target.value })}
              >
                {CALL_OUTCOMES.map((o) => (
                  <option key={o} value={o}>
                    {o}
                  </option>
                ))}
              </Select>
            </div>
          </div>
          <div className="space-y-1.5">
            <Label>Discussion Notes</Label>
            <Textarea
              value={callForm.discussionNotes}
              onChange={(e) => setCallForm({ ...callForm, discussionNotes: e.target.value })}
              placeholder="What did the customer say?"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label>Next Action</Label>
              <Input
                value={callForm.nextAction}
                onChange={(e) => setCallForm({ ...callForm, nextAction: e.target.value })}
                placeholder="Send quote / Demo"
              />
            </div>
            <div className="space-y-1.5">
              <Label>Next Follow-up Date</Label>
              <Input
                type="date"
                value={callForm.nextFollowUpDate}
                onChange={(e) => setCallForm({ ...callForm, nextFollowUpDate: e.target.value })}
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setCallLead(null)}>
              Cancel
            </Button>
            <Button type="submit" disabled={callSaving}>
              {callSaving ? "Saving..." : "Save Call"}
            </Button>
          </div>
        </form>
      </Modal>

      <BulkImportModal
        open={importOpen}
        onClose={() => setImportOpen(false)}
        type="leads"
        onImported={loadLeads}
      />
    </div>
  );
}
