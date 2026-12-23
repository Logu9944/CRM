"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  Plus,
  Trash2,
  Search,
  Upload,
  Download,
  CheckCircle2,
  Loader2,
  Table2,
  AlertCircle,
  ArrowUpRight,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";

const CALL_STATUSES = [
  "Not Called",
  "Connected",
  "No Answer",
  "Busy",
  "Callback",
  "Interested",
  "Not Interested",
  "Wrong Number",
] as const;

type EditableField =
  | "date"
  | "name"
  | "company"
  | "phone"
  | "status"
  | "notes"
  | "followUpDate";

const FIELDS: EditableField[] = [
  "date",
  "name",
  "company",
  "phone",
  "status",
  "notes",
  "followUpDate",
];

interface CallSheetRow {
  id: string;
  date: string;
  name: string;
  company: string;
  phone: string;
  status: string;
  notes: string;
  followUpDate: string;
  sentToLeadId?: string;
}

const STATUS_BADGE: Record<string, string> = {
  "Not Called": "bg-slate-50 text-slate-600",
  Connected: "bg-blue-50 text-blue-700 font-medium",
  "No Answer": "bg-amber-50 text-amber-700",
  Busy: "bg-orange-50 text-orange-700",
  Callback: "bg-violet-50 text-violet-700 font-medium",
  Interested: "bg-emerald-50 text-emerald-700 font-semibold",
  "Not Interested": "bg-rose-50 text-rose-700",
  "Wrong Number": "bg-slate-100 text-slate-500 line-through",
};

function makeBlankRow(): CallSheetRow {
  return {
    id:
      typeof crypto !== "undefined" && crypto.randomUUID
        ? crypto.randomUUID()
        : `row-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    date: "",
    name: "",
    company: "",
    phone: "",
    status: "Not Called",
    notes: "",
    followUpDate: "",
  };
}

function isRowBlank(r: CallSheetRow): boolean {
  return (
    !r.date.trim() &&
    !r.name.trim() &&
    !r.company.trim() &&
    !r.phone.trim() &&
    !r.notes.trim() &&
    !r.followUpDate.trim() &&
    (!r.status || r.status === "Not Called")
  );
}

export default function CallSheetPage() {
  const [rows, setRows] = useState<CallSheetRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [saveState, setSaveState] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [errorMsg, setErrorMsg] = useState("");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [sendingId, setSendingId] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState("");
  const fileInputRef = useRef<HTMLInputElement>(null);
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const cellRefs = useRef<Map<string, HTMLInputElement | HTMLSelectElement>>(new Map());

  const persistRows = useCallback(async (nextRows: CallSheetRow[]) => {
    setSaveState("saving");
    setErrorMsg("");
    try {
      const res = await fetch("/api/call-sheet", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rows: nextRows }),
      });
      if (!res.ok) {
        const d = await res.json().catch(() => null);
        setSaveState("error");
        setErrorMsg(d?.error || "Failed to save changes.");
      } else {
        setSaveState("saved");
      }
    } catch {
      setSaveState("error");
      setErrorMsg("Network error while auto-saving.");
    }
  }, []);

  const scheduleSave = useCallback(
    (nextRows: CallSheetRow[]) => {
      setSaveState("saving");
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
      saveTimerRef.current = setTimeout(() => {
        persistRows(nextRows);
      }, 350);
    },
    [persistRows]
  );

  useEffect(() => {
    let active = true;
    fetch("/api/call-sheet")
      .then((r) => r.json())
      .then((d) => {
        if (!active) return;
        const loaded: CallSheetRow[] = Array.isArray(d?.rows) ? d.rows : [];
        if (loaded.length === 0 || !isRowBlank(loaded[loaded.length - 1])) {
          loaded.push(makeBlankRow());
        }
        setRows(loaded);
      })
      .catch(() => {
        if (active) setErrorMsg("Failed to load Call Sheet.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    };
  }, []);

  function updateCell(rowId: string, field: EditableField, value: string) {
    setRows((prev) => {
      const next = prev.map((r) => (r.id === rowId ? { ...r, [field]: value } : r));
      // Auto-append a blank row at the bottom when typing in the last row
      const last = next[next.length - 1];
      if (last && !isRowBlank(last)) {
        next.push(makeBlankRow());
      }
      scheduleSave(next);
      return next;
    });
  }

  async function sendRowToLeads(row: CallSheetRow) {
    if (row.sentToLeadId || sendingId === row.id) return;
    if (!row.name.trim() && !row.company.trim() && !row.phone.trim()) {
      setErrorMsg("Enter a Name, Company, or Phone before sending to Leads.");
      return;
    }
    setSendingId(row.id);
    setErrorMsg("");
    setToastMsg("");
    try {
      const res = await fetch("/api/leads", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          companyName: row.company.trim() || row.name.trim() || "Untitled Lead",
          contactPerson: row.name.trim() || row.company.trim() || "Contact",
          phone: row.phone.trim() || "N/A",
          requiredService: "From Call Sheet",
          source: "Call Sheet",
          stage: "Interested",
          notes: row.notes.trim(),
          nextFollowUpDate: row.followUpDate || null,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data?.lead?._id) {
        setErrorMsg(data?.error || "Failed to send row to Leads.");
      } else {
        const leadId = data.lead._id as string;
        setRows((prev) => {
          const next = prev.map((r) =>
            r.id === row.id ? { ...r, sentToLeadId: leadId } : r
          );
          scheduleSave(next);
          return next;
        });
        setToastMsg(`Sent "${row.company || row.name || row.phone}" to Leads!`);
        setTimeout(() => setToastMsg(""), 3500);
      }
    } catch {
      setErrorMsg("Network error while sending to Leads.");
    } finally {
      setSendingId(null);
    }
  }

  function addRows(count: number) {
    setRows((prev) => {
      const extra = Array.from({ length: count }, () => makeBlankRow());
      const next = [...prev, ...extra];
      scheduleSave(next);
      return next;
    });
  }

  function deleteSelected() {
    if (selectedIds.size === 0) return;
    if (!confirm(`Delete ${selectedIds.size} selected row(s)?`)) return;
    setRows((prev) => {
      const next = prev.filter((r) => !selectedIds.has(r.id));
      if (next.length === 0) next.push(makeBlankRow());
      scheduleSave(next);
      return next;
    });
    setSelectedIds(new Set());
  }

  function focusCell(visibleIdx: number, fieldIdx: number) {
    const targetRow = filteredRows[visibleIdx];
    const targetField = FIELDS[fieldIdx];
    if (!targetRow || !targetField) return;
    const key = `${targetRow.id}:${targetField}`;
    const el = cellRefs.current.get(key);
    if (el) {
      el.focus();
      if (el instanceof HTMLInputElement && el.type === "text") {
        el.select();
      }
    }
  }

  function handleKeyDown(
    e: React.KeyboardEvent<HTMLInputElement | HTMLSelectElement>,
    visibleIdx: number,
    fieldIdx: number
  ) {
    if (e.key === "Enter") {
      e.preventDefault();
      if (visibleIdx + 1 < filteredRows.length) {
        focusCell(visibleIdx + 1, fieldIdx);
      } else {
        addRows(1);
      }
    } else if (e.key === "ArrowDown" && e.currentTarget.tagName !== "SELECT") {
      e.preventDefault();
      focusCell(Math.min(filteredRows.length - 1, visibleIdx + 1), fieldIdx);
    } else if (e.key === "ArrowUp" && e.currentTarget.tagName !== "SELECT") {
      e.preventDefault();
      focusCell(Math.max(0, visibleIdx - 1), fieldIdx);
    } else if (
      e.key === "ArrowRight" &&
      e.currentTarget instanceof HTMLInputElement &&
      e.currentTarget.selectionStart === e.currentTarget.value.length
    ) {
      if (fieldIdx + 1 < FIELDS.length) {
        e.preventDefault();
        focusCell(visibleIdx, fieldIdx + 1);
      }
    } else if (
      e.key === "ArrowLeft" &&
      e.currentTarget instanceof HTMLInputElement &&
      e.currentTarget.selectionStart === 0
    ) {
      if (fieldIdx - 1 >= 0) {
        e.preventDefault();
        focusCell(visibleIdx, fieldIdx - 1);
      }
    }
  }

  // Multi-row copy/paste from Excel or Google Sheets (tab & newline separated)
  function handlePaste(
    e: React.ClipboardEvent<HTMLInputElement>,
    startRowId: string,
    startFieldIdx: number
  ) {
    const text = e.clipboardData.getData("text/plain");
    if (!text.includes("\t") && !text.includes("\n")) return;
    e.preventDefault();

    const matrix = text
      .replace(/\r\n/g, "\n")
      .replace(/\r/g, "\n")
      .split("\n")
      .filter((line, idx, arr) => !(idx === arr.length - 1 && line === ""))
      .map((line) => line.split("\t"));

    setRows((prev) => {
      const startIdx = prev.findIndex((r) => r.id === startRowId);
      if (startIdx === -1) return prev;
      const next = [...prev];

      while (next.length < startIdx + matrix.length + 1) {
        next.push(makeBlankRow());
      }

      const validStatuses = new Set<string>(CALL_STATUSES);
      for (let r = 0; r < matrix.length; r++) {
        const target = { ...next[startIdx + r] };
        const cols = matrix[r];
        for (let c = 0; c < cols.length; c++) {
          const field = FIELDS[startFieldIdx + c];
          if (!field) break;
          const val = (cols[c] ?? "").trim();
          if (field === "status") {
            target.status = validStatuses.has(val) ? val : target.status || "Not Called";
          } else {
            target[field] = val;
          }
        }
        next[startIdx + r] = target;
      }

      scheduleSave(next);
      return next;
    });
  }

  async function handleImportFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setSaveState("saving");
    setErrorMsg("");
    try {
      const fd = new FormData();
      fd.append("file", file);
      const res = await fetch("/api/call-sheet/import", {
        method: "POST",
        body: fd,
      });
      const data = await res.json();
      if (!res.ok) {
        setSaveState("error");
        setErrorMsg(data.error || "Import failed.");
      } else {
        const imported: CallSheetRow[] = Array.isArray(data.rows) ? data.rows : [];
        imported.push(makeBlankRow());
        setRows(imported);
        setSaveState("saved");
      }
    } catch {
      setSaveState("error");
      setErrorMsg("Network error while importing file.");
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  }

  const filteredRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows.filter((r) => {
      if (statusFilter !== "all" && r.status !== statusFilter) return false;
      if (!q) return true;
      return (
        r.date.toLowerCase().includes(q) ||
        r.name.toLowerCase().includes(q) ||
        r.company.toLowerCase().includes(q) ||
        r.phone.toLowerCase().includes(q) ||
        r.status.toLowerCase().includes(q) ||
        r.notes.toLowerCase().includes(q) ||
        r.followUpDate.toLowerCase().includes(q)
      );
    });
  }, [rows, search, statusFilter]);

  const todayIso = new Date().toISOString().slice(0, 10);
  const stats = useMemo(() => {
    const nonBlank = rows.filter((r) => !isRowBlank(r));
    return {
      total: nonBlank.length,
      calledToday: nonBlank.filter((r) => r.date === todayIso && r.status !== "Not Called").length,
      connected: nonBlank.filter((r) => r.status === "Connected").length,
      interested: nonBlank.filter((r) => r.status === "Interested").length,
    };
  }, [rows, todayIso]);

  const allVisibleSelected =
    filteredRows.length > 0 && filteredRows.every((r) => selectedIds.has(r.id));

  return (
    <div className="space-y-4">
      {/* Header & Summary Counters */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <Table2 className="h-5 w-5 text-blue-600" />
            <h2 className="text-xl font-bold tracking-tight text-slate-900">
              Call Sheet
            </h2>
            <span className="rounded-full bg-slate-100 border border-slate-200 px-2 py-0.5 text-[10px] font-medium text-slate-500">
              Standalone • Excel Grid
            </span>
          </div>
          <p className="text-[11px] text-slate-500 mt-0.5">
            Direct inline editing, keyboard navigation (Tab / Enter / Arrows), and multi-row copy/paste from Excel or Google Sheets.
          </p>
        </div>

        {/* Minimal Summary Counters */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {[
            { label: "Total Rows", value: stats.total, tone: "text-slate-900" },
            { label: "Called Today", value: stats.calledToday, tone: "text-blue-700" },
            { label: "Connected", value: stats.connected, tone: "text-indigo-700" },
            { label: "Interested", value: stats.interested, tone: "text-emerald-700" },
          ].map((s) => (
            <div
              key={s.label}
              className="rounded-xl border border-slate-200/80 bg-white px-3.5 py-2 shadow-[0_1px_2px_rgba(15,23,42,0.03)] min-w-[100px]"
            >
              <div className="text-[10px] font-medium text-slate-400">{s.label}</div>
              <div className={`text-lg font-bold leading-tight ${s.tone}`}>{s.value}</div>
            </div>
          ))}
        </div>
      </div>

      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-2xl border border-slate-200/80 bg-white p-3 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
        <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[240px]">
          <div className="relative flex-1 max-w-xs">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search all cells..."
              className="h-8.5 pl-8 rounded-lg text-xs"
            />
          </div>
          <Select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="h-8.5 w-40 rounded-lg text-xs"
          >
            <option value="all">All Statuses</option>
            {CALL_STATUSES.map((st) => (
              <option key={st} value={st}>
                {st}
              </option>
            ))}
          </Select>

          {/* Auto-save status indicator */}
          <div className="inline-flex items-center gap-1.5 text-[11px] px-2">
            {saveState === "saving" && (
              <span className="inline-flex items-center gap-1 text-blue-600">
                <Loader2 className="h-3.5 w-3.5 animate-spin" /> Saving...
              </span>
            )}
            {saveState === "saved" && (
              <span className="inline-flex items-center gap-1 text-emerald-600">
                <CheckCircle2 className="h-3.5 w-3.5" /> Auto-saved
              </span>
            )}
            {saveState === "error" && (
              <span className="inline-flex items-center gap-1 text-rose-600">
                <AlertCircle className="h-3.5 w-3.5" /> {errorMsg || "Save failed"}
              </span>
            )}
            {toastMsg && (
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 text-[11px] font-medium text-emerald-700">
                <CheckCircle2 className="h-3 w-3" /> {toastMsg}
              </span>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <Button size="sm" variant="outline" onClick={() => addRows(1)}>
            <Plus className="h-3.5 w-3.5" /> Add Row
          </Button>
          <Button size="sm" variant="outline" onClick={() => addRows(10)}>
            +10 Rows
          </Button>
          {selectedIds.size > 0 && (
            <Button size="sm" variant="destructive" onClick={deleteSelected}>
              <Trash2 className="h-3.5 w-3.5" /> Delete ({selectedIds.size})
            </Button>
          )}
          <div className="h-5 w-px bg-slate-200 mx-0.5 hidden sm:block" />
          <input
            ref={fileInputRef}
            type="file"
            accept=".xlsx,.xls,.csv"
            className="hidden"
            onChange={handleImportFile}
          />
          <Button
            size="sm"
            variant="outline"
            onClick={() => fileInputRef.current?.click()}
          >
            <Upload className="h-3.5 w-3.5" /> Import
          </Button>
          <a href="/api/call-sheet/export?format=xlsx">
            <Button size="sm" variant="outline" type="button">
              <Download className="h-3.5 w-3.5" /> Excel
            </Button>
          </a>
          <a href="/api/call-sheet/export?format=csv">
            <Button size="sm" variant="outline" type="button">
              <Download className="h-3.5 w-3.5" /> CSV
            </Button>
          </a>
        </div>
      </div>

      {/* Spreadsheet Grid */}
      <div className="rounded-xl border border-slate-300 bg-white overflow-hidden shadow-xs">
        {loading ? (
          <div className="flex items-center justify-center py-20 text-xs text-slate-500 gap-2">
            <Loader2 className="h-4 w-4 animate-spin text-blue-600" />
            Loading Call Sheet...
          </div>
        ) : (
          <div className="overflow-auto max-h-[calc(100vh-285px)]">
            <table className="w-full border-collapse text-xs min-w-[1040px]">
              <thead className="sticky top-0 z-10 bg-slate-100 text-slate-700">
                <tr>
                  <th className="w-9 border-b border-r border-slate-300 p-0 text-center">
                    <input
                      type="checkbox"
                      checked={allVisibleSelected}
                      onChange={(e) => {
                        if (e.target.checked) {
                          setSelectedIds(new Set(filteredRows.map((r) => r.id)));
                        } else {
                          setSelectedIds(new Set());
                        }
                      }}
                      aria-label="Select all rows"
                      className="cursor-pointer"
                    />
                  </th>
                  <th className="w-11 border-b border-r border-slate-300 px-2 py-2 font-semibold text-center text-slate-500">
                    #
                  </th>
                  <th className="w-32 border-b border-r border-slate-300 px-2.5 py-2 text-left font-semibold">
                    Date
                  </th>
                  <th className="w-48 border-b border-r border-slate-300 px-2.5 py-2 text-left font-semibold">
                    Name / Contact Person
                  </th>
                  <th className="w-52 border-b border-r border-slate-300 px-2.5 py-2 text-left font-semibold">
                    Company / Shop Name
                  </th>
                  <th className="w-36 border-b border-r border-slate-300 px-2.5 py-2 text-left font-semibold">
                    Phone Number
                  </th>
                  <th className="w-36 border-b border-r border-slate-300 px-2.5 py-2 text-left font-semibold">
                    Call Status
                  </th>
                  <th className="w-28 border-b border-r border-slate-300 px-2 py-2 text-center font-semibold">
                    Send to Leads
                  </th>
                  <th className="min-w-[220px] border-b border-r border-slate-300 px-2.5 py-2 text-left font-semibold">
                    Notes / Remarks
                  </th>
                  <th className="w-32 border-b border-slate-300 px-2.5 py-2 text-left font-semibold">
                    Follow-up Date
                  </th>
                </tr>
              </thead>
              <tbody>
                {filteredRows.map((row, visibleIdx) => {
                  const selected = selectedIds.has(row.id);
                  return (
                    <tr
                      key={row.id}
                      className={selected ? "bg-blue-50/60" : "bg-white hover:bg-slate-50/60"}
                    >
                      <td className="border-b border-r border-slate-200 p-0 text-center">
                        <input
                          type="checkbox"
                          checked={selected}
                          onChange={(e) => {
                            setSelectedIds((prev) => {
                              const next = new Set(prev);
                              if (e.target.checked) next.add(row.id);
                              else next.delete(row.id);
                              return next;
                            });
                          }}
                          aria-label={`Select row ${visibleIdx + 1}`}
                          className="cursor-pointer"
                        />
                      </td>
                      <td className="border-b border-r border-slate-200 bg-slate-50/80 px-1.5 py-0 text-center text-[11px] font-medium text-slate-400 select-none">
                        {visibleIdx + 1}
                      </td>
                      <td className="border-b border-r border-slate-200 p-0">
                        <input
                          ref={(el) => {
                            if (el) cellRefs.current.set(`${row.id}:date`, el);
                            else cellRefs.current.delete(`${row.id}:date`);
                          }}
                          type="date"
                          value={row.date}
                          onChange={(e) => updateCell(row.id, "date", e.target.value)}
                          onKeyDown={(e) => handleKeyDown(e, visibleIdx, 0)}
                          onPaste={(e) => handlePaste(e, row.id, 0)}
                          className="w-full h-8 px-2 text-xs bg-transparent focus:outline-none focus:ring-2 focus:ring-inset focus:ring-blue-500"
                        />
                      </td>
                      <td className="border-b border-r border-slate-200 p-0">
                        <input
                          ref={(el) => {
                            if (el) cellRefs.current.set(`${row.id}:name`, el);
                            else cellRefs.current.delete(`${row.id}:name`);
                          }}
                          type="text"
                          value={row.name}
                          onChange={(e) => updateCell(row.id, "name", e.target.value)}
                          onKeyDown={(e) => handleKeyDown(e, visibleIdx, 1)}
                          onPaste={(e) => handlePaste(e, row.id, 1)}
                          placeholder=""
                          className="w-full h-8 px-2.5 text-xs bg-transparent focus:outline-none focus:ring-2 focus:ring-inset focus:ring-blue-500"
                        />
                      </td>
                      <td className="border-b border-r border-slate-200 p-0">
                        <input
                          ref={(el) => {
                            if (el) cellRefs.current.set(`${row.id}:company`, el);
                            else cellRefs.current.delete(`${row.id}:company`);
                          }}
                          type="text"
                          value={row.company}
                          onChange={(e) => updateCell(row.id, "company", e.target.value)}
                          onKeyDown={(e) => handleKeyDown(e, visibleIdx, 2)}
                          onPaste={(e) => handlePaste(e, row.id, 2)}
                          className="w-full h-8 px-2.5 text-xs bg-transparent focus:outline-none focus:ring-2 focus:ring-inset focus:ring-blue-500"
                        />
                      </td>
                      <td className="border-b border-r border-slate-200 p-0">
                        <input
                          ref={(el) => {
                            if (el) cellRefs.current.set(`${row.id}:phone`, el);
                            else cellRefs.current.delete(`${row.id}:phone`);
                          }}
                          type="text"
                          value={row.phone}
                          onChange={(e) => updateCell(row.id, "phone", e.target.value)}
                          onKeyDown={(e) => handleKeyDown(e, visibleIdx, 3)}
                          onPaste={(e) => handlePaste(e, row.id, 3)}
                          className="w-full h-8 px-2.5 text-xs font-mono bg-transparent focus:outline-none focus:ring-2 focus:ring-inset focus:ring-blue-500"
                        />
                      </td>
                      <td className="border-b border-r border-slate-200 p-0">
                        <select
                          ref={(el) => {
                            if (el) cellRefs.current.set(`${row.id}:status`, el);
                            else cellRefs.current.delete(`${row.id}:status`);
                          }}
                          value={row.status}
                          onChange={(e) => updateCell(row.id, "status", e.target.value)}
                          onKeyDown={(e) => handleKeyDown(e, visibleIdx, 4)}
                          className={`w-full h-8 px-2 text-[11px] cursor-pointer focus:outline-none focus:ring-2 focus:ring-inset focus:ring-blue-500 ${
                            STATUS_BADGE[row.status] || "bg-transparent text-slate-700"
                          }`}
                        >
                          {CALL_STATUSES.map((st) => (
                            <option key={st} value={st} className="bg-white text-slate-900">
                              {st}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="border-b border-r border-slate-200 px-1.5 py-0 text-center">
                        {row.sentToLeadId ? (
                          <Link
                            href={`/leads/${row.sentToLeadId}`}
                            className="inline-flex items-center justify-center gap-0.5 rounded-full bg-emerald-50 border border-emerald-200 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 hover:bg-emerald-100 whitespace-nowrap"
                            title="Open in Leads"
                          >
                            In Leads <ArrowUpRight className="h-2.5 w-2.5" />
                          </Link>
                        ) : row.status === "Interested" ? (
                          <label
                            className="inline-flex items-center justify-center gap-1 text-[10px] font-semibold text-blue-700 cursor-pointer select-none whitespace-nowrap"
                            title="Check to move this Interested contact to Leads"
                          >
                            <input
                              type="checkbox"
                              checked={false}
                              disabled={sendingId === row.id}
                              onChange={() => sendRowToLeads(row)}
                              className="cursor-pointer accent-blue-600"
                            />
                            {sendingId === row.id ? "..." : "To Leads"}
                          </label>
                        ) : (
                          <span className="text-[10px] text-slate-300">—</span>
                        )}
                      </td>
                      <td className="border-b border-r border-slate-200 p-0">
                        <input
                          ref={(el) => {
                            if (el) cellRefs.current.set(`${row.id}:notes`, el);
                            else cellRefs.current.delete(`${row.id}:notes`);
                          }}
                          type="text"
                          value={row.notes}
                          onChange={(e) => updateCell(row.id, "notes", e.target.value)}
                          onKeyDown={(e) => handleKeyDown(e, visibleIdx, 5)}
                          onPaste={(e) => handlePaste(e, row.id, 5)}
                          className="w-full h-8 px-2.5 text-xs bg-transparent focus:outline-none focus:ring-2 focus:ring-inset focus:ring-blue-500"
                        />
                      </td>
                      <td className="border-b border-slate-200 p-0">
                        <input
                          ref={(el) => {
                            if (el) cellRefs.current.set(`${row.id}:followUpDate`, el);
                            else cellRefs.current.delete(`${row.id}:followUpDate`);
                          }}
                          type="date"
                          value={row.followUpDate}
                          onChange={(e) => updateCell(row.id, "followUpDate", e.target.value)}
                          onKeyDown={(e) => handleKeyDown(e, visibleIdx, 6)}
                          onPaste={(e) => handlePaste(e, row.id, 6)}
                          className="w-full h-8 px-2 text-xs bg-transparent focus:outline-none focus:ring-2 focus:ring-inset focus:ring-blue-500"
                        />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
