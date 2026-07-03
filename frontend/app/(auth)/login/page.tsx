"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { api } from "@/lib/api";
import { saveAuth } from "@/lib/auth";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const res = await api.post<{ access_token: string; role: string; name: string; user_id: number }>(
        "/auth/login",
        { email, password },
      );
      saveAuth(res as Parameters<typeof saveAuth>[0]);
      router.push("/dashboard");
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Invalid credentials");
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="min-h-screen flex items-center justify-center bg-slate-950 p-4 relative overflow-hidden animate-in fade-in duration-300">
      {/* Background Glow Blobs */}
      <div className="absolute top-1/4 left-1/4 -translate-x-1/2 -translate-y-1/2 w-80 h-80 bg-teal-500/10 rounded-full blur-[120px] pointer-events-none" />
      <div className="absolute bottom-1/4 right-1/4 translate-x-1/2 translate-y-1/2 w-80 h-80 bg-indigo-500/10 rounded-full blur-[120px] pointer-events-none" />

      <div className="w-full max-w-sm relative z-10">
        <div className="bg-slate-900/40 border border-white/10 shadow-2xl rounded-2xl p-6 md:p-8 backdrop-blur-xl">
          <div className="text-center mb-6">
            <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-teal-600 text-white text-xs font-black shadow-md shadow-teal-500/20 mb-2.5">
              IS
            </span>
            <h1 className="text-lg font-black text-white tracking-tight">Reviewer Login</h1>
            <p className="text-[11px] text-slate-400 mt-0.5">Candidates access via their unique invite link</p>
          </div>

          <form onSubmit={submit} className="space-y-4">
            <div className="space-y-1.5">
              <label className="block text-[10px] font-black uppercase tracking-wider text-slate-400">Email Address</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@company.com"
                className="w-full border border-white/10 rounded-xl px-3.5 py-2 text-sm !text-white focus:outline-none focus:ring-2 focus:ring-teal-500/30 focus:border-teal-500 hover:border-white/20 transition-all !bg-slate-950/30 placeholder:!text-slate-500"
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-[10px] font-black uppercase tracking-wider text-slate-400">Password</label>
              <div className="relative">
                <input
                  type={showPassword ? "text" : "password"}
                  required
                  autoComplete="off"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full border border-white/10 rounded-xl px-3.5 py-2 pr-12 text-sm !text-white focus:outline-none focus:ring-2 focus:ring-teal-500/30 focus:border-teal-500 hover:border-white/20 transition-all !bg-slate-950/30 placeholder:!text-slate-500"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-200 text-[11px] font-bold transition-colors cursor-pointer"
                >
                  {showPassword ? "Hide" : "Show"}
                </button>
              </div>
            </div>

            {error && (
              <p className="rounded-xl bg-rose-950/30 border border-rose-900/50 px-3.5 py-2 text-xs text-rose-300 leading-relaxed font-semibold">
                ⚠ {error}
              </p>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full py-2.5 bg-gradient-to-r from-teal-600 to-teal-700 hover:from-teal-700 hover:to-teal-800 text-white rounded-xl text-sm font-bold shadow-md shadow-teal-500/10 hover:shadow-teal-500/20 active:scale-[0.98] transition-all disabled:opacity-40 cursor-pointer"
            >
              {loading ? "Signing in…" : "Sign in"}
            </button>
          </form>

          <p className="text-center text-xs text-slate-400 mt-5 font-medium">
            Need a reviewer account?{" "}
            <Link href="/register" className="text-teal-400 hover:text-teal-300 font-bold transition-colors">Register here</Link>
          </p>
        </div>
      </div>
    </main>
  );
}
