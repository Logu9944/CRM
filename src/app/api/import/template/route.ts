import { NextRequest, NextResponse } from "next/server";
import * as XLSX from "xlsx";

const LEAD_TEMPLATE = [
  {
    companyName: "Acme Tech Pvt Ltd",
    contactPerson: "Priya Sharma",
    phone: "+91 98765 43210",
    email: "priya@acmetech.in",
    location: "Bengaluru",
    businessType: "IT Services",
    requiredService: "Website & CRM",
    source: "Website",
    assignedEmployee: "",
    stage: "New Lead",
    expectedValue: 250000,
    notes: "Sample lead row — replace or add more rows below",
  },
];

const EMPLOYEE_TEMPLATE = [
  {
    name: "Rajesh Kumar",
    employeeId: "LEV-001",
    phone: "+91 98765 11111",
    email: "rajesh@levroun.com",
    designation: "Sales Executive",
    joiningDate: "2026-01-15",
    status: "Active",
    monthlyTarget: 500000,
    notes: "Sample employee row — replace or add more rows below",
  },
];

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const type = searchParams.get("type") === "employees" ? "employees" : "leads";

  const rows = type === "employees" ? EMPLOYEE_TEMPLATE : LEAD_TEMPLATE;
  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.json_to_sheet(rows);
  ws["!cols"] = Object.keys(rows[0]).map((k) => ({ wch: Math.max(16, k.length + 4) }));
  XLSX.utils.book_append_sheet(wb, ws, type === "employees" ? "Employees" : "Leads");

  const buffer = XLSX.write(wb, { type: "buffer", bookType: "xlsx" }) as Buffer;
  return new NextResponse(new Uint8Array(buffer), {
    status: 200,
    headers: {
      "Content-Type":
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="levroun_${type}_import_template.xlsx"`,
      "Cache-Control": "no-store",
    },
  });
}
