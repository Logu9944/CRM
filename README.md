# Levroun SalesHub

Full-stack Sales CRM & Employee Monitoring System for **Levroun India Pvt Ltd**.

## Architecture
- **Frontend & Backend:** Next.js 15 (App Router) + React 19 + TypeScript
- **Database:** **Local Excel (`.xlsx`) workbook** (`data/levroun_saleshub.xlsx`) powered by SheetJS (`xlsx`) with 12 sheets and atomic writes.
- **Authentication:** Single-admin login (`AdminUsers` sheet) with bcrypt password hashing and HMAC-SHA256 signed HTTP-only session cookies. No employee login or signup.
- **UI & Charts:** Tailwind CSS v4, shadcn-style UI primitives, Lucide React, Recharts, Zod validation.

## Quick Setup
1. Copy `.env.example` to `.env.local` and set `ADMIN_USERNAME`, `ADMIN_PASSWORD`, `ADMIN_NAME`, `SESSION_SECRET`, and optionally `EXCEL_DB_PATH`.
2. Install dependencies:
   ```bash
   npm install
   ```
3. Initialize the Excel workbook & single admin account:
   ```bash
   npm run seed:admin
   ```
4. Start the development server:
   ```bash
   npm run dev
   ```
5. Visit `http://localhost:3000/login` and sign in.

## Excel Sheets (`data/levroun_saleshub.xlsx`)
`AdminUsers`, `Employees`, `Leads`, `CallActivities`, `FollowUps`, `Meetings`, `Proposals`, `Clients`, `SalesTargets`, `LeadStageHistory`, `Notifications`, `AuditLogs`.

You can open the file directly in Microsoft Excel anytime (when not actively writing) or download a live backup from **Settings → Download Excel Backup (.xlsx)**.
"# CRM" 
