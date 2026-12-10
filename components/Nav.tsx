"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

const ITEMS = [
  { href: "/", label: "Home", icon: "⌂" },
  { href: "/browse", label: "Browse", icon: "⌕" },
  { href: "/topics", label: "Topics", icon: "▦" },
  { href: "/library", label: "My files", icon: "▤" },
];

export default function Nav() {
  const path = usePathname();
  if (path.startsWith("/read/")) return null;
  const active = (href: string) => (href === "/" ? path === "/" : path.startsWith(href));
  return (
    <>
      <header className="sticky top-0 z-30 hidden border-b border-zinc-200 bg-white/80 backdrop-blur md:block dark:border-zinc-800 dark:bg-zinc-950/80">
        <nav className="mx-auto flex max-w-5xl items-center gap-6 px-4 py-3">
          <Link href="/" className="text-lg font-bold tracking-tight">
            Mathesis
          </Link>
          {ITEMS.map((i) => (
            <Link
              key={i.href}
              href={i.href}
              className={`text-sm font-medium ${active(i.href) ? "text-indigo-600 dark:text-indigo-400" : "text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100"}`}
            >
              {i.label}
            </Link>
          ))}
        </nav>
      </header>
      <nav className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-4 border-t border-zinc-200 bg-white/90 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden dark:border-zinc-800 dark:bg-zinc-950/90">
        {ITEMS.map((i) => (
          <Link
            key={i.href}
            href={i.href}
            className={`flex flex-col items-center gap-0.5 py-2 text-[11px] font-medium ${active(i.href) ? "text-indigo-600 dark:text-indigo-400" : "text-zinc-500"}`}
          >
            <span className="text-lg leading-none">{i.icon}</span>
            {i.label}
          </Link>
        ))}
      </nav>
    </>
  );
}
