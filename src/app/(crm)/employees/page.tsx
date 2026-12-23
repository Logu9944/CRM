"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  Plus,
  Search,
  Users,
  Edit2,
  Eye,
  Power,
  Trash2,
  Phone,
  Mail,
  Upload,
} from "lucide-react";
import { BulkImportModal } from "@/components/BulkImportModal";
import { BarChart, Bar, ResponsiveContainer, Cell, Tooltip } from "recharts";
import { Button } from "@/components/ui/button";
import { Input, Label, Select, Textarea } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Modal } from "@/components/ui/modal";
import { InitialAvatar, SemiGauge } from "@/components/ui/visuals";
import { EmptyState, ErrorBanner, LoadingState, SuccessBanner } from "@/components/ui/states";
import { formatCurrency, formatDate, toDateInputValue } from "@/lib/utils";

interface EmployeeRow {
  _id: string;
  name: string;
  employeeId: string;
  phone: string;
  email: string;
  designation: string;
  joiningDate: string;
  status: "Active" | "Inactive";
  monthlyTarget?: number;
  notes?: string;
  performance: {
    assignedLeads: number;
    callsCompleted: number;
    meetingsCompleted: number;
    proposalsSent: number;
    convertedClients: number;
    revenueGenerated: number;
  };
}

const emptyForm = {
  name: "",
  employeeId: "",
  phone: "",
  email: "",
  designation: "",
  joiningDate: toDateInputValue(new Date()),
  status: "Active" as "Active" | "Inactive",
  monthlyTarget: "",
  notes: "",
};

export default function EmployeesPage() {
  const [employees, setEmployees] = useState<EmployeeRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [modalOpen, setModalOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [editing, setEditing] = useState<EmployeeRow | null>(null);
  const [form, setForm] = useState(emptyForm);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  async function loadEmployees() {
    setLoading(true);
    setError("");
    try {
      const params = new URLSearchParams();
      if (search) params.set("search", search);
      if (statusFilter !== "all") params.set("status", statusFilter);
      const res = await fetch(`/api/employees?${params.toString()}`);
      const data = await res.json();
      if (!res.ok) setError(data.error || "Failed to load employees");
      else setEmployees(data.employees || []);
    } catch {
      setError("Network error while loading employees.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadEmployees();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [statusFilter]);

  function openCreate() {
    setEditing(null);
    setForm(emptyForm);
    setError("");
    setModalOpen(true);
  }

  function openEdit(emp: EmployeeRow) {
    setEditing(emp);
    setForm({
      name: emp.name,
      employeeId: emp.employeeId,
      phone: emp.phone,
      email: emp.email,
      designation: emp.designation,
      joiningDate: toDateInputValue(emp.joiningDate),
      status: emp.status,
      monthlyTarget: emp.monthlyTarget ? String(emp.monthlyTarget) : "",
      notes: emp.notes || "",
    });
    setError("");
    setModalOpen(true);
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError("");
    setSuccess("");
    try {
      const payload = {
        ...form,
        monthlyTarget: form.monthlyTarget ? Number(form.monthlyTarget) : 0,
      };
      const url = editing ? `/api/employees/${editing._id}` : "/api/employees";
      const method = editing ? "PATCH" : "POST";
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Failed to save employee");
      } else {
        setSuccess(editing ? "Employee updated." : "Employee added successfully.");
        setModalOpen(false);
        loadEmployees();
      }
    } catch {
      setError("Network error while saving employee.");
    } finally {
      setSaving(false);
    }
  }

  async function toggleStatus(emp: EmployeeRow) {
    try {
      const nextStatus = emp.status === "Active" ? "Inactive" : "Active";
      const res = await fetch(`/api/employees/${emp._id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: nextStatus }),
      });
      if (res.ok) {
        setSuccess(`${emp.name} marked ${nextStatus}.`);
        loadEmployees();
      }
    } catch {
      setError("Network error while updating status.");
    }
  }

  async function handleArchive(emp: EmployeeRow) {
    if (!confirm(`Archive employee "${emp.name}"? Their history will be preserved.`)) return;
    try {
      const res = await fetch(`/api/employees/${emp._id}`, { method: "DELETE" });
      if (res.ok) {
        setSuccess(`${emp.name} archived.`);
        loadEmployees();
      }
    } catch {
      setError("Network error while archiving employee.");
    }
  }

  const activeCount = employees.filter((e) => e.status === "Active").length;
  const activePct = employees.length > 0 ? Math.round((activeCount / employees.length) * 100) : 0;
  const totalRevenue = employees.reduce((sum, e) => sum + e.performance.revenueGenerated, 0);
  const totalCalls = employees.reduce((sum, e) => sum + e.performance.callsCompleted, 0);
  const barData = employees.slice(0, 6).map((e) => ({
    name: e.name.split(" ")[0],
    calls: e.performance.callsCompleted || 1,
    isTop: false,
  }));
  const maxCalls = Math.max(0, ...barData.map((b) => b.calls));
  barData.forEach((b) => (b.isTop = b.calls === maxCalls));

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-slate-900">Employee Management</h2>
          <p className="text-xs text-slate-500">
            Monitor team capacity, active status, and individual sales output from one admin login.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" onClick={() => setImportOpen(true)}>
            <Upload className="h-4 w-4" />
            Bulk Import
          </Button>
          <Button onClick={openCreate}>
            <Plus className="h-4 w-4" />
            Add Employee
          </Button>
        </div>
      </div>

      {/* 3 Visual Insight Cards inspired by Image 3 */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <Card>
          <CardHeader className="pb-1">
            <CardTitle className="flex items-center gap-2 text-slate-600 font-medium text-xs">
              <Users className="h-4 w-4 text-blue-600" /> Total Employees
            </CardTitle>
          </CardHeader>
          <CardContent className="pt-0">
            <div className="flex items-baseline gap-2">
              <span className="text-3xl font-bold tracking-tight text-slate-900">
                {employees.length}
              </span>
              <span className="text-xs font-medium text-emerald-600">{activeCount} active</span>
            </div>
            <div className="h-24 mt-3">
              {barData.length === 0 ? (
                <div className="h-full flex items-center justify-center text-xs text-slate-400">
                  Add team members to view activity bars
                </div>
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={barData}>
                    <Tooltip cursor={{ fill: "#f1f5f9" }} />
                    <Bar dataKey="calls" name="Calls" radius={[6, 6, 0, 0]}>
                      {barData.map((entry, idx) => (
                        <Cell key={idx} fill={entry.isTop ? "#1d4ed8" : "#dbeafe"} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              )}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-1">
            <CardTitle className="text-slate-600 font-medium text-xs">Active Team Rate</CardTitle>
          </CardHeader>
          <CardContent className="pt-1 flex justify-center">
            <SemiGauge
              value={activePct}
              label="Active Employees"
              sublabel={`${activeCount} of ${employees.length} currently active`}
            />
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-1">
            <CardTitle className="text-slate-600 font-medium text-xs">Team Revenue & Output</CardTitle>
          </CardHeader>
          <CardContent className="pt-0 space-y-4">
            <div>
              <div className="text-3xl font-bold tracking-tight text-slate-900">
                {formatCurrency(totalRevenue)}
              </div>
              <div className="text-xs text-slate-500 mt-0.5">
                Combined revenue across all active sales executives
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3 pt-2 border-t border-slate-100">
              <div className="rounded-xl bg-blue-50/70 p-3">
                <div className="text-[11px] text-blue-700 font-medium">Total Calls</div>
                <div className="text-lg font-bold text-blue-900">{totalCalls}</div>
              </div>
              <div className="rounded-xl bg-emerald-50/70 p-3">
                <div className="text-[11px] text-emerald-700 font-medium">Converted</div>
                <div className="text-lg font-bold text-emerald-900">
                  {employees.reduce((s, e) => s + e.performance.convertedClients, 0)}
                </div>
              </div>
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
              placeholder="Search by name, ID, email, phone, or designation..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && loadEmployees()}
              className="pl-10 rounded-full bg-slate-50/70"
            />
          </div>
          <Select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="sm:w-40 rounded-full"
          >
            <option value="all">All Status</option>
            <option value="Active">Active</option>
            <option value="Inactive">Inactive</option>
          </Select>
          <Button variant="outline" onClick={loadEmployees} className="rounded-full">
            Search
          </Button>
        </CardContent>
      </Card>

      {loading ? (
        <LoadingState label="Loading employees..." />
      ) : employees.length === 0 ? (
        <EmptyState
          icon={<Users className="h-5 w-5" />}
          title="No employees found"
          description="Add your sales executives and managers to start assigning leads and monitoring performance."
          action={
            <Button onClick={openCreate}>
              <Plus className="h-4 w-4" />
              Add First Employee
            </Button>
          }
        />
      ) : (
        <Card>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50/60 text-left text-slate-500">
                  <th className="px-5 py-3.5 font-semibold">Employee</th>
                  <th className="px-3 py-3.5 font-semibold">Contact</th>
                  <th className="px-3 py-3.5 font-semibold">Joined</th>
                  <th className="px-3 py-3.5 font-semibold">Status</th>
                  <th className="px-3 py-3.5 font-semibold text-right">Leads</th>
                  <th className="px-3 py-3.5 font-semibold text-right">Calls</th>
                  <th className="px-3 py-3.5 font-semibold text-right">Meetings</th>
                  <th className="px-3 py-3.5 font-semibold text-right">Won</th>
                  <th className="px-3 py-3.5 font-semibold text-right">Revenue</th>
                  <th className="px-5 py-3.5 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {employees.map((emp) => (
                  <tr key={emp._id} className="hover:bg-blue-50/30 transition-colors">
                    <td className="px-5 py-3.5">
                      <Link
                        href={`/employees/${emp._id}`}
                        className="flex items-center gap-3 group"
                      >
                        <InitialAvatar name={emp.name} size="md" />
                        <div>
                          <div className="font-semibold text-slate-900 group-hover:text-blue-600">
                            {emp.name}
                          </div>
                          <div className="text-[11px] text-slate-400">
                            {emp.employeeId} • {emp.designation}
                          </div>
                        </div>
                      </Link>
                    </td>
                    <td className="px-3 py-3.5 text-slate-600">
                      <div className="flex items-center gap-1">
                        <Phone className="h-3 w-3 text-slate-400" />
                        {emp.phone}
                      </div>
                      <div className="flex items-center gap-1 text-[11px] text-slate-400">
                        <Mail className="h-3 w-3" />
                        {emp.email}
                      </div>
                    </td>
                    <td className="px-3 py-3.5 text-slate-600 whitespace-nowrap">
                      {formatDate(emp.joiningDate)}
                    </td>
                    <td className="px-3 py-3.5">
                      <Badge variant={emp.status === "Active" ? "green" : "amber"}>
                        {emp.status}
                      </Badge>
                    </td>
                    <td className="px-3 py-3.5 text-right font-medium">{emp.performance.assignedLeads}</td>
                    <td className="px-3 py-3.5 text-right">{emp.performance.callsCompleted}</td>
                    <td className="px-3 py-3.5 text-right">{emp.performance.meetingsCompleted}</td>
                    <td className="px-3 py-3.5 text-right font-semibold text-emerald-700">
                      {emp.performance.convertedClients}
                    </td>
                    <td className="px-3 py-3.5 text-right font-bold text-slate-900 whitespace-nowrap">
                      {formatCurrency(emp.performance.revenueGenerated)}
                    </td>
                    <td className="px-5 py-3.5">
                      <div className="flex items-center justify-end gap-1">
                        <Link
                          href={`/employees/${emp._id}`}
                          className="rounded-lg border border-slate-200 p-1.5 text-slate-500 hover:bg-blue-50 hover:text-blue-600 hover:border-blue-200"
                          title="View profile"
                        >
                          <Eye className="h-3.5 w-3.5" />
                        </Link>
                        <button
                          type="button"
                          onClick={() => openEdit(emp)}
                          className="rounded-lg border border-slate-200 p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
                          title="Edit"
                        >
                          <Edit2 className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => toggleStatus(emp)}
                          className="rounded-lg border border-slate-200 p-1.5 text-slate-500 hover:bg-amber-50 hover:text-amber-700 cursor-pointer"
                          title={emp.status === "Active" ? "Deactivate" : "Activate"}
                        >
                          <Power className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleArchive(emp)}
                          className="rounded-lg border border-slate-200 p-1.5 text-slate-500 hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
                          title="Archive"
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
        title={editing ? "Edit Employee" : "Add Sales Employee"}
        description="Employees are tracked by the single admin account and do not require logins."
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div className="space-y-1.5">
              <Label>Full Name *</Label>
              <Input
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="e.g. Rajesh Kumar"
              />
            </div>
            <div className="space-y-1.5">
              <Label>Employee ID *</Label>
              <Input
                required
                value={form.employeeId}
                onChange={(e) => setForm({ ...form, employeeId: e.target.value })}
                placeholder="e.g. LEV-001"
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
              <Label>Email *</Label>
              <Input
                required
                type="email"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                placeholder="rajesh@levroun.com"
              />
            </div>
            <div className="space-y-1.5">
              <Label>Designation *</Label>
              <Input
                required
                value={form.designation}
                onChange={(e) => setForm({ ...form, designation: e.target.value })}
                placeholder="Sales Executive"
              />
            </div>
            <div className="space-y-1.5">
              <Label>Joining Date *</Label>
              <Input
                required
                type="date"
                value={form.joiningDate}
                onChange={(e) => setForm({ ...form, joiningDate: e.target.value })}
              />
            </div>
            <div className="space-y-1.5">
              <Label>Status</Label>
              <Select
                value={form.status}
                onChange={(e) =>
                  setForm({ ...form, status: e.target.value as "Active" | "Inactive" })
                }
              >
                <option value="Active">Active</option>
                <option value="Inactive">Inactive</option>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Monthly Revenue Target (₹)</Label>
              <Input
                type="number"
                min="0"
                value={form.monthlyTarget}
                onChange={(e) => setForm({ ...form, monthlyTarget: e.target.value })}
                placeholder="500000"
              />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label>Notes</Label>
            <Textarea
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
              placeholder="Optional notes about territory, specialty, etc."
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? "Saving..." : editing ? "Update Employee" : "Add Employee"}
            </Button>
          </div>
        </form>
      </Modal>

      <BulkImportModal
        open={importOpen}
        onClose={() => setImportOpen(false)}
        type="employees"
        onImported={loadEmployees}
      />
    </div>
  );
}
