import { NextRequest, NextResponse } from "next/server";
import { requireSession } from "@/lib/auth";
import { readSheet, updateById, updateMany } from "@/lib/excel-db";
import type { FollowUpDoc, LeadDoc, MeetingDoc, NotificationDoc } from "@/lib/types";
import { createNotification } from "@/lib/audit";

async function syncDerivedNotifications() {
  const now = new Date();
  const todayStart = new Date(now);
  todayStart.setHours(0, 0, 0, 0);
  const todayEnd = new Date(now);
  todayEnd.setHours(23, 59, 59, 999);
  const dateKey = todayStart.toISOString().slice(0, 10);

  await updateMany(
    "FollowUps",
    (f) => f.status === "Pending" && Boolean(f.followUpDate) && new Date(String(f.followUpDate)) < todayStart,
    { status: "Overdue" }
  );

  const [followUps, meetings, leads] = await Promise.all([
    readSheet<FollowUpDoc>("FollowUps"),
    readSheet<MeetingDoc>("Meetings"),
    readSheet<LeadDoc>("Leads"),
  ]);
  const leadMap = new Map(leads.map((l) => [l._id, l]));

  for (const f of followUps) {
    const d = new Date(f.followUpDate);
    const leadName = leadMap.get(f.lead)?.companyName || "Lead";
    if (["Pending", "Rescheduled"].includes(f.status) && d >= todayStart && d <= todayEnd) {
      await createNotification({
        type: "follow_up_today",
        title: "Today's Follow-up",
        message: `${leadName} at ${f.followUpTime} — ${f.reason}`,
        entityType: "FollowUp",
        entityId: f._id,
        severity: "info",
        dedupeKey: `fu-today-${f._id}-${dateKey}`,
      });
    } else if (f.status === "Overdue") {
      await createNotification({
        type: "follow_up_overdue",
        title: "Overdue Follow-up",
        message: `${leadName} follow-up is overdue (${f.reason}).`,
        entityType: "FollowUp",
        entityId: f._id,
        severity: "critical",
        dedupeKey: `fu-overdue-${f._id}-${dateKey}`,
      });
    }
  }

  for (const m of meetings) {
    if (m.status !== "Scheduled") continue;
    const d = new Date(m.meetingDate);
    const leadName = leadMap.get(m.lead)?.companyName || "Lead";
    if (d >= todayStart && d <= todayEnd) {
      await createNotification({
        type: "meeting_upcoming",
        title: "Meeting Today",
        message: `${leadName} at ${m.meetingTime} (${m.meetingType}).`,
        entityType: "Meeting",
        entityId: m._id,
        severity: "warning",
        dedupeKey: `mt-today-${m._id}-${dateKey}`,
      });
    } else if (d < todayStart) {
      await createNotification({
        type: "meeting_missed",
        title: "Missed / Pending Meeting Update",
        message: `Meeting with ${leadName} passed without completion update.`,
        entityType: "Meeting",
        entityId: m._id,
        severity: "critical",
        dedupeKey: `mt-missed-${m._id}-${dateKey}`,
      });
    }
  }

  const weekAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;
  for (const l of leads) {
    if (
      !l.isArchived &&
      !["Won", "Client Onboarding", "Lost"].includes(l.stage) &&
      l.lastActivityAt &&
      new Date(l.lastActivityAt).getTime() < weekAgo
    ) {
      await createNotification({
        type: "inactive_lead",
        title: "Lead Inactive (7+ Days)",
        message: `${l.companyName} has had no activity for over 7 days.`,
        entityType: "Lead",
        entityId: l._id,
        severity: "warning",
        dedupeKey: `stale-lead-${l._id}-${dateKey}`,
      });
    }
  }
}

export async function GET() {
  const { error } = await requireSession();
  if (error) return error;

  try {
    await syncDerivedNotifications();
    const all = await readSheet<NotificationDoc>("Notifications");
    const notifications = all
      .sort((a, b) => {
        if (a.isRead !== b.isRead) return a.isRead ? 1 : -1;
        return b.createdAt.localeCompare(a.createdAt);
      })
      .slice(0, 50);

    return NextResponse.json({
      notifications,
      unreadCount: notifications.filter((n) => !n.isRead).length,
    });
  } catch (err) {
    console.error("Notifications GET error:", err);
    return NextResponse.json({ error: "Failed to load notifications" }, { status: 500 });
  }
}

export async function PATCH(request: NextRequest) {
  const { error } = await requireSession();
  if (error) return error;

  try {
    const body = await request.json();
    if (body.markAllRead) {
      await updateMany("Notifications", (n) => !n.isRead, { isRead: true });
    } else if (body.id) {
      await updateById("Notifications", body.id, { isRead: true });
    }
    return NextResponse.json({ success: true });
  } catch (err) {
    console.error("Notifications PATCH error:", err);
    return NextResponse.json({ error: "Failed to update notifications" }, { status: 500 });
  }
}
