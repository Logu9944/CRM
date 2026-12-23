import { NextRequest, NextResponse } from "next/server";
import { requireSession } from "@/lib/auth";
import { insertOne, readSheet, updateById } from "@/lib/excel-db";
import type { EmployeeDoc, SalesTargetDoc } from "@/lib/types";
import { salesTargetSchema } from "@/lib/validation";
import { logAudit } from "@/lib/audit";

export async function GET(request: NextRequest) {
  const { error } = await requireSession();
  if (error) return error;

  try {
    const { searchParams } = new URL(request.url);
    const period = searchParams.get("period") || new Date().toISOString().slice(0, 7);
    const [allTargets, employees] = await Promise.all([
      readSheet<SalesTargetDoc>("SalesTargets"),
      readSheet<EmployeeDoc>("Employees"),
    ]);
    const empMap = new Map(employees.map((e) => [e._id, e]));
    const targets = allTargets
      .filter((t) => t.period === period)
      .map((t) => ({
        ...t,
        employee: t.employee && empMap.get(t.employee)
          ? { _id: t.employee, name: empMap.get(t.employee)!.name, employeeId: empMap.get(t.employee)!.employeeId }
          : null,
      }));
    return NextResponse.json({ targets, period });
  } catch (err) {
    console.error("Targets GET error:", err);
    return NextResponse.json({ error: "Failed to load targets" }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  const { session, error } = await requireSession();
  if (error) return error;

  try {
    const body = await request.json();
    const parsed = salesTargetSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid target data" },
        { status: 400 }
      );
    }

    const employee = parsed.data.employee || null;
    const all = await readSheet<SalesTargetDoc>("SalesTargets");
    const existing = all.find(
      (t) => (t.employee || null) === employee && t.period === parsed.data.period
    );

    const target = existing
      ? await updateById<SalesTargetDoc>("SalesTargets", existing._id, {
          ...parsed.data,
          employee,
        })
      : await insertOne<SalesTargetDoc>("SalesTargets", {
          ...parsed.data,
          employee,
        });

    await logAudit({
      action: "UPSERT_TARGET",
      entityType: "SalesTarget",
      entityId: target?._id || "",
      summary: `Set sales target for ${parsed.data.period}`,
      performedBy: session.name,
    });

    return NextResponse.json({ target });
  } catch (err) {
    console.error("Targets POST error:", err);
    return NextResponse.json({ error: "Failed to save sales target" }, { status: 500 });
  }
}
