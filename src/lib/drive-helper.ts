export interface DriveMetadata {
  driveUrl?: string;
  driveFolderId?: string;
  driveFileId?: string;
  driveFileName?: string;
  driveSharing?: "private" | "view" | "comment" | "edit";
  driveSyncStatus?: "not_linked" | "linked" | "synced" | "pending";
}

export function extractDriveIds(input: string | undefined | null): {
  fileId: string;
  folderId: string;
} {
  const raw = (input || "").trim();
  if (!raw) return { fileId: "", folderId: "" };

  // Folder URL: https://drive.google.com/drive/folders/<ID>
  const folderMatch = raw.match(/\/folders\/([a-zA-Z0-9_-]{10,})/);
  if (folderMatch) {
    return { fileId: "", folderId: folderMatch[1] };
  }

  // File URL: https://drive.google.com/file/d/<ID>/view or docs.google.com/.../d/<ID>
  const fileMatch = raw.match(/\/d\/([a-zA-Z0-9_-]{10,})/);
  if (fileMatch) {
    return { fileId: fileMatch[1], folderId: "" };
  }

  // Query param ?id=<ID>
  const idMatch = raw.match(/[?&]id=([a-zA-Z0-9_-]{10,})/);
  if (idMatch) {
    return { fileId: idMatch[1], folderId: "" };
  }

  // Bare Drive ID
  if (/^[a-zA-Z0-9_-]{18,}$/.test(raw)) {
    return { fileId: "", folderId: raw };
  }

  return { fileId: "", folderId: "" };
}

export function normalizeDriveUrl(input: string | undefined | null): string {
  const raw = (input || "").trim();
  if (!raw) return "";
  if (raw.startsWith("http://") || raw.startsWith("https://")) return raw;
  if (/^[a-zA-Z0-9_-]{18,}$/.test(raw)) {
    return `https://drive.google.com/drive/folders/${raw}`;
  }
  return raw;
}

export function buildQuotationShareMessage(params: {
  proposalNumber: string;
  customerName?: string;
  serviceName?: string;
  amount?: number;
  driveUrl?: string;
}): string {
  const greeting = params.customerName?.trim()
    ? `Hi ${params.customerName.trim()},`
    : "Hello,";
  const amountStr =
    typeof params.amount === "number" && params.amount > 0
      ? ` (₹${params.amount.toLocaleString("en-IN")})`
      : "";
  const linkPart = params.driveUrl?.trim()
    ? `\n\nView Quotation (Google Drive): ${params.driveUrl.trim()}`
    : "";
  return `${greeting}\n\nPlease find quotation ${params.proposalNumber}${
    params.serviceName ? ` for ${params.serviceName}` : ""
  }${amountStr} from Levroun India Pvt Ltd.${linkPart}\n\nPlease let us know if you have any questions.`;
}
