"use client";

import React, { useEffect, useState } from "react";
import {
  Plus,
  FileText,
  Trash2,
  Search,
  HardDrive,
  ExternalLink,
  MessageCircle,
  Mail,
  Upload,
  Download,
  CloudUpload,
  AlertTriangle,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input, Label, Select, Textarea } from "@/components/ui/input";
import { Card, CardContent } from "@/components/ui/card";
import { Modal } from "@/components/ui/modal";
import { EmptyState, ErrorBanner, LoadingState, SuccessBanner } from "@/components/ui/states";
import { PROPOSAL_STATUSES } from "@/lib/constants";
import { formatCurrency, formatDate, toDateInputValue } from "@/lib/utils";
import { buildQuotationShareMessage } from "@/lib/drive-helper";
import { normalizePhoneForWhatsApp } from "@/lib/comm";

interface ProposalRow {
  _id: string;
  proposalNumber: string;
  lead?: { _id: string; companyName: string; contactPerson?: string; phone?: string; email?: string };
  employee?: { _id: string; name: string } | null;
  serviceName: string;
  amount: number;
  sentDate?: string | null;
  validUntil?: string | null;
  status: string;
  notes?: string;
  driveUrl?: string;
  driveFolderId?: string;
  driveFileId?: string;
  driveFileName?: string;
  driveSharing?: "private" | "view" | "comment" | "edit";
  driveSyncStatus?: "not_linked" | "linked" | "synced" | "pending";
  attachmentType?: "drive" | "local" | "";
  localFileName?: string;
  localFileSize?: number;
  localMimeType?: string;
  localStorageUrl?: string;
  localUploadedAt?: string;
}

const emptyForm = {
  proposalNumber: `PROP-${new Date().getFullYear()}-`,
  lead: "",
  employee: "",
  serviceName: "",
  amount: "",
  sentDate: toDateInputValue(new Date()),
  validUntil: "",
  status: "Draft",
  notes: "",
  driveUrl: "",
  driveFileName: "",
  driveSharing: "view" as "private" | "view" | "comment" | "edit",
};

export default function ProposalsPage() {
  const [proposals, setProposals] = useState<ProposalRow[]>([]);
  const [leads, setLeads] = useState<{ _id: string; companyName: string; requiredService?: string; expectedValue?: number }[]>([]);
  const [employees, setEmployees] = useState<{ _id: string; name: string }[]>([]);
  const [statusFilter, setStatusFilter] = useState("all");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [driveModal, setDriveModal] = useState<ProposalRow | null>(null);
  const [localFile, setLocalFile] = useState<File | null>(null);
  const [localUploading, setLocalUploading] = useState(false);
  const [localError, setLocalError] = useState("");
  const [driveUploadingId, setDriveUploadingId] = useState<string | null>(null);
  const [authReconnectPrompt, setAuthReconnectPrompt] = useState("");
  const [form, setForm] = useState(emptyForm);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  async function loadOptions() {
    try {
      const [lRes, eRes] = await Promise.all([fetch("/api/leads"), fetch("/api/employees")]);
      if (lRes.ok) setLeads((await lRes.json()).leads || []);
      if (eRes.ok) setEmployees((await eRes.json()).employees || []);
    } catch {
      // silent
    }
  }

  async function loadProposals() {
    setLoading(true);
    setError("");
    try {
      const params = new URLSearchParams();
      if (statusFilter !== "all") params.set("status", statusFilter);
      if (search) params.set("search", search);
      const res = await fetch(`/api/proposals?${params.toString()}`);
      const data = await res.json();
      if (!res.ok) setError(data.error || "Failed to load proposals");
      else setProposals(data.proposals || []);
    } catch {
      setError("Network error");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadOptions();
  }, []);

  useEffect(() => {
    loadProposals();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [statusFilter]);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError("");
    try {
      const res = await fetch("/api/proposals", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...form,
          amount: Number(form.amount) || 0,
          employee: form.employee || null,
          sentDate: form.sentDate || null,
          validUntil: form.validUntil || null,
          driveSyncStatus: form.driveUrl ? "linked" : "not_linked",
        }),
      });
      const data = await res.json();
      if (!res.ok) setError(data.error || "Failed to create proposal");
      else {
        setSuccess("Proposal saved.");
        setModalOpen(false);
        setForm({
          ...emptyForm,
          proposalNumber: `PROP-${new Date().getFullYear()}-${String(proposals.length + 2).padStart(2, "0")}`,
        });
        loadProposals();
      }
    } catch {
      setError("Network error");
    } finally {
      setSaving(false);
    }
  }

  function openDriveModal(p: ProposalRow) {
    setDriveModal(p);
    setLocalFile(null);
    setLocalError("");
  }

  async function handleSaveToGoogleDrive(p: ProposalRow, confirmDuplicate = false) {
    setDriveUploadingId(p._id);
    setError("");
    setAuthReconnectPrompt("");
    setSuccess("");
    try {
      const res = await fetch(`/api/proposals/${p._id}/drive-upload`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ confirmDuplicate }),
      });
      const data = await res.json();
      if (res.status === 409 && data.code === "DUPLICATE_FILE") {
        if (confirm(`${data.error}\n\nClick OK to attach it to ${p.proposalNumber} anyway.`)) {
          await handleSaveToGoogleDrive(p, true);
        }
        return;
      }
      if (res.status === 401 && data.code === "DRIVE_AUTH_REQUIRED") {
        setAuthReconnectPrompt(
          data.error ||
            "Google Drive authentication expired. Please reconnect Google Drive in Settings → Integrations."
        );
        return;
      }
      if (!res.ok) {
        setError(data.error || "Failed to upload to Google Drive.");
      } else {
        setSuccess(data.message || `Uploaded '${p.localFileName}' to ${p.proposalNumber}`);
        if (driveModal?._id === p._id) setDriveModal(data.proposal);
        loadProposals();
      }
    } catch {
      setError("Network error while saving to Google Drive.");
    } finally {
      setDriveUploadingId(null);
    }
  }

  async function handleUploadLocalFile() {
    if (!driveModal || !localFile) {
      setLocalError("Please choose a file first.");
      return;
    }
    const allowed = [".pdf", ".doc", ".docx", ".xls", ".xlsx", ".png", ".jpg", ".jpeg"];
    const ext = localFile.name.slice(localFile.name.lastIndexOf(".")).toLowerCase();
    if (!allowed.includes(ext)) {
      setLocalError("Unsupported file type. Allowed: PDF, DOC, DOCX, XLS, XLSX, PNG, JPG.");
      return;
    }
    if (localFile.size > 10 * 1024 * 1024) {
      setLocalError("File exceeds the 10 MB limit.");
      return;
    }
    setLocalUploading(true);
    setLocalError("");
    try {
      const fd = new FormData();
      fd.append("file", localFile);
      const res = await fetch(`/api/proposals/${driveModal._id}/upload`, {
        method: "POST",
        body: fd,
      });
      const data = await res.json();
      if (!res.ok) {
        setLocalError(data.error || "Failed to upload file.");
      } else {
        setSuccess(`Uploaded '${localFile.name}' to ${driveModal.proposalNumber}`);
        setDriveModal(data.proposal);
        setLocalFile(null);
        loadProposals();
      }
    } catch {
      setLocalError("Network error while uploading file.");
    } finally {
      setLocalUploading(false);
    }
  }

  async function handleRemoveLocalFile() {
    if (!driveModal || !confirm("Remove the uploaded local quotation file?")) return;
    setLocalUploading(true);
    try {
      const res = await fetch(`/api/proposals/${driveModal._id}/upload`, {
        method: "DELETE",
      });
      const data = await res.json();
      if (res.ok) {
        setSuccess(`Removed local file from ${driveModal.proposalNumber}.`);
        setDriveModal(data.proposal);
        loadProposals();
      }
    } finally {
      setLocalUploading(false);
    }
  }

  async function updateStatus(id: string, status: string) {
    try {
      const res = await fetch(`/api/proposals/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      if (res.ok) {
        setSuccess(`Proposal status updated to ${status}.`);
        loadProposals();
      }
    } catch {
      setError("Network error while updating status.");
    }
  }

  async function handleArchive(id: string) {
    if (!confirm("Archive this proposal?")) return;
    try {
      const res = await fetch(`/api/proposals/${id}`, { method: "DELETE" });
      if (res.ok) {
        setSuccess("Proposal archived.");
        loadProposals();
      }
    } catch {
      setError("Network error while archiving proposal.");
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-slate-900">Proposal Management</h2>
          <p className="text-xs text-slate-500">
            Create, attach Google Drive quotations or local files, and send proposals directly to customers.
          </p>
        </div>
        <Button onClick={() => setModalOpen(true)}>
          <Plus className="h-4 w-4" />
          New Proposal
        </Button>
      </div>

      <ErrorBanner message={error} />
      {authReconnectPrompt && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs text-amber-900">
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0" />
            <span>{authReconnectPrompt}</span>
          </div>
          <a href="/settings">
            <Button size="sm" variant="outline" type="button">
              Reconnect in Settings
            </Button>
          </a>
        </div>
      )}
      <SuccessBanner message={success} />

      <Card>
        <CardContent className="p-3.5 flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
            <Input
              placeholder="Search proposal number or service..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && loadProposals()}
              className="pl-9 rounded-full bg-slate-50/70"
            />
          </div>
          <Select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="sm:w-44 rounded-full">
            <option value="all">All Statuses</option>
            {PROPOSAL_STATUSES.map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
          </Select>
        </CardContent>
      </Card>

      {loading ? (
        <LoadingState label="Loading proposals..." />
      ) : proposals.length === 0 ? (
        <EmptyState
          icon={<FileText className="h-5 w-5" />}
          title="No proposals yet"
          description="Create proposals and attach Google Drive links or local quotation files."
          action={
            <Button onClick={() => setModalOpen(true)}>
              <Plus className="h-4 w-4" />
              Create First Proposal
            </Button>
          }
        />
      ) : (
        <Card>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50/70 text-left text-slate-500">
                  <th className="px-4 py-3 font-semibold">Proposal #</th>
                  <th className="px-3 py-3 font-semibold">Customer</th>
                  <th className="px-3 py-3 font-semibold">Service</th>
                  <th className="px-3 py-3 font-semibold text-right">Amount</th>
                  <th className="px-3 py-3 font-semibold">Google Drive / File</th>
                  <th className="px-3 py-3 font-semibold">Sent / Valid</th>
                  <th className="px-3 py-3 font-semibold">Status</th>
                  <th className="px-4 py-3 font-semibold text-right">Share & Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {proposals.map((p) => {
                  const shareMsg = buildQuotationShareMessage({
                    proposalNumber: p.proposalNumber,
                    customerName: p.lead?.contactPerson || p.lead?.companyName,
                    serviceName: p.serviceName,
                    amount: p.amount,
                    driveUrl: p.driveUrl,
                  });
                  const waPhone = normalizePhoneForWhatsApp(p.lead?.phone);
                  const waUrl = waPhone
                    ? `https://wa.me/${waPhone}?text=${encodeURIComponent(shareMsg)}`
                    : null;
                  const mailUrl = p.lead?.email
                    ? `mailto:${encodeURIComponent(p.lead.email)}?subject=${encodeURIComponent(
                        `Quotation ${p.proposalNumber} — Levroun India Pvt Ltd`
                      )}&body=${encodeURIComponent(shareMsg)}`
                    : null;

                  return (
                    <tr key={p._id} className="hover:bg-blue-50/25">
                      <td className="px-4 py-3 font-bold text-blue-700 whitespace-nowrap">
                        {p.proposalNumber}
                      </td>
                      <td className="px-3 py-3">
                        <div className="font-semibold text-slate-900">{p.lead?.companyName || "—"}</div>
                        <div className="text-[11px] text-slate-400">{p.employee?.name || "—"}</div>
                      </td>
                      <td className="px-3 py-3 text-slate-700">{p.serviceName}</td>
                      <td className="px-3 py-3 text-right font-bold text-slate-900 whitespace-nowrap">
                        {formatCurrency(p.amount)}
                      </td>
                      <td className="px-3 py-3">
                        <div className="flex items-center gap-1.5 whitespace-nowrap">
                          {p.driveUrl && (
                            <a
                              href={p.driveUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1 rounded-full bg-emerald-50 border border-emerald-200 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 hover:bg-emerald-100 max-w-[120px]"
                              title={`${p.driveFileName || "Open in Google Drive"} (Sharing: ${p.driveSharing || "view"})`}
                            >
                              <HardDrive className="h-3 w-3 shrink-0" />
                              <span className="truncate">{p.driveFileName || "Drive"}</span>
                              <ExternalLink className="h-2.5 w-2.5 shrink-0" />
                            </a>
                          )}
                          {p.localFileName && !p.driveUrl && (
                            <button
                              type="button"
                              onClick={() => handleSaveToGoogleDrive(p)}
                              disabled={driveUploadingId === p._id}
                              title="Upload to Levroun Proposals / [Year] / [Proposal #] - [Customer Name]/"
                              className="inline-flex items-center gap-1 rounded-full bg-indigo-50 border border-indigo-200 px-2 py-0.5 text-[10px] font-semibold text-indigo-700 hover:bg-indigo-100 cursor-pointer disabled:opacity-50"
                            >
                              <CloudUpload className="h-3 w-3" />
                              {driveUploadingId === p._id ? "Saving..." : "Save to Drive"}
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => openDriveModal(p)}
                            className="inline-flex items-center gap-1 rounded-full border border-dashed border-slate-300 px-2 py-0.5 text-[10px] font-medium text-slate-600 hover:border-blue-400 hover:text-blue-700 cursor-pointer"
                          >
                            {p.driveUrl || p.localFileName ? "Edit" : (
                              <>
                                <Upload className="h-3 w-3" /> Attach
                              </>
                            )}
                          </button>
                        </div>
                      </td>
                      <td className="px-3 py-3 text-slate-500 whitespace-nowrap">
                        <div>Sent: {formatDate(p.sentDate)}</div>
                        <div
                          className={`text-[11px] flex items-center gap-1 ${
                            p.sentDate && p.validUntil && new Date(p.validUntil) < new Date(p.sentDate)
                              ? "text-amber-700 font-semibold"
                              : "text-slate-400"
                          }`}
                        >
                          Valid: {formatDate(p.validUntil)}
                          {p.sentDate && p.validUntil && new Date(p.validUntil) < new Date(p.sentDate) && (
                            <AlertTriangle className="h-3 w-3 text-amber-600" aria-label="Valid date is earlier than Sent date" />
                          )}
                        </div>
                      </td>
                      <td className="px-3 py-3">
                        <select
                          value={p.status}
                          onChange={(e) => updateStatus(p._id, e.target.value)}
                          className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium cursor-pointer"
                        >
                          {PROPOSAL_STATUSES.map((s) => (
                            <option key={s} value={s}>{s}</option>
                          ))}
                        </select>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center justify-end gap-1">
                          {waUrl && (
                            <a
                              href={waUrl}
                              target="_blank"
                              rel="noreferrer"
                              title="Send Quotation on WhatsApp (includes Drive link)"
                              className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-emerald-200 bg-emerald-50 text-emerald-600 hover:bg-emerald-100"
                            >
                              <MessageCircle className="h-3.5 w-3.5" />
                            </a>
                          )}
                          {mailUrl && (
                            <a
                              href={mailUrl}
                              title="Send Quotation via Email (includes Drive link)"
                              className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-violet-200 bg-violet-50 text-violet-600 hover:bg-violet-100"
                            >
                              <Mail className="h-3.5 w-3.5" />
                            </a>
                          )}
                          <button
                            type="button"
                            onClick={() => handleArchive(p._id)}
                            className="rounded-lg border border-slate-200 p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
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

      {/* New Proposal Modal */}
      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Create Proposal" maxWidthClass="max-w-2xl">
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div className="space-y-1.5">
              <Label>Proposal Number *</Label>
              <Input
                required
                value={form.proposalNumber}
                onChange={(e) => setForm({ ...form, proposalNumber: e.target.value })}
                placeholder="PROP-2026-25"
              />
            </div>
            <div className="space-y-1.5">
              <Label>Customer / Lead *</Label>
              <Select
                required
                value={form.lead}
                onChange={(e) => {
                  const sel = leads.find((l) => l._id === e.target.value);
                  setForm({
                    ...form,
                    lead: e.target.value,
                    serviceName: form.serviceName || sel?.requiredService || "",
                    amount: form.amount || (sel?.expectedValue ? String(sel.expectedValue) : ""),
                  });
                }}
              >
                <option value="">Select lead</option>
                {leads.map((l) => (
                  <option key={l._id} value={l._id}>{l.companyName}</option>
                ))}
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Service Name *</Label>
              <Input
                required
                value={form.serviceName}
                onChange={(e) => setForm({ ...form, serviceName: e.target.value })}
              />
            </div>
            <div className="space-y-1.5">
              <Label>Proposal Amount (₹) *</Label>
              <Input
                required
                type="number"
                min="0"
                value={form.amount}
                onChange={(e) => setForm({ ...form, amount: e.target.value })}
              />
            </div>
            <div className="space-y-1.5">
              <Label>Assigned Employee</Label>
              <Select value={form.employee} onChange={(e) => setForm({ ...form, employee: e.target.value })}>
                <option value="">Auto from lead</option>
                {employees.map((e) => (
                  <option key={e._id} value={e._id}>{e.name}</option>
                ))}
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Status</Label>
              <Select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}>
                {PROPOSAL_STATUSES.map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Sent Date</Label>
              <Input type="date" value={form.sentDate} onChange={(e) => setForm({ ...form, sentDate: e.target.value })} />
            </div>
            <div className="space-y-1.5">
              <Label>Valid Until</Label>
              <Input type="date" value={form.validUntil} onChange={(e) => setForm({ ...form, validUntil: e.target.value })} />
              {form.sentDate && form.validUntil && new Date(form.validUntil) < new Date(form.sentDate) && (
                <p className="text-[11px] text-amber-700 flex items-center gap-1">
                  <AlertTriangle className="h-3 w-3" /> Valid date is earlier than Sent date.
                </p>
              )}
            </div>
          </div>

          <div className="rounded-xl border border-blue-100 bg-blue-50/40 p-3.5 space-y-3">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-blue-800">
              <HardDrive className="h-3.5 w-3.5" /> Google Drive Quotation (Optional)
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="sm:col-span-2 space-y-1">
                <Label>Google Drive File / Folder Link</Label>
                <Input
                  value={form.driveUrl}
                  onChange={(e) => setForm({ ...form, driveUrl: e.target.value })}
                  placeholder="https://drive.google.com/file/d/..."
                />
              </div>
              <div className="space-y-1">
                <Label>Quotation File Label</Label>
                <Input
                  value={form.driveFileName}
                  onChange={(e) => setForm({ ...form, driveFileName: e.target.value })}
                  placeholder="Quotation.pdf"
                />
              </div>
              <div className="space-y-1">
                <Label>Sharing Permission</Label>
                <Select
                  value={form.driveSharing}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      driveSharing: e.target.value as "private" | "view" | "comment" | "edit",
                    })
                  }
                >
                  <option value="view">Viewer (Anyone with link)</option>
                  <option value="comment">Commenter</option>
                  <option value="edit">Editor</option>
                  <option value="private">Private</option>
                </Select>
              </div>
            </div>
          </div>

          <div className="space-y-1.5">
            <Label>Notes</Label>
            <Textarea value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>Cancel</Button>
            <Button type="submit" disabled={saving}>{saving ? "Saving..." : "Save Proposal"}</Button>
          </div>
        </form>
      </Modal>

      {/* Quotation Attachment Modal (Local File Upload Only) */}
      <Modal
        open={Boolean(driveModal)}
        onClose={() => setDriveModal(null)}
        title={driveModal ? `Quotation Attachment — ${driveModal.proposalNumber}` : ""}
        description="Upload a local quotation file (PDF, DOC/DOCX, XLS/XLSX, PNG/JPG up to 10 MB)."
      >
        {driveModal && (
          <div className="space-y-3.5 text-xs">
            {driveModal.localFileName && (
              <div className="rounded-xl border border-blue-200 bg-blue-50/50 p-3 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="font-semibold text-slate-900 truncate">
                    {driveModal.localFileName}
                  </div>
                  <div className="text-[10px] text-slate-500">
                    {driveModal.localFileSize
                      ? `${(driveModal.localFileSize / 1024).toFixed(1)} KB`
                      : "Attached"}
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <a href={`/api/proposals/${driveModal._id}/file`} target="_blank" rel="noreferrer">
                    <Button type="button" size="sm" variant="outline">
                      <ExternalLink className="h-3 w-3" /> Preview
                    </Button>
                  </a>
                  <a href={`/api/proposals/${driveModal._id}/file?download=1`}>
                    <Button type="button" size="sm" variant="outline">
                      <Download className="h-3 w-3" />
                    </Button>
                  </a>
                  <Button
                    type="button"
                    size="sm"
                    variant="destructive"
                    onClick={handleRemoveLocalFile}
                    disabled={localUploading}
                  >
                    <Trash2 className="h-3 w-3" />
                  </Button>
                </div>
              </div>
            )}

            <ErrorBanner message={localError} />

            <label
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                const dropped = e.dataTransfer.files?.[0] || null;
                if (dropped) {
                  setLocalFile(dropped);
                  setLocalError("");
                }
              }}
              className="flex flex-col items-center justify-center rounded-2xl border-2 border-dashed border-slate-200 bg-slate-50/70 px-6 py-8 text-center cursor-pointer hover:border-blue-400 hover:bg-blue-50/30 transition-colors"
            >
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-white border border-slate-200 text-blue-600 shadow-xs mb-2">
                <Upload className="h-5 w-5" />
              </div>
              <div className="font-semibold text-slate-900">
                {localFile
                  ? localFile.name
                  : driveModal.localFileName
                  ? "Drop or click to replace file"
                  : "Drop or click to select a quotation file"}
              </div>
              <div className="text-[11px] text-slate-400 mt-1">
                {localFile
                  ? `${(localFile.size / 1024).toFixed(1)} KB ready to upload`
                  : "PDF, DOC, DOCX, XLS, XLSX, PNG, JPG • Max 10 MB"}
              </div>
              <input
                type="file"
                accept=".pdf,.doc,.docx,.xls,.xlsx,.png,.jpg,.jpeg"
                className="hidden"
                onChange={(e) => {
                  const picked = e.target.files?.[0] || null;
                  setLocalFile(picked);
                  setLocalError("");
                }}
              />
            </label>

            <div className="flex justify-end gap-2 pt-1">
              <Button type="button" variant="outline" onClick={() => setDriveModal(null)}>
                Close
              </Button>
              <Button
                type="button"
                onClick={handleUploadLocalFile}
                disabled={!localFile || localUploading}
              >
                <Upload className="h-3.5 w-3.5" />
                {localUploading ? "Uploading..." : "Upload File"}
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
