import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Stock Transfer Management",
  description: "Backend API for Stock Transfer Management",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
