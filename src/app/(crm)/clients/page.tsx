"use client";

import React, { useEffect, useState } from "react";
import {
  Briefcase,
  CheckSquare,
  Square,
  Search,
  HardDrive,
  ExternalLink,
  IndianRupee,
} from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Input, Label, Select } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { EmptyState, ErrorBanner, LoadingState, SuccessBanner } from "@/components/ui/states";
import { ONBOARDING_STATUSES, PAYMENT_STATUSES } from "@/lib/constants";
import { formatCurrency, formatDate, toDateInputValue } from "@/lib/utils";
import { extractDriveIds } from "@/lib/drive-helper";

interface OnboardingItem {
  label: string;
  completed: boolean;
  completedAt?: string | null;
}

interface PaymentEntry {
  id: string;
  amount: number;
  date: string;
  note: string;
  recordedBy?: string;
}

interface ClientRow {
  _id: string;
  proposalNumber?: string;
  clientName: string;
  contactPerson: string;
  phone: string;
  email?: string;
  servicePurchased: string;
  projectValue: number;
  amountPaid: number;
  remainingBalance?: number;
  paymentHistory?: PaymentEntry[];
  assignedEmployee?: { name: string } | null;
  conversionDate: string;
  paymentStatus: string;
  onboardingStatus: string;
  onboardingChecklist: OnboardingItem[];
  driveUrl?: string;
  driveFolderId?: string;
  driveFileId?: string;
  driveFileName?: string;
  driveSharing?: "private" | "view" | "comment" | "edit";
  driveSyncStatus?: string;
}

export default function ClientsPage() {
  const [clients, setClients] = useState<ClientRow[]>([]);
  const [totalRevenue, setTotalRevenue] = useState(0);
  const [totalCollected, setTotalCollected] = useState(0);
  const [totalBalanceDue, setTotalBalanceDue] = useState(0);
  const [search, setSearch] = useState("");
  const [paymentFilter, setPaymentFilter] = useState("all");
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<ClientRow | null>(null);
  const [paymentClient, setPaymentClient] = useState<ClientRow | null>(null);
  const [payForm, setPayForm] = useState({
    amount: "",
    date: toDateInputValue(new Date()),
    note: "",
  });
  const [paySaving, setPaySaving] = useState(false);
  const [driveClient, setDriveClient] = useState<ClientRow | null>(null);
  const [driveForm, setDriveForm] = useState({
    driveUrl: "",
    driveFileName: "",
    driveFolderId: "",
    driveFileId: "",
    driveSharing: "view",
  });
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  async function loadClients() {
    setLoading(true);
    setError("");
    try {
      const params = new URLSearchParams();
      if (search) params.set("search", search);
      if (paymentFilter !== "all") params.set("paymentStatus", paymentFilter);
      const res = await fetch(`/api/clients?${params.toString()}`);
      const data = await res.json();
      if (!res.ok) setError(data.error || "Failed to load clients");
      else {
        setClients(data.clients || []);
        setTotalRevenue(data.totalRevenue || 0);
        setTotalCollected(data.totalCollected || 0);
        setTotalBalanceDue(data.totalBalanceDue || 0);
      }
    } catch {
      setError("Network error");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadClients();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [paymentFilter]);

  async function updateClient(id: string, payload: Record<string, unknown>) {
    try {
      const res = await fetch(`/api/clients/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (res.ok && data.client) {
        setClients((prev) =>
          prev.map((c) => (c._id === id ? { ...c, ...data.client } : c))
        );
        if (selected?._id === id) setSelected((prev) => (prev ? { ...prev, ...data.client } : null));
        setSuccess("Client updated.");
      } else {
        setError(data.error || "Failed to update client");
      }
    } catch {
      setError("Network error while updating client.");
    }
  }

  async function handleRecordPayment(e: React.FormEvent) {
    e.preventDefault();
    if (!paymentClient) return;
    setPaySaving(true);
    setError("");
    setSuccess("");
    try {
      const res = await fetch(`/api/clients/${paymentClient._id}/payments`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          amount: Number(payForm.amount),
          date: payForm.date,
          note: payForm.note,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Failed to record payment.");
      } else {
        setSuccess(data.notificationMessage || "Payment recorded and team notified!");
        setPayForm({ amount: "", date: toDateInputValue(new Date()), note: "" });
        if (data.client) {
          setPaymentClient(data.client);
        }
        loadClients();
      }
    } catch {
      setError("Network error while recording payment.");
    } finally {
      setPaySaving(false);
    }
  }

  async function toggleChecklist(client: ClientRow, index: number) {
    const updatedChecklist = client.onboardingChecklist.map((item, i) =>
      i === index
        ? {
            ...item,
            completed: !item.completed,
            completedAt: !item.completed ? new Date().toISOString() : null,
          }
        : item
    );
    const allDone = updatedChecklist.every((i) => i.completed);
    const anyDone = updatedChecklist.some((i) => i.completed);
    const onboardingStatus = allDone
      ? "Completed"
      : anyDone
      ? "In Progress"
      : "Not Started";
    await updateClient(client._id, {
      onboardingChecklist: updatedChecklist,
      onboardingStatus,
    });
  }

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-2xl font-bold tracking-tight text-slate-900">
          Client Management & Onboarding
        </h2>
        <p className="text-xs text-slate-500">
          Auto-synced from Accepted Proposals & Client Onboarding deals. Track advances, balances, and team notifications.
        </p>
      </div>

      {/* KPI Summary */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <Card>
          <CardContent className="p-4">
            <div className="text-[11px] text-slate-500">Onboarding Clients</div>
            <div className="mt-1 text-2xl font-bold text-slate-900">{clients.length}</div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <div className="text-[11px] text-slate-500">Total Contract Revenue</div>
            <div className="mt-1 text-2xl font-bold text-slate-900">
              {formatCurrency(totalRevenue)}
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <div className="text-[11px] text-slate-500">Amount Collected</div>
            <div className="mt-1 text-2xl font-bold text-emerald-700">
              {formatCurrency(totalCollected)}
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <div className="text-[11px] text-slate-500">Balance Due</div>
            <div className="mt-1 text-2xl font-bold text-amber-700">
              {formatCurrency(totalBalanceDue)}
            </div>
          </CardContent>
        </Card>
      </div>

      <ErrorBanner message={error} />
      <SuccessBanner message={success} />

      <Card>
        <CardContent className="p-3.5 flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
            <Input
              placeholder="Search client name, contact, service..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && loadClients()}
              className="pl-10 rounded-full bg-slate-50/70"
            />
          </div>
          <Select
            value={paymentFilter}
            onChange={(e) => setPaymentFilter(e.target.value)}
            className="sm:w-48 rounded-full"
          >
            <option value="all">All Payments</option>
            <option value="balance_due">Balance Due (Pending)</option>
            <option value="Unpaid">Unpaid</option>
            <option value="Partial">Partial</option>
            <option value="Paid">Paid</option>
          </Select>
          <Button variant="outline" className="rounded-full" onClick={loadClients}>
            Filter
          </Button>
        </CardContent>
      </Card>

      {loading ? (
        <LoadingState label="Loading onboarding clients..." />
      ) : clients.length === 0 ? (
        <EmptyState
          icon={<Briefcase className="h-5 w-5" />}
          title="No clients in onboarding yet"
          description="Mark a Proposal as Accepted or drag a deal into Client Onboarding in Sales Pipeline to automatically create a client record here."
        />
      ) : (
        <Card>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50/70 text-left text-slate-500">
                  <th className="px-4 py-3 font-semibold">Client / Proposal</th>
                  <th className="px-3 py-3 font-semibold">Service</th>
                  <th className="px-3 py-3 font-semibold text-right">Total</th>
                  <th className="px-3 py-3 font-semibold text-right">Paid</th>
                  <th className="px-3 py-3 font-semibold text-right">Balance</th>
                  <th className="px-3 py-3 font-semibold">Payment</th>
                  <th className="px-3 py-3 font-semibold">Onboarding</th>
                  <th className="px-3 py-3 font-semibold">Drive</th>
                  <th className="px-4 py-3 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {clients.map((client) => {
                  const total = client.projectValue || 0;
                  const paid = client.amountPaid || 0;
                  const remaining =
                    client.remainingBalance !== undefined
                      ? client.remainingBalance
                      : Math.max(0, total - paid);
                  const done = (client.onboardingChecklist || []).filter((i) => i.completed).length;
                  const totalChecks = (client.onboardingChecklist || []).length;

                  return (
                    <tr key={client._id} className="hover:bg-blue-50/25">
                      <td className="px-4 py-3">
                        <div className="font-semibold text-slate-900 flex items-center gap-1.5">
                          <span>{client.clientName}</span>
                          {remaining > 0 && (
                            <Badge variant="amber">Balance Due</Badge>
                          )}
                        </div>
                        <div className="text-[11px] text-slate-400">
                          {client.contactPerson}
                          {client.proposalNumber ? ` • ${client.proposalNumber}` : ""}
                        </div>
                      </td>
                      <td className="px-3 py-3 text-slate-700">
                        <div>{client.servicePurchased}</div>
                        <div className="text-[11px] text-slate-400">
                          {client.assignedEmployee?.name || "Unassigned"} • {formatDate(client.conversionDate)}
                        </div>
                      </td>
                      <td className="px-3 py-3 text-right font-semibold text-slate-900 whitespace-nowrap">
                        {formatCurrency(total)}
                      </td>
                      <td className="px-3 py-3 text-right font-semibold text-emerald-700 whitespace-nowrap">
                        {formatCurrency(paid)}
                      </td>
                      <td className="px-3 py-3 text-right font-bold whitespace-nowrap">
                        <span className={remaining > 0 ? "text-amber-700" : "text-emerald-600"}>
                          {formatCurrency(remaining)}
                        </span>
                      </td>
                      <td className="px-3 py-3">
                        <Badge
                          variant={
                            client.paymentStatus === "Paid"
                              ? "green"
                              : client.paymentStatus === "Partial"
                              ? "amber"
                              : "red"
                          }
                        >
                          {client.paymentStatus || (remaining > 0 ? "Unpaid" : "Paid")}
                        </Badge>
                      </td>
                      <td className="px-3 py-3">
                        <Select
                          value={client.onboardingStatus}
                          onChange={(e) =>
                            updateClient(client._id, { onboardingStatus: e.target.value })
                          }
                          className="h-7 text-[11px] w-32"
                        >
                          {ONBOARDING_STATUSES.map((s) => (
                            <option key={s} value={s}>{s}</option>
                          ))}
                        </Select>
                      </td>
                      <td className="px-3 py-3">
                        {client.driveUrl ? (
                          <a
                            href={client.driveUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 rounded-full bg-emerald-50 border border-emerald-200 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 hover:bg-emerald-100"
                          >
                            <HardDrive className="h-3 w-3" /> Open <ExternalLink className="h-2.5 w-2.5" />
                          </a>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              setDriveClient(client);
                              setDriveForm({
                                driveUrl: "",
                                driveFileName: "",
                                driveFolderId: "",
                                driveFileId: "",
                                driveSharing: "view",
                              });
                            }}
                            className="inline-flex items-center gap-1 rounded-full border border-dashed border-slate-300 px-2 py-0.5 text-[10px] text-slate-600 hover:border-blue-400 hover:text-blue-700 cursor-pointer"
                          >
                            <HardDrive className="h-3 w-3" /> Link
                          </button>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setPaymentClient(client);
                              setPayForm({
                                amount: "",
                                date: toDateInputValue(new Date()),
                                note: "",
                              });
                            }}
                            className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 border border-emerald-200 px-2 py-1 text-[11px] font-semibold text-emerald-700 hover:bg-emerald-100 cursor-pointer"
                          >
                            <IndianRupee className="h-3 w-3" /> Pay
                          </button>
                          <button
                            type="button"
                            onClick={() => setSelected(client)}
                            className="inline-flex items-center gap-1 rounded-lg bg-blue-50 px-2 py-1 text-[11px] font-medium text-blue-700 hover:bg-blue-100 cursor-pointer"
                          >
                            {done}/{totalChecks}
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

      {/* Payment Tracking Modal */}
      <Modal
        open={Boolean(paymentClient)}
        onClose={() => setPaymentClient(null)}
        title={paymentClient ? `Payments — ${paymentClient.clientName}` : ""}
        description="Record an advance or installment payment. Remaining balance updates automatically and notifies the team."
      >
        {paymentClient && (() => {
          const total = paymentClient.projectValue || 0;
          const paid = paymentClient.amountPaid || 0;
          const remaining = Math.max(0, total - paid);
          const history = Array.isArray(paymentClient.paymentHistory)
            ? paymentClient.paymentHistory
            : [];
          return (
            <div className="space-y-4 text-xs">
              <div className="grid grid-cols-3 gap-2.5">
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                  <div className="text-[10px] text-slate-500">Total Amount</div>
                  <div className="text-sm font-bold text-slate-900">{formatCurrency(total)}</div>
                </div>
                <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3">
                  <div className="text-[10px] text-emerald-700">Paid So Far</div>
                  <div className="text-sm font-bold text-emerald-800">{formatCurrency(paid)}</div>
                </div>
                <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3">
                  <div className="text-[10px] text-amber-700">Remaining Balance</div>
                  <div className="text-sm font-bold text-amber-800">{formatCurrency(remaining)}</div>
                </div>
              </div>

              {remaining > 0 ? (
                <form onSubmit={handleRecordPayment} className="space-y-3 border-t border-slate-100 pt-3">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <Label>Payment Amount (₹) *</Label>
                      <Input
                        type="number"
                        min="1"
                        max={total > 0 ? remaining : undefined}
                        required
                        value={payForm.amount}
                        onChange={(e) => setPayForm({ ...payForm, amount: e.target.value })}
                        placeholder={`Max ₹${remaining.toLocaleString("en-IN")}`}
                      />
                    </div>
                    <div className="space-y-1">
                      <Label>Payment Date *</Label>
                      <Input
                        type="date"
                        required
                        value={payForm.date}
                        onChange={(e) => setPayForm({ ...payForm, date: e.target.value })}
                      />
                    </div>
                  </div>
                  <div className="space-y-1">
                    <Label>Note (e.g. Advance via UPI / Bank Transfer)</Label>
                    <Input
                      value={payForm.note}
                      onChange={(e) => setPayForm({ ...payForm, note: e.target.value })}
                      placeholder="Advance payment received"
                    />
                  </div>
                  <div className="flex justify-end gap-2">
                    <Button type="button" variant="outline" onClick={() => setPaymentClient(null)}>
                      Close
                    </Button>
                    <Button type="submit" disabled={paySaving}>
                      {paySaving ? "Saving..." : "Record Payment & Notify Team"}
                    </Button>
                  </div>
                </form>
              ) : (
                <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-emerald-800 font-semibold text-center">
                  Full payment of {formatCurrency(total)} received!
                </div>
              )}

              <div className="border-t border-slate-100 pt-3 space-y-2">
                <div className="font-semibold text-slate-800">
                  Payment History ({history.length})
                </div>
                {history.length === 0 ? (
                  <p className="text-[11px] text-slate-400">No payments recorded yet.</p>
                ) : (
                  history.map((p) => (
                    <div
                      key={p.id}
                      className="flex items-center justify-between rounded-lg border border-slate-200 px-3 py-2"
                    >
                      <div>
                        <div className="font-semibold text-slate-900">{p.note}</div>
                        <div className="text-[10px] text-slate-400">
                          {formatDate(p.date)} • {p.recordedBy || "Admin"}
                        </div>
                      </div>
                      <span className="font-bold text-emerald-700">
                        +{formatCurrency(p.amount)}
                      </span>
                    </div>
                  ))
                )}
              </div>
            </div>
          );
        })()}
      </Modal>

      {/* Onboarding Checklist Modal */}
      <Modal
        open={Boolean(selected)}
        onClose={() => setSelected(null)}
        title={selected ? `Onboarding Checklist — ${selected.clientName}` : ""}
        description="Track each onboarding milestone. Status updates automatically in Excel."
      >
        {selected && (
          <div className="space-y-3">
            <div className="flex items-center justify-between text-xs text-slate-600 pb-2 border-b border-slate-200">
              <span>Service: <strong>{selected.servicePurchased}</strong></span>
              <Badge variant={selected.onboardingStatus === "Completed" ? "green" : "blue"}>
                {selected.onboardingStatus}
              </Badge>
            </div>
            <div className="space-y-2">
              {selected.onboardingChecklist.map((item, idx) => (
                <button
                  key={item.label}
                  type="button"
                  onClick={() => toggleChecklist(selected, idx)}
                  className="w-full flex items-center gap-2.5 rounded-lg border border-slate-200 p-3 text-left text-xs hover:bg-slate-50 cursor-pointer"
                >
                  {item.completed ? (
                    <CheckSquare className="h-4 w-4 text-emerald-600 shrink-0" />
                  ) : (
                    <Square className="h-4 w-4 text-slate-400 shrink-0" />
                  )}
                  <span className={item.completed ? "line-through text-slate-400" : "text-slate-800 font-medium"}>
                    {item.label}
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}
      </Modal>

      {/* Drive Folder Modal */}
      <Modal
        open={Boolean(driveClient)}
        onClose={() => setDriveClient(null)}
        title={driveClient ? `Google Drive — ${driveClient.clientName}` : ""}
        description="Link this client's Google Drive folder or quotation document."
      >
        {driveClient && (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const ids = extractDriveIds(driveForm.driveUrl);
              await updateClient(driveClient._id, {
                driveUrl: driveForm.driveUrl,
                driveFileName: driveForm.driveFileName,
                driveFolderId: driveForm.driveFolderId || ids.folderId,
                driveFileId: driveForm.driveFileId || ids.fileId,
                driveSharing: driveForm.driveSharing,
                driveSyncStatus: driveForm.driveUrl ? "synced" : "not_linked",
              });
              setDriveClient(null);
            }}
            className="space-y-3 text-xs"
          >
            <div className="space-y-1">
              <Label>Google Drive Folder / File Link</Label>
              <Input
                value={driveForm.driveUrl}
                onChange={(e) => {
                  const url = e.target.value;
                  const ids = extractDriveIds(url);
                  setDriveForm({
                    ...driveForm,
                    driveUrl: url,
                    driveFolderId: ids.folderId || driveForm.driveFolderId,
                    driveFileId: ids.fileId || driveForm.driveFileId,
                  });
                }}
                placeholder="https://drive.google.com/drive/folders/..."
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label>Folder ID</Label>
                <Input
                  value={driveForm.driveFolderId}
                  onChange={(e) => setDriveForm({ ...driveForm, driveFolderId: e.target.value })}
                  className="font-mono text-[11px]"
                />
              </div>
              <div className="space-y-1">
                <Label>Sharing Permission</Label>
                <Select
                  value={driveForm.driveSharing}
                  onChange={(e) => setDriveForm({ ...driveForm, driveSharing: e.target.value })}
                >
                  <option value="view">Viewer</option>
                  <option value="comment">Commenter</option>
                  <option value="edit">Editor</option>
                  <option value="private">Private</option>
                </Select>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => setDriveClient(null)}>Cancel</Button>
              <Button type="submit">Save Drive Link</Button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
