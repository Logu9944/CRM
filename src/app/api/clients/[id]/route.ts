import { NextRequest, NextResponse } from "next/server";
import { requireSession } from "@/lib/auth";
import { findById, updateById } from "@/lib/excel-db";
import type { ClientDoc, EmployeeDoc } from "@/lib/types";
import { clientSchema } from "@/lib/validation";
import { extractDriveIds, normalizeDriveUrl } from "@/lib/drive-helper";
import { logAudit } from "@/lib/audit";

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { session, error } = await requireSession();
  if (error) return error;

  const { id } = await context.params;
  try {
    const body = await request.json();
    const parsed = clientSchema.partial().safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid update data" },
        { status: 400 }
      );
    }

    const updates: Record<string, unknown> = { ...parsed.data };
    if ("conversionDate" in parsed.data && parsed.data.conversionDate) {
      updates.conversionDate = new Date(parsed.data.conversionDate).toISOString();
    }

    if ("driveUrl" in parsed.data) {
      const normalized = normalizeDriveUrl(parsed.data.driveUrl);
      const ids = extractDriveIds(normalized);
      updates.driveUrl = normalized;
      if (!updates.driveFileId && ids.fileId) updates.driveFileId = ids.fileId;
      if (!updates.driveFolderId && ids.folderId) updates.driveFolderId = ids.folderId;
      if (normalized && (!updates.driveSyncStatus || updates.driveSyncStatus === "not_linked")) {
        updates.driveSyncStatus = "linked";
      }
    }

    const client = await updateById<ClientDoc>("Clients", id, updates);
    if (!client) {
      return NextResponse.json({ error: "Client not found" }, { status: 404 });
    }

    const emp = client.assignedEmployee
      ? await findById<EmployeeDoc>("Employees", client.assignedEmployee)
      : null;

    await logAudit({
      action: "UPDATE",
      entityType: "Client",
      entityId: id,
      summary: `Updated client ${client.clientName}`,
      performedBy: session.name,
    });

    return NextResponse.json({
      client: {
        ...client,
        assignedEmployee: emp ? { _id: emp._id, name: emp.name, employeeId: emp.employeeId } : null,
      },
    });
  } catch (err) {
    console.error("Client PATCH error:", err);
    return NextResponse.json({ error: "Failed to update client" }, { status: 500 });
  }
}

export async function DELETE(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { session, error } = await requireSession();
  if (error) return error;

  const { id } = await context.params;
  try {
    const client = await updateById<ClientDoc>("Clients", id, { isArchived: true });
    if (!client) {
      return NextResponse.json({ error: "Client not found" }, { status: 404 });
    }

    await logAudit({
      action: "ARCHIVE",
      entityType: "Client",
      entityId: id,
      summary: `Archived client ${client.clientName}`,
      performedBy: session.name,
    });

    return NextResponse.json({ success: true });
  } catch (err) {
    console.error("Client DELETE error:", err);
    return NextResponse.json({ error: "Failed to archive client" }, { status: 500 });
  }
}
