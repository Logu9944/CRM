import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { requireSession } from "@/lib/auth";
import { findById, updateById } from "@/lib/excel-db";
import type { ClientDoc, EmployeeDoc, PaymentEntry } from "@/lib/types";
import { createNotification, logAudit } from "@/lib/audit";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { session, error } = await requireSession();
  if (error) return error;

  const { id } = await context.params;
  try {
    const body = await request.json();
    const amount = Number(body.amount);
    const note = String(body.note || "").trim();
    const date = body.date ? new Date(String(body.date)).toISOString() : new Date().toISOString();

    if (!Number.isFinite(amount) || amount <= 0) {
      return NextResponse.json(
        { error: "Payment amount must be greater than ₹0." },
        { status: 400 }
      );
    }

    const client = await findById<ClientDoc>("Clients", id);
    if (!client || client.isArchived) {
      return NextResponse.json({ error: "Client not found" }, { status: 404 });
    }

    const totalAmount = client.projectValue || 0;
    const currentPaid = client.amountPaid || 0;
    const currentBalance = Math.max(0, totalAmount - currentPaid);

    if (totalAmount > 0 && amount > currentBalance) {
      return NextResponse.json(
        {
          error: `Payment of ₹${amount.toLocaleString("en-IN")} exceeds the remaining balance of ₹${currentBalance.toLocaleString("en-IN")}.`,
        },
        { status: 400 }
      );
    }

    const entry: PaymentEntry = {
      id: crypto.randomUUID(),
      amount,
      date,
      note: note || (currentPaid === 0 ? "Advance payment" : "Installment payment"),
      recordedBy: session.name,
    };

    const existingHistory = Array.isArray(client.paymentHistory)
      ? client.paymentHistory
      : [];
    const nextHistory = [...existingHistory, entry];
    const nextPaid = currentPaid + amount;
    const nextRemaining = Math.max(0, totalAmount - nextPaid);
    const nextStatus =
      totalAmount > 0 && nextRemaining === 0 ? "Paid" : nextPaid > 0 ? "Partial" : "Unpaid";

    const updated = await updateById<ClientDoc>("Clients", id, {
      amountPaid: nextPaid,
      remainingBalance: nextRemaining,
      paymentStatus: nextStatus,
      paymentHistory: nextHistory,
    });

    // Trigger team notification whenever an advance/partial payment is recorded
    const label = client.proposalNumber
      ? `${client.clientName} (${client.proposalNumber})`
      : `${client.clientName} (${client.servicePurchased})`;

    const notifMsg =
      nextRemaining > 0
        ? `Payment Update: ${label} paid ₹${amount.toLocaleString("en-IN")} ${
            currentPaid === 0 ? "advance" : "installment"
          } out of ₹${totalAmount.toLocaleString("en-IN")}. Remaining balance: ₹${nextRemaining.toLocaleString("en-IN")}.`
        : `Payment Complete: ${label} paid final ₹${amount.toLocaleString("en-IN")}. Total ₹${totalAmount.toLocaleString("en-IN")} fully received!`;

    await createNotification({
      type: "sales_update",
      title: nextRemaining > 0 ? "Partial Payment — Balance Due" : "Payment Completed",
      message: notifMsg,
      entityType: "Client",
      entityId: id,
      severity: nextRemaining > 0 ? "warning" : "success",
    });

    await logAudit({
      action: "RECORD_PAYMENT",
      entityType: "Client",
      entityId: id,
      summary: notifMsg,
      performedBy: session.name,
    });

    const emp = updated?.assignedEmployee
      ? await findById<EmployeeDoc>("Employees", updated.assignedEmployee)
      : null;

    return NextResponse.json({
      client: updated
        ? {
            ...updated,
            assignedEmployee: emp
              ? { _id: emp._id, name: emp.name, employeeId: emp.employeeId }
              : null,
          }
        : null,
      notificationMessage: notifMsg,
    });
  } catch (err) {
    console.error("Client payment POST error:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to record payment" },
      { status: 500 }
    );
  }
}
