"use client";

import React, { useRef, useState } from "react";
import { Upload, Download, FileSpreadsheet, CheckCircle2, AlertCircle } from "lucide-react";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { ErrorBanner } from "@/components/ui/states";

interface ImportResult {
  imported: number;
  skipped: number;
  total: number;
  errors: { row: number; message: string }[];
}

export function BulkImportModal({
  open,
  onClose,
  type,
  onImported,
}: {
  open: boolean;
  onClose: () => void;
  type: "leads" | "employees";
  onImported: () => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<ImportResult | null>(null);

  const label = type === "leads" ? "Leads" : "Employees";

  function handleResetAndClose() {
    setFile(null);
    setError("");
    setResult(null);
    if (inputRef.current) inputRef.current.value = "";
    onClose();
  }

  async function handleUpload() {
    if (!file) {
      setError("Please select an Excel (.xlsx, .xls) or CSV file first.");
      return;
    }
    setUploading(true);
    setError("");
    setResult(null);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const res = await fetch(`/api/import/${type}`, {
        method: "POST",
        body: fd,
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Import failed");
      } else {
        setResult(data);
        if (data.imported > 0) {
          onImported();
        }
      }
    } catch {
      setError("Network error while uploading file.");
    } finally {
      setUploading(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={handleResetAndClose}
      title={`Bulk Import ${label}`}
      description={`Upload an Excel (.xlsx, .xls) or CSV file to import multiple ${label.toLowerCase()} into your local Excel database.`}
    >
      <div className="space-y-4">
        <div className="flex items-center justify-between gap-3 rounded-xl border border-blue-100 bg-blue-50/60 p-3.5 text-xs">
          <div>
            <div className="font-semibold text-blue-900">Need the exact format?</div>
            <div className="text-blue-700 mt-0.5">
              Download our ready-to-fill Excel template with a sample row.
            </div>
          </div>
          <a href={`/api/import/template?type=${type}`}>
            <Button variant="outline" size="sm" type="button">
              <Download className="h-3.5 w-3.5" />
              Template (.xlsx)
            </Button>
          </a>
        </div>

        <ErrorBanner message={error} />

        {/* Dropzone / picker */}
        <label className="flex flex-col items-center justify-center rounded-2xl border-2 border-dashed border-slate-200 bg-slate-50/70 px-6 py-8 text-center cursor-pointer hover:border-blue-400 hover:bg-blue-50/30 transition-colors">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-white border border-slate-200 text-blue-600 shadow-xs mb-2.5">
            {file ? (
              <FileSpreadsheet className="h-5 w-5 text-emerald-600" />
            ) : (
              <Upload className="h-5 w-5" />
            )}
          </div>
          <div className="text-sm font-semibold text-slate-900">
            {file ? file.name : `Click to choose a ${label.toLowerCase()} file`}
          </div>
          <div className="text-[11px] text-slate-500 mt-1">
            {file
              ? `${(file.size / 1024).toFixed(1)} KB • Ready to import`
              : "Supports .xlsx, .xls, and .csv"}
          </div>
          <input
            ref={inputRef}
            type="file"
            accept=".xlsx,.xls,.csv"
            className="hidden"
            onChange={(e) => {
              const picked = e.target.files?.[0] || null;
              setFile(picked);
              setError("");
              setResult(null);
            }}
          />
        </label>

        {/* Result summary */}
        {result && (
          <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-2.5 text-xs">
            <div className="flex items-center gap-2 font-semibold text-emerald-700">
              <CheckCircle2 className="h-4 w-4" />
              Imported {result.imported} of {result.total} {label.toLowerCase()}
              {result.skipped > 0 && (
                <span className="text-amber-700">({result.skipped} skipped)</span>
              )}
            </div>
            {result.errors.length > 0 && (
              <div className="max-h-36 overflow-y-auto space-y-1 pt-2 border-t border-slate-100">
                {result.errors.map((err, idx) => (
                  <div key={idx} className="flex items-start gap-1.5 text-rose-700 text-[11px]">
                    <AlertCircle className="h-3.5 w-3.5 shrink-0 mt-0.5" />
                    <span>
                      <strong>Row {err.row}:</strong> {err.message}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="outline" onClick={handleResetAndClose}>
            {result ? "Done" : "Cancel"}
          </Button>
          <Button
            type="button"
            onClick={handleUpload}
            disabled={!file || uploading}
          >
            <Upload className="h-4 w-4" />
            {uploading ? "Importing..." : `Import ${label}`}
          </Button>
        </div>
      </div>
    </Modal>
  );
}
