"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import {
  GridIcon,
  MailIcon,
  ReceiptIcon,
  ShieldIcon,
  UsersIcon,
} from "@/components/icons";

interface AdminNavItem {
  href: string;
  label: string;
  icon: typeof GridIcon;
  exact?: boolean;
}

const ADMIN_NAV_ITEMS: AdminNavItem[] = [
  { href: "/dashboard/admin", label: "Overview", icon: GridIcon, exact: true },
  { href: "/dashboard/admin/users", label: "Users", icon: UsersIcon },
  { href: "/dashboard/admin/plans", label: "Plans & Billing", icon: ReceiptIcon },
  { href: "/dashboard/admin/messages", label: "Messages", icon: MailIcon },
];

function isTabActive(item: AdminNavItem, pathname: string): boolean {
  if (item.exact) return pathname === item.href;
  return pathname === item.href || pathname.startsWith(`${item.href}/`);
}

export function AdminShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-4 rounded-[28px] border-[1.5px] border-[var(--line)] bg-white p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[var(--tint)] text-[var(--primary)]">
              <ShieldIcon className="h-5 w-5" />
            </span>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="font-display m-0 text-xl font-extrabold tracking-[-0.03em] sm:text-2xl">
                  Admin Panel
                </h1>
                <span className="rounded-full bg-[var(--tint)] px-2.5 py-0.5 text-[11px] font-bold text-[var(--primary)]">
                  Workspace
                </span>
              </div>
              <p className="m-0 text-xs text-[var(--muted)] sm:text-sm">
                Manage users, subscription plans, support messages, and app-wide settings.
              </p>
            </div>
          </div>
        </div>

        <nav
          aria-label="Admin sections"
          className="flex flex-wrap items-center gap-1.5 border-t border-[var(--line)] pt-3.5"
        >
          {ADMIN_NAV_ITEMS.map((item) => {
            const active = isTabActive(item, pathname);
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`inline-flex min-h-9 items-center gap-2 rounded-full px-4 py-1.5 text-xs font-bold transition-colors sm:text-sm ${active
                  ? "bg-[var(--primary)] text-white shadow-sm"
                  : "bg-[var(--bg)] text-[var(--muted)] hover:bg-[var(--tint)] hover:text-[var(--ink)]"
                  }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                {item.label}
              </Link>
            );
          })}
        </nav>
      </div>

      {children}
    </div>
  );
}
