import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Agent DevTools",
  description: "Observability + optimization platform for AI agents",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className="dark">
      <body className="min-h-screen bg-bg text-text-primary antialiased">
        {children}
      </body>
    </html>
  );
}
