import type { Metadata } from "next";
import { Navbar } from "@/components/Navbar";
import { ToastProvider } from "@/components/Toast";
import "./globals.css";

export const metadata: Metadata = {
  title: "StockFlow Pro — Stock Transfer Management",
  description:
    "Enterprise warehouse inventory and inter-warehouse stock transfer console",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-[#f8f7f2] text-slate-900">
        <ToastProvider>
          <Navbar />
          <main className="mx-auto w-full max-w-7xl px-4 py-6 sm:px-6 lg:py-8">
            {children}
          </main>
        </ToastProvider>
      </body>
    </html>
  );
}
