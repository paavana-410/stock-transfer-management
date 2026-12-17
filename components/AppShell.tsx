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
];

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();

  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [bellOpen, setBellOpen] = useState(false);
  const [bellPinned, setBellPinned] = useState(false);
  const [telemetry, setTelemetry] = useState<SidebarTelemetry>({
    health: null,
    lowStock: [],
  });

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
        setSidebarOpen(false);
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

  const getBadgeCount = (href: string): number | null => {
    if (!telemetry.health) return null;
    if (href === "/warehouses") return telemetry.health.counts.warehouses;
    if (href === "/products") return telemetry.health.counts.products;
    if (href === "/transfers") return telemetry.health.counts.transfers;
    if (href === "/reports") return alertCount > 0 ? alertCount : null;
    return null;
  };

  const renderSidebarContent = (onNavigate?: () => void) => (
    <nav aria-label="Sidebar navigation" className="space-y-1">
      {navItems.map((item) => {
        const active = isItemActive(item.href);
        const count = getBadgeCount(item.href);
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
            {count !== null && (
              <span
                className={`rounded-full px-1.5 py-0.5 text-[11px] font-semibold tabular-nums ${
                  active
                    ? "bg-white/20 text-white"
                    : item.href === "/reports"
                      ? "bg-amber-100 text-amber-800"
                      : "bg-slate-100 text-slate-600"
                }`}
              >
                {count}
              </span>
            )}
          </Link>
        );
      })}
    </nav>
  );

  return (
    <div className="min-h-screen bg-[#f8f7f2] text-slate-900">
      <header className="sticky top-0 z-40 bg-[#0b5da7] text-white shadow-sm print:hidden">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-2.5 sm:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setSidebarOpen((prev) => !prev)}
              aria-expanded={sidebarOpen}
              aria-controls="slide-sidebar"
              aria-label="Toggle navigation menu"
              className="inline-flex cursor-pointer items-center justify-center rounded-md bg-white/10 p-1.5 text-white transition-colors hover:bg-white/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
            >
              <svg
                className="h-5 w-5"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth={2}
                aria-hidden="true"
              >
                {sidebarOpen ? (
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
              <span className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-white p-0.5 shadow-xs ring-1 ring-white/40">
                <Image
                  src="/logo.png"
                  alt="Stock Transfer Management logo"
                  width={32}
                  height={32}
                  className="h-8 w-8 object-contain"
                  priority
                />
              </span>
              <span className="hidden truncate sm:inline">
                Stock Transfer Management
              </span>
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
              className="inline-flex shrink-0 items-center whitespace-nowrap rounded-md bg-amber-400 px-3.5 py-1.5 text-xs font-bold text-slate-950 shadow-xs transition-colors hover:bg-amber-300 sm:text-sm"
            >
              New Transfer
            </Link>
          </div>
        </div>
      </header>

      <div
        className={`fixed inset-0 z-50 print:hidden ${
          sidebarOpen ? "pointer-events-auto" : "pointer-events-none"
        }`}
        aria-hidden={!sidebarOpen}
      >
        <div
          className={`fixed inset-0 bg-slate-900/35 transition-opacity duration-200 ${
            sidebarOpen ? "opacity-100" : "opacity-0"
          }`}
          onClick={() => setSidebarOpen(false)}
        />
        <aside
          id="slide-sidebar"
          className={`fixed left-0 top-0 z-10 flex h-full w-64 max-w-[85vw] flex-col border-r border-slate-200 bg-white p-4 shadow-xl transition-transform duration-200 ease-out ${
            sidebarOpen ? "translate-x-0" : "-translate-x-full"
          }`}
        >
          <div className="mb-4 flex items-center justify-between border-b border-slate-100 pb-3">
            <div className="flex items-center gap-2">
              <Image
                src="/logo.png"
                alt="Stock Transfer Management"
                width={24}
                height={24}
                className="h-6 w-6 object-contain"
              />
              <span className="text-sm font-bold text-slate-900">
                Stock Transfer
              </span>
            </div>
            <button
              type="button"
              onClick={() => setSidebarOpen(false)}
              aria-label="Close navigation menu"
              className="cursor-pointer rounded p-1 text-slate-500 hover:bg-slate-100 hover:text-slate-700"
            >
              ×
            </button>
          </div>
          {renderSidebarContent(() => setSidebarOpen(false))}
        </aside>
      </div>

      <main className="mx-auto w-full max-w-7xl px-4 py-6 sm:px-6 lg:py-7">
        {children}
      </main>
    </div>
  );
}
