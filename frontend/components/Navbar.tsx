"use client";

import { useState } from "react";
import { useRouter, usePathname } from "next/navigation";
import Link from "next/link";
import { clearAuth, getAuth, type AuthUser } from "@/lib/auth";

const reviewerLinks = [
  { href: "/dashboard", label: "Dashboard" },
  { href: "/dashboard/interviews", label: "Interviews" },
];

export default function Navbar() {
  const router = useRouter();
  const pathname = usePathname();
  const [auth] = useState<AuthUser | null>(() => getAuth());

  const logout = () => {
    clearAuth();
    router.push("/login");
  };

  const links = auth?.role === "reviewer" ? reviewerLinks : [];

  return (
    <header className="sticky top-0 z-40 bg-white/80 backdrop-blur-md border-b border-slate-100 px-8 flex items-center justify-between h-16 shadow-[0_1px_3px_rgba(0,0,0,0.01)]">
      <div className="flex min-w-0 items-center gap-8">
        <Link
          href="/dashboard"
          className="flex items-center gap-2.5 group transition-colors"
        >
          <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-tr from-teal-600 to-emerald-500 text-white shadow-md shadow-teal-500/10 group-hover:scale-105 transition-transform duration-200">
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="3.5">
              <path strokeLinecap="round" strokeLinejoin="round" d="M8 9l3 3-3 3m5 0h3" />
            </svg>
          </div>
          <span className="font-black text-sm text-slate-900 tracking-tight">
            Interview<span className="text-teal-600 font-semibold ml-0.5">Screen</span>
          </span>
        </Link>

        <nav className="flex items-center gap-1.5 border-l border-slate-200/50 pl-6 h-6">
          {links.map((link) => {
            const isActive = pathname === link.href || (link.href !== "/dashboard" && pathname.startsWith(link.href));
            return (
              <Link
                key={link.href}
                href={link.href}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all duration-200 whitespace-nowrap ${
                  isActive
                    ? "bg-teal-50/80 text-teal-800 border border-teal-100/50"
                    : "text-slate-500 hover:text-slate-900 hover:bg-slate-100/60"
                }`}
              >
                {link.label}
              </Link>
            );
          })}
        </nav>
      </div>

      <div className="flex items-center gap-4">
        {auth && (
          <div className="flex items-center gap-2 bg-slate-50 border border-slate-200/40 rounded-xl px-3 py-1.5">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse shrink-0" />
            <span className="hidden text-left text-[11px] sm:block">
              <span className="block font-bold text-slate-800 leading-none">{auth.name}</span>
            </span>
          </div>
        )}
        <button
          onClick={logout}
          className="inline-flex items-center justify-center px-3 py-1.5 text-xs font-bold text-slate-500 hover:text-rose-600 hover:bg-rose-50/60 rounded-xl transition-all duration-200"
        >
          Log out
        </button>
      </div>
    </header>
  );
}

