import { insertOne, readSheet } from "./excel-db";
import type { AuditLogDoc, NotificationDoc } from "./types";

export async function logAudit(params: {
  action: string;
  entityType: string;
  entityId?: string;
  summary: string;
  performedBy?: string;
  metadata?: Record<string, unknown>;
}) {
  try {
    await insertOne<AuditLogDoc>("AuditLogs", {
      action: params.action,
      entityType: params.entityType,
      entityId: params.entityId ?? "",
      summary: params.summary,
      performedBy: params.performedBy ?? "Admin",
      metadata: params.metadata ?? {},
    });
  } catch (err) {
    console.error("Failed to write audit log:", err);
  }
}

export async function createNotification(params: {
  type:
    | "follow_up_today"
    | "follow_up_overdue"
    | "meeting_upcoming"
    | "meeting_missed"
    | "inactive_lead"
    | "sales_update";
  title: string;
  message: string;
  entityType?: string;
  entityId?: string;
  severity?: "info" | "warning" | "critical" | "success";
  dedupeKey?: string;
}) {
  try {
    if (params.dedupeKey) {
      const all = await readSheet<NotificationDoc>("Notifications");
      const exists = all.find((n) => n.dedupeKey === params.dedupeKey);
      if (exists) return exists;
    }
    return await insertOne<NotificationDoc>("Notifications", {
      type: params.type,
      title: params.title,
      message: params.message,
      entityType: params.entityType ?? "",
      entityId: params.entityId ?? "",
      severity: params.severity ?? "info",
      isRead: false,
      dedupeKey: params.dedupeKey ?? "",
    });
  } catch (err) {
    console.error("Failed to create notification:", err);
    return null;
  }
}
