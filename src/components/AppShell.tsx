"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  LayoutDashboard,
  Users,
  UserPlus,
  PhoneCall,
  CalendarClock,
  CalendarDays,
  Kanban,
  FileText,
  Briefcase,
  BarChart3,
  Settings,
  Menu,
  X,
  Bell,
  Building2,
  CheckCheck,
  Search,
  Plus,
  PanelLeftClose,
  PanelLeftOpen,
  Table2,
} from "lucide-react";
import { cn, formatDateTime } from "@/lib/utils";
import { InitialAvatar } from "@/components/ui/visuals";

const NAV_GROUPS = [
  {
    label: "Overview",
    items: [
      { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
      { href: "/reports", label: "Reports", icon: BarChart3 },
      { href: "/call-sheet", label: "Call Sheet", icon: Table2 },
    ],
  },
  {
    label: "Sales & Team",
    items: [
      { href: "/leads", label: "Leads", icon: UserPlus },
      { href: "/pipeline", label: "Sales Pipeline", icon: Kanban },
      { href: "/employees", label: "Employees", icon: Users },
      { href: "/calls", label: "Call Activities", icon: PhoneCall },
    ],
  },
  {
    label: "Schedule & Deals",
    items: [
      { href: "/followups", label: "Follow-ups", icon: CalendarClock },
      { href: "/meetings", label: "Meetings", icon: CalendarDays },
      { href: "/proposals", label: "Proposals", icon: FileText },
      { href: "/clients", label: "Clients", icon: Briefcase },
    ],
  },
  {
    label: "System",
    items: [{ href: "/settings", label: "Settings", icon: Settings }],
  },
];

const ALL_NAV_ITEMS = NAV_GROUPS.flatMap((g) => g.items);

interface NotificationItem {
  _id: string;
  title: string;
  message: string;
  severity: "info" | "warning" | "critical" | "success";
  isRead: boolean;
  createdAt: string;
}

export function AppShell({
  user,
  children,
}: {
  user: { username: string; name: string };
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [quickSearch, setQuickSearch] = useState("");

  async function loadNotifications() {
    try {
      const res = await fetch("/api/notifications");
      if (!res.ok) return;
      const data = await res.json();
      setNotifications(data.notifications || []);
      setUnreadCount(data.unreadCount || 0);
    } catch {
      // silent
    }
  }

  useEffect(() => {
    loadNotifications();
  }, [pathname]);

  async function markAllRead() {
    await fetch("/api/notifications", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ markAllRead: true }),
    });
    setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
    setUnreadCount(0);
  }

  function handleQuickSearch(e: React.FormEvent) {
    e.preventDefault();
    if (!quickSearch.trim()) {
      router.push("/leads");
      return;
    }
    router.push(`/leads?search=${encodeURIComponent(quickSearch.trim())}`);
  }

  const currentNav =
    ALL_NAV_ITEMS.find(
      (item) => pathname === item.href || pathname.startsWith(item.href + "/")
    ) || ALL_NAV_ITEMS[0];

  return (
    <div className="min-h-screen flex bg-[#f4f6fb]">
      {/* Mobile overlay */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-900/35 backdrop-blur-[1px] lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside
        className={cn(
          "fixed inset-y-0 left-0 z-50 flex flex-col border-r border-slate-200/80 bg-white transition-all duration-200 lg:static lg:translate-x-0",
          collapsed ? "lg:w-[76px]" : "lg:w-[248px]",
          "w-[248px]",
          sidebarOpen ? "translate-x-0" : "-translate-x-full"
        )}
      >
        {/* Brand */}
        <div className="flex h-[68px] items-center justify-between px-4 border-b border-slate-100">
          <Link href="/dashboard" className="flex items-center gap-2.5 min-w-0">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-blue-600 to-indigo-600 text-white shadow-[0_4px_12px_rgba(37,99,235,0.3)]">
              <Building2 className="h-4.5 w-4.5" />
            </div>
            {!collapsed && (
              <div className="leading-tight truncate">
                <div className="text-[15px] font-bold tracking-tight text-slate-900">
                  Levroun
                </div>
                <div className="text-[10px] font-medium text-blue-600 tracking-wide uppercase">
                  SalesHub CRM
                </div>
              </div>
            )}
          </Link>
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 lg:hidden"
            aria-label="Close sidebar"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Navigation groups */}
        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
          {NAV_GROUPS.map((group) => (
            <div key={group.label}>
              {!collapsed && (
                <div className="px-3 mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                  {group.label}
                </div>
              )}
              <div className="space-y-0.5">
                {group.items.map((item) => {
                  const active =
                    pathname === item.href || pathname.startsWith(item.href + "/");
                  const Icon = item.icon;
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={() => setSidebarOpen(false)}
                      title={collapsed ? item.label : undefined}
                      className={cn(
                        "group flex items-center gap-3 rounded-xl px-3 py-2 text-[13px] font-medium transition-all",
                        collapsed && "justify-center px-2",
                        active
                          ? "bg-blue-50/90 text-blue-700 shadow-[inset_0_0_0_1px_rgba(37,99,235,0.12)]"
                          : "text-slate-600 hover:bg-slate-50 hover:text-slate-900"
                      )}
                    >
                      <Icon
                        className={cn(
                          "h-4 w-4 shrink-0 transition-colors",
                          active
                            ? "text-blue-600"
                            : "text-slate-400 group-hover:text-slate-600"
                        )}
                      />
                      {!collapsed && (
                        <>
                          <span className="truncate flex-1">{item.label}</span>
                          {active && (
                            <span className="h-1.5 w-1.5 rounded-full bg-blue-600" />
                          )}
                        </>
                      )}
                    </Link>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>

        {/* Bottom collapse & account */}
        <div className="border-t border-slate-100 p-3 space-y-2">
          <button
            type="button"
            onClick={() => setCollapsed((c) => !c)}
            className="hidden lg:flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium text-slate-500 hover:bg-slate-50 hover:text-slate-800 cursor-pointer"
          >
            {collapsed ? (
              <PanelLeftOpen className="h-4 w-4 mx-auto" />
            ) : (
              <>
                <PanelLeftClose className="h-4 w-4" />
                <span>Collapse</span>
              </>
            )}
          </button>

          {!collapsed && (
            <div className="flex items-center gap-2.5 rounded-xl border border-slate-200/80 bg-slate-50/70 p-2">
              <InitialAvatar name={user.name} size="sm" />
              <div className="min-w-0 flex-1">
                <div className="truncate text-xs font-semibold text-slate-900">
                  {user.name}
                </div>
                <div className="truncate text-[10px] text-slate-500">
                  Workspace Admin
                </div>
              </div>
            </div>
          )}
        </div>
      </aside>

      {/* Main area */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Elevated topbar */}
        <header className="sticky top-0 z-30 flex h-[68px] items-center justify-between gap-3 border-b border-slate-200/70 bg-white/90 backdrop-blur-md px-4 lg:px-7">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="rounded-xl p-2 text-slate-600 hover:bg-slate-100 lg:hidden"
              aria-label="Open menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="min-w-0">
              <div className="text-[11px] font-medium text-slate-400 hidden sm:block">
                Levroun SalesHub / <span className="text-slate-600">{currentNav.label}</span>
              </div>
              <h1 className="text-[17px] font-bold tracking-tight text-slate-900 truncate">
                {currentNav.label}
              </h1>
            </div>
          </div>

          {/* Center pill search */}
          <form
            onSubmit={handleQuickSearch}
            className="hidden md:flex items-center flex-1 max-w-md mx-4"
          >
            <div className="relative w-full">
              <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
              <input
                type="text"
                value={quickSearch}
                onChange={(e) => setQuickSearch(e.target.value)}
                placeholder="Search leads, companies, contacts..."
                className="w-full h-9.5 rounded-full border border-slate-200/90 bg-slate-50/80 pl-10 pr-4 text-xs text-slate-900 placeholder:text-slate-400 focus:bg-white focus:border-blue-400 focus:outline-none focus:ring-2 focus:ring-blue-500/15 transition-all"
              />
            </div>
          </form>

          {/* Right actions */}
          <div className="relative flex items-center gap-2.5">
            <Link
              href="/leads"
              className="hidden sm:inline-flex items-center gap-1.5 h-9 rounded-full bg-slate-900 px-3.5 text-xs font-medium text-white hover:bg-slate-800 transition-colors shadow-sm"
            >
              <Plus className="h-3.5 w-3.5" />
              New Lead
            </Link>

            <button
              type="button"
              onClick={() => {
                setNotifOpen((o) => !o);
                if (!notifOpen) loadNotifications();
              }}
              className="relative flex h-9 w-9 items-center justify-center rounded-full border border-slate-200/90 bg-white text-slate-600 hover:bg-slate-50 hover:text-slate-900 cursor-pointer transition-colors"
              aria-label="Notifications"
            >
              <Bell className="h-4 w-4" />
              {unreadCount > 0 && (
                <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-600 px-1 text-[9px] font-bold text-white ring-2 ring-white">
                  {unreadCount > 9 ? "9+" : unreadCount}
                </span>
              )}
            </button>

            <div className="hidden xl:flex items-center gap-2 pl-2 border-l border-slate-200">
              <InitialAvatar name={user.name} size="sm" />
              <div className="leading-tight">
                <div className="text-xs font-semibold text-slate-900">{user.name}</div>
                <div className="text-[10px] text-slate-400">Administrator</div>
              </div>
            </div>

            {notifOpen && (
              <>
                <div
                  className="fixed inset-0 z-30"
                  onClick={() => setNotifOpen(false)}
                />
                <div className="absolute right-0 top-12 z-40 w-80 sm:w-96 rounded-2xl border border-slate-200 bg-white shadow-[0_12px_40px_rgba(15,23,42,0.12)] overflow-hidden">
                  <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3.5">
                    <div className="text-sm font-semibold text-slate-900">
                      Notifications
                    </div>
                    {unreadCount > 0 && (
                      <button
                        type="button"
                        onClick={markAllRead}
                        className="inline-flex items-center gap-1 text-[11px] font-medium text-blue-600 hover:text-blue-700 cursor-pointer"
                      >
                        <CheckCheck className="h-3.5 w-3.5" />
                        Mark all read
                      </button>
                    )}
                  </div>
                  <div className="max-h-80 overflow-y-auto divide-y divide-slate-100">
                    {notifications.length === 0 ? (
                      <div className="px-4 py-10 text-center text-xs text-slate-500">
                        All caught up! No notifications right now.
                      </div>
                    ) : (
                      notifications.map((n) => (
                        <div
                          key={n._id}
                          className={cn(
                            "px-4 py-3 text-xs transition-colors",
                            !n.isRead && "bg-blue-50/40"
                          )}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span
                              className={cn(
                                "font-semibold",
                                n.severity === "critical"
                                  ? "text-rose-700"
                                  : n.severity === "warning"
                                  ? "text-amber-700"
                                  : n.severity === "success"
                                  ? "text-emerald-700"
                                  : "text-slate-900"
                              )}
                            >
                              {n.title}
                            </span>
                            {!n.isRead && (
                              <span className="h-2 w-2 rounded-full bg-blue-600 shrink-0" />
                            )}
                          </div>
                          <p className="mt-0.5 text-slate-600">{n.message}</p>
                          <div className="mt-1 text-[10px] text-slate-400">
                            {formatDateTime(n.createdAt)}
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </>
            )}
          </div>
        </header>

        <main className="flex-1 p-4 lg:p-7 max-w-[1480px] w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
}
