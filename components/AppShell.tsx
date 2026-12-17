"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { apiClient } from "@/lib/api-client";
import { STOCK_DATA_UPDATED_EVENT } from "@/lib/events";
import type { HealthStatusDto } from "@/types";

const LOW_STOCK_THRESHOLD = 20;

interface LowStockNotice {
  warehouseId: string;
  warehouseName: string;
  productId: string;
  productName: string;
  sku: string;
  quantity: number;
}

interface SidebarTelemetry {
  health: HealthStatusDto | null;
  lowStock: LowStockNotice[];
}

interface NavItem {
  href: string;
  label: string;
  shortcut: string;
  keyCode: string;
  icon: ReactNode;
}

const navItems: NavItem[] = [
  {
    href: "/",
    label: "Dashboard",
    shortcut: "Alt+1",
    keyCode: "1",
    icon: (
      <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} aria-hidden="true">
        <path strokeLinecap="round" strokeLinejoin="round" d="M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6" />
      </svg>
    ),
  },
  {
    href: "/warehouses",
    label: "Warehouses",
    shortcut: "Alt+2",
    keyCode: "2",
    icon: (
      <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} aria-hidden="true">
        <path strokeLinecap="round" strokeLinejoin="round" d="M3 21h18M5 21V7l7-4 7 4v14M9 21v-6h6v6" />
      </svg>
    ),
  },
  {
    href: "/products",
    label: "Products",
    shortcut: "Alt+3",
    keyCode: "3",
    icon: (
      <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} aria-hidden="true">
        <path strokeLinecap="round" strokeLinejoin="round" d="M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10" />
      </svg>
    ),
  },
  {
    href: "/transfers",
    label: "Transfers",
    shortcut: "Alt+4",
    keyCode: "4",
    icon: (
      <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} aria-hidden="true">
        <path strokeLinecap="round" strokeLinejoin="round" d="M8 7h12m0 0l-4-4m4 4l-4 4m0 6H4m0 0l4 4m-4-4l4-4" />
      </svg>
    ),
  },
  {
    href: "/reports",
    label: "Reports",
    shortcut: "Alt+5",
    keyCode: "5",
    icon: (
      <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} aria-hidden="true">
        <path strokeLinecap="round" strokeLinejoin="round" d="M9 17v-2m3 2v-4m3 4v-6m2 10H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
      </svg>
    ),
  },
  {
    href: "/docs",
    label: "Documentation",
    shortcut: "Alt+6",
    keyCode: "6",
    icon: (
      <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} aria-hidden="true">
        <path strokeLinecap="round" strokeLinejoin="round" d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253" />
      </svg>
    ),
  },
];

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();

  const [mobileOpen, setMobileOpen] = useState(false);
  const [bellOpen, setBellOpen] = useState(false);
  const [bellPinned, setBellPinned] = useState(false);
  const [telemetry, setTelemetry] = useState<SidebarTelemetry>({
    health: null,
    lowStock: [],
  });
  const [loadingTelemetry, setLoadingTelemetry] = useState(true);

  const bellWrapperRef = useRef<HTMLDivElement | null>(null);
  const hoverCloseTimerRef = useRef<number | null>(null);

  const loadTelemetry = useCallback(async () => {
    try {
      const [health, warehouses] = await Promise.all([
        apiClient.getHealth(),
        apiClient.listWarehouses(),
      ]);
      const details = await Promise.all(
        warehouses.map((w) => apiClient.getWarehouse(w.id))
      );
      const lowStock: LowStockNotice[] = details.flatMap((warehouse) =>
        warehouse.stocks
          .filter((s) => s.quantity <= LOW_STOCK_THRESHOLD)
          .map((s) => ({
            warehouseId: warehouse.id,
            warehouseName: warehouse.name,
            productId: s.productId,
            productName: s.product.name,
            sku: s.product.sku,
            quantity: s.quantity,
          }))
      );
      setTelemetry({ health, lowStock });
    } catch {
      // Keep previous telemetry on transient failure; individual pages handle errors
    } finally {
      setLoadingTelemetry(false);
    }
  }, []);

  useEffect(() => {
    void loadTelemetry();
  }, [loadTelemetry, pathname]);

  useEffect(() => {
    const handleUpdate = () => {
      void loadTelemetry();
    };
    window.addEventListener(STOCK_DATA_UPDATED_EVENT, handleUpdate);
    return () =>
      window.removeEventListener(STOCK_DATA_UPDATED_EVENT, handleUpdate);
  }, [loadTelemetry]);

  useEffect(() => {
    const handleDocumentClick = (event: MouseEvent) => {
      if (
        bellWrapperRef.current &&
        !bellWrapperRef.current.contains(event.target as Node)
      ) {
        setBellOpen(false);
        setBellPinned(false);
      }
    };

    document.addEventListener("mousedown", handleDocumentClick);
    return () => document.removeEventListener("mousedown", handleDocumentClick);
  }, []);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setBellOpen(false);
        setBellPinned(false);
        setMobileOpen(false);
        return;
      }

      if (!event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) {
        return;
      }

      const target = event.target as HTMLElement | null;
      const tag = target?.tagName;
      if (
        tag === "INPUT" ||
        tag === "TEXTAREA" ||
        tag === "SELECT" ||
        target?.isContentEditable
      ) {
        return;
      }

      const key = event.key.toLowerCase();
      if (key === "n") {
        event.preventDefault();
        router.push("/transfers/new");
        return;
      }

      const matched = navItems.find((item) => item.keyCode === key);
      if (matched) {
        event.preventDefault();
        router.push(matched.href);
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [router]);

  const isItemActive = (href: string) => {
    if (href === "/") return pathname === "/";
    if (href === "/transfers" && pathname === "/transfers/new") return false;
    return pathname === href || pathname.startsWith(`${href}/`);
  };

  const openBellOnHover = () => {
    if (hoverCloseTimerRef.current !== null) {
      window.clearTimeout(hoverCloseTimerRef.current);
      hoverCloseTimerRef.current = null;
    }
    setBellOpen(true);
  };

  const closeBellOnLeave = () => {
    if (bellPinned) return;
    hoverCloseTimerRef.current = window.setTimeout(() => {
      setBellOpen(false);
    }, 180);
  };

  const toggleBellClick = () => {
    if (bellOpen && bellPinned) {
      setBellPinned(false);
      setBellOpen(false);
    } else {
      setBellPinned(true);
      setBellOpen(true);
    }
  };

  const alertCount = telemetry.lowStock.length;

  const renderSidebarContent = (onNavigate?: () => void) => (
    <div className="flex h-full flex-col justify-between gap-6">
      <div className="space-y-6">
        <div>
          <p className="px-2.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            Navigation
          </p>
          <nav aria-label="Sidebar navigation" className="mt-2 space-y-1">
            {navItems.map((item) => {
              const active = isItemActive(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={onNavigate}
                  className={`flex items-center justify-between rounded-md px-2.5 py-2 text-sm font-medium transition-colors ${
                    active
                      ? "bg-[#0b5da7] text-white shadow-xs"
                      : "text-slate-700 hover:bg-slate-100 hover:text-slate-900"
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    {item.icon}
                    <span>{item.label}</span>
                  </span>
                  <kbd
                    className={`hidden rounded px-1.5 py-0.5 font-mono text-[10px] sm:inline-block ${
                      active
                        ? "bg-white/20 text-white"
                        : "bg-slate-100 text-slate-500"
                    }`}
                  >
                    {item.shortcut}
                  </kbd>
                </Link>
              );
            })}
          </nav>
        </div>

        <div className="border-t border-slate-200 pt-4">
          <div className="flex items-center justify-between px-2.5">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Live Status
            </p>
            <button
              type="button"
              onClick={() => void loadTelemetry()}
              title="Refresh sidebar status"
              aria-label="Refresh sidebar status"
              className="cursor-pointer rounded px-1.5 py-0.5 text-[11px] font-medium text-[#0b5da7] hover:bg-blue-50"
            >
              Refresh
            </button>
          </div>

          <div className="mt-2.5 space-y-1.5 px-1">
            <div className="flex items-center justify-between rounded-md bg-slate-50 px-2.5 py-2 text-xs">
              <span className="text-slate-600">Database</span>
              {loadingTelemetry ? (
                <span className="text-slate-400">Checking...</span>
              ) : telemetry.health ? (
                <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-700">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                  {telemetry.health.dbLatencyMs} ms
                </span>
              ) : (
                <span className="font-semibold text-amber-700">Unknown</span>
              )}
            </div>

            <Link
              href="/transfers?status=PENDING"
              onClick={onNavigate}
              className="flex items-center justify-between rounded-md px-2.5 py-2 text-xs text-slate-700 transition-colors hover:bg-slate-100"
            >
              <span>Pending Transfers</span>
              <span className="rounded-full bg-slate-200 px-2 py-0.5 font-semibold text-slate-800">
                {telemetry.health?.counts.pendingTransfers ?? "—"}
              </span>
            </Link>

            <Link
              href="/transfers?status=IN_TRANSIT"
              onClick={onNavigate}
              className="flex items-center justify-between rounded-md px-2.5 py-2 text-xs text-slate-700 transition-colors hover:bg-slate-100"
            >
              <span>In-Transit</span>
              <span className="rounded-full bg-blue-100 px-2 py-0.5 font-semibold text-[#0b5da7]">
                {telemetry.health?.counts.inTransitTransfers ?? "—"}
              </span>
            </Link>

            <Link
              href="/reports"
              onClick={onNavigate}
              className="flex items-center justify-between rounded-md px-2.5 py-2 text-xs text-slate-700 transition-colors hover:bg-slate-100"
            >
              <span>Low Stock Items</span>
              <span
                className={`rounded-full px-2 py-0.5 font-semibold ${
                  alertCount > 0
                    ? "bg-amber-100 text-amber-800"
                    : "bg-emerald-100 text-emerald-800"
                }`}
              >
                {loadingTelemetry ? "—" : alertCount}
              </span>
            </Link>
          </div>
        </div>
      </div>

      <div className="border-t border-slate-200 pt-4">
        <p className="px-2.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
          Quick Shortcuts
        </p>
        <div className="mt-2 space-y-1.5 px-1">
          <Link
            href="/transfers/new"
            onClick={onNavigate}
            className="flex items-center justify-between rounded-md bg-amber-50 px-2.5 py-2 text-xs font-semibold text-amber-950 ring-1 ring-amber-200 transition-colors hover:bg-amber-100"
          >
            <span>New Transfer</span>
            <kbd className="rounded bg-white px-1.5 py-0.5 font-mono text-[10px] text-amber-900">
              Alt+N
            </kbd>
          </Link>
          <Link
            href="/reports"
            onClick={onNavigate}
            className="flex items-center justify-between rounded-md px-2.5 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100"
          >
            <span>Export Reports</span>
            <kbd className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] text-slate-500">
              Alt+5
            </kbd>
          </Link>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#f8f7f2] text-slate-900">
      <header className="sticky top-0 z-40 bg-[#0b5da7] text-white shadow-sm print:hidden">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-2.5 sm:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen((prev) => !prev)}
              aria-expanded={mobileOpen}
              aria-label="Toggle sidebar navigation"
              className="inline-flex cursor-pointer items-center justify-center rounded-md p-1.5 text-blue-100 hover:bg-white/10 hover:text-white lg:hidden"
            >
              <svg
                className="h-5 w-5"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth={2}
                aria-hidden="true"
              >
                {mobileOpen ? (
                  <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                ) : (
                  <path strokeLinecap="round" strokeLinejoin="round" d="M4 6h16M4 12h16M4 18h16" />
                )}
              </svg>
            </button>

            <Link
              href="/"
              className="flex items-center gap-2.5 text-base font-bold tracking-tight text-white"
            >
              <span className="flex h-9 w-9 items-center justify-center overflow-hidden rounded-lg bg-white p-0.5 shadow-xs ring-1 ring-white/40">
                <Image
                  src="/logo.png"
                  alt="Stock Transfer Management logo"
                  width={32}
                  height={32}
                  className="h-8 w-8 object-contain"
                  priority
                />
              </span>
              <span className="truncate">Stock Transfer Management</span>
            </Link>
          </div>

          <div className="flex items-center gap-2.5">
            <div
              ref={bellWrapperRef}
              onMouseEnter={openBellOnHover}
              onMouseLeave={closeBellOnLeave}
              className="relative"
            >
              <button
                type="button"
                onClick={toggleBellClick}
                aria-expanded={bellOpen}
                aria-haspopup="true"
                aria-label={`Stock alerts (${alertCount})`}
                className="relative flex h-9 w-9 cursor-pointer items-center justify-center rounded-md bg-white/10 text-white transition-colors hover:bg-white/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
              >
                <svg
                  className="h-5 w-5"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth={2}
                  aria-hidden="true"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9"
                  />
                </svg>
                {alertCount > 0 && (
                  <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-amber-400 px-1 text-[10px] font-bold text-slate-950 ring-2 ring-[#0b5da7]">
                    {alertCount}
                  </span>
                )}
              </button>

              {bellOpen && (
                <div
                  role="region"
                  aria-label="Low stock notifications"
                  className="absolute right-0 mt-2 w-80 rounded-lg border border-slate-200 bg-white text-slate-900 shadow-xl sm:w-96"
                >
                  <div className="flex items-center justify-between border-b border-slate-100 px-4 py-2.5">
                    <div>
                      <p className="text-xs font-bold uppercase tracking-wide text-slate-700">
                        Low Stock Notices
                      </p>
                      <p className="text-[11px] text-slate-500">
                        Threshold: ≤ {LOW_STOCK_THRESHOLD} units
                      </p>
                    </div>
                    <span
                      className={`rounded-full px-2 py-0.5 text-xs font-semibold ${
                        alertCount > 0
                          ? "bg-amber-100 text-amber-800"
                          : "bg-emerald-100 text-emerald-800"
                      }`}
                    >
                      {alertCount} {alertCount === 1 ? "issue" : "issues"}
                    </span>
                  </div>

                  <div className="max-h-72 divide-y divide-slate-100 overflow-y-auto">
                    {alertCount === 0 ? (
                      <div className="px-4 py-5 text-center text-xs text-slate-500">
                        All warehouse inventory levels are above{" "}
                        {LOW_STOCK_THRESHOLD} units.
                      </div>
                    ) : (
                      telemetry.lowStock.map((item) => (
                        <div
                          key={`${item.warehouseId}-${item.productId}`}
                          className="flex items-center justify-between gap-3 px-4 py-2.5 hover:bg-slate-50"
                        >
                          <div className="min-w-0">
                            <p className="truncate text-xs font-semibold text-slate-900">
                              {item.productName}
                            </p>
                            <p className="truncate text-[11px] text-slate-500">
                              {item.warehouseName} ·{" "}
                              <span className="font-semibold text-amber-700">
                                {item.quantity} left
                              </span>
                            </p>
                          </div>
                          <Link
                            href={`/transfers/new?to=${encodeURIComponent(item.warehouseId)}&product=${encodeURIComponent(item.productId)}`}
                            onClick={() => {
                              setBellOpen(false);
                              setBellPinned(false);
                            }}
                            className="shrink-0 rounded-md bg-amber-400 px-2.5 py-1 text-[11px] font-bold text-slate-950 hover:bg-amber-300"
                          >
                            Restock
                          </Link>
                        </div>
                      ))
                    )}
                  </div>

                  <div className="flex items-center justify-between border-t border-slate-100 bg-slate-50 px-4 py-2 text-xs">
                    <Link
                      href="/reports"
                      onClick={() => {
                        setBellOpen(false);
                        setBellPinned(false);
                      }}
                      className="font-semibold text-[#0b5da7] hover:underline"
                    >
                      Open Reports
                    </Link>
                    <button
                      type="button"
                      onClick={() => {
                        setBellOpen(false);
                        setBellPinned(false);
                      }}
                      className="cursor-pointer text-slate-500 hover:text-slate-700"
                    >
                      Close
                    </button>
                  </div>
                </div>
              )}
            </div>

            <Link
              href="/transfers/new"
              className="inline-flex items-center rounded-md bg-amber-400 px-3.5 py-1.5 text-xs font-bold text-slate-950 shadow-xs transition-colors hover:bg-amber-300 sm:text-sm"
            >
              New Transfer
            </Link>
          </div>
        </div>
      </header>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden print:hidden">
          <div
            aria-hidden="true"
            className="fixed inset-0 bg-slate-900/50"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative z-10 flex w-72 max-w-[85vw] flex-col bg-white p-4 shadow-xl">
            <div className="mb-4 flex items-center justify-between border-b border-slate-100 pb-3">
              <span className="text-sm font-bold text-slate-900">Menu</span>
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                aria-label="Close navigation menu"
                className="rounded p-1 text-slate-500 hover:bg-slate-100"
              >
                ×
              </button>
            </div>
            {renderSidebarContent(() => setMobileOpen(false))}
          </aside>
        </div>
      )}

      <div className="mx-auto flex w-full max-w-7xl gap-6 px-4 py-6 sm:px-6 lg:py-7">
        <aside className="hidden w-64 shrink-0 print:hidden lg:block">
          <div className="sticky top-20 rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
            {renderSidebarContent()}
          </div>
        </aside>

        <main className="min-w-0 flex-1">{children}</main>
      </div>
    </div>
  );
}
