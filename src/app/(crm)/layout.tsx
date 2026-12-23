import React from "react";
import { AppShell } from "@/components/AppShell";

export default function CrmLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <AppShell
      user={{
        username: "admin",
        name: process.env.ADMIN_NAME || "Levroun Admin",
      }}
    >
      {children}
    </AppShell>
  );
}
