import type { Metadata, Viewport } from "next";
import Link from "next/link";
import Script from "next/script";
import "./globals.css";
import Nav from "@/components/Nav";
import SwRegister from "@/components/SwRegister";

export const metadata: Metadata = {
  title: "Mathesis: free software engineering books",
  description: "Browse thousands of free programming and software engineering books, read PDFs and EPUBs, and pick up where you left off.",
  applicationName: "Mathesis",
  appleWebApp: { capable: true, title: "Mathesis", statusBarStyle: "default" },
};

const CF_BEACON_TOKEN = process.env.NEXT_PUBLIC_CF_BEACON_TOKEN;

export const viewport: Viewport = {
  themeColor: "#6366f1",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="flex min-h-full flex-col bg-white text-zinc-900 dark:bg-zinc-950 dark:text-zinc-100">
        <Nav />
        <main className="mx-auto w-full max-w-5xl flex-1 px-4 pb-24 pt-6 md:pb-10">
          {children}
          <footer className="mt-16 border-t border-zinc-200 pt-4 text-xs text-zinc-500 dark:border-zinc-800">
            Catalog from free-programming-books (CC BY 4.0). Books belong to their authors.{" "}
            <Link href="/about" className="underline hover:text-zinc-800 dark:hover:text-zinc-200">
              About, privacy and removal requests
            </Link>
          </footer>
        </main>
        <SwRegister />
        {CF_BEACON_TOKEN && (
          <Script
            src="https://static.cloudflareinsights.com/beacon.min.js"
            data-cf-beacon={JSON.stringify({ token: CF_BEACON_TOKEN, spa: true })}
            strategy="afterInteractive"
          />
        )}
      </body>
    </html>
  );
}
