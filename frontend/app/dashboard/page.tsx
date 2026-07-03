"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { api } from "@/lib/api";
import type { Evaluation, Session } from "@/lib/types";
import { FiZap } from "react-icons/fi";

function CopyLinkButton({ url }: { url: string }) {
  const [copied, setCopied] = useState(false);

  const copy = async (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    await navigator.clipboard.writeText(url);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <button
      onClick={copy}
      title="Copy invite link"
      className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-bold border transition-all duration-200 shadow-sm ${
        copied
          ? "border-emerald-200 text-emerald-700 bg-emerald-50"
          : "border-slate-200 text-slate-500 bg-white hover:text-teal-700 hover:border-teal-300 hover:bg-teal-50/40"
      }`}
    >
      {copied ? "✓ Copied" : (
        <>
          <svg className="w-3.5 h-3.5 shrink-0 text-slate-400 group-hover:text-teal-600 transition-colors" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.5">
            <path strokeLinecap="round" strokeLinejoin="round" d="M8 5H6a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2v-1M8 5a2 2 0 002 2h2a2 2 0 002-2M8 5a2 2 0 012-2h2a2 2 0 012 2m0 0h2a2 2 0 012 2v3m2 4H10m0 0l3-3m-3 3l3 3" />
          </svg>
          Link
        </>
      )}
    </button>
  );
}

function RegenerateLinkButton({ sessionId, onRegenerated }: { sessionId: number; onRegenerated: (newUrl: string, newExpiry: string) => void }) {
  const [state, setState] = useState<"idle" | "loading" | "done">("idle");

  const regenerate = async (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setState("loading");
    try {
      const updated = await api.post<{ invite_url?: string | null; invite_expires_at?: string | null }>(
        `/sessions/${sessionId}/regenerate-invite`,
      );
      if (updated.invite_url) {
        onRegenerated(updated.invite_url, updated.invite_expires_at ?? "");
      }
      setState("done");
      setTimeout(() => setState("idle"), 2500);
    } catch {
      setState("idle");
    }
  };

  return (
    <button
      onClick={regenerate}
      disabled={state === "loading"}
      title="Regenerate invite link"
      className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-bold border border-slate-200 text-slate-500 bg-white hover:text-amber-700 hover:border-amber-300 hover:bg-amber-50/40 disabled:opacity-40 transition-all duration-200 shadow-sm"
    >
      {state === "loading" ? (
        <span className="h-3.5 w-3.5 rounded-full border-2 border-slate-300 border-t-slate-600 animate-spin" />
      ) : state === "done" ? (
        "✓ Renewed"
      ) : (
        <>
          <svg className="w-3.5 h-3.5 shrink-0 text-slate-400 group-hover:text-amber-600 transition-colors" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.5">
            <path strokeLinecap="round" strokeLinejoin="round" d="M4 4v5h.582m15.356 2A8.001 8.001 0 1121.21 7.89M9 11l3-3m-3 3l-3-3" />
          </svg>
          Renew
        </>
      )}
    </button>
  );
}
import FitBadge from "@/components/dashboard/FitBadge";
import AssignModal from "@/components/dashboard/AssignModal";

interface SessionWithFit extends Session {
  overall_fit?: string | null;
  avg_score?: number | null;
  invite_url?: string | null;
  invite_expires_at?: string | null;
}

type FilterTab = "all" | Session["status"];
type SortDir = "desc" | "asc" | "none";

const statusPill: Record<Session["status"], string> = {
  pending: "bg-slate-100 text-slate-600 border border-slate-200/60",
  in_progress: "bg-indigo-50 text-indigo-700 border border-indigo-200/60",
  completed: "bg-emerald-50 text-emerald-700 border border-emerald-200/60",
};

const statusLabel: Record<Session["status"], string> = {
  pending: "Pending",
  in_progress: "In Progress",
  completed: "Completed",
};

const tabs: { key: FilterTab; label: string }[] = [
  { key: "all", label: "All" },
  { key: "pending", label: "Pending" },
  { key: "in_progress", label: "In Progress" },
  { key: "completed", label: "Completed" },
];

function ScoreChip({ score }: { score: number | null | undefined }) {
  if (score == null) return <span className="text-slate-300 text-xs font-semibold">—</span>;
  const style = score >= 8
    ? "text-emerald-700 bg-emerald-50 border-emerald-200/60"
    : score >= 6
    ? "text-amber-700 bg-amber-50 border-amber-200/60"
    : "text-rose-700 bg-rose-50 border-rose-200/60";
  return (
    <span className={`inline-flex items-center px-2.5 py-1 rounded-lg text-xs font-extrabold border shadow-sm ${style}`}>
      {score.toFixed(1)}
    </span>
  );
}

export default function DashboardPage() {
  const [sessions, setSessions] = useState<SessionWithFit[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [showAssign, setShowAssign] = useState(false);
  const [activeTab, setActiveTab] = useState<FilterTab>("all");
  const [fitFilter, setFitFilter] = useState<string>("all");
  const [minScore, setMinScore] = useState<number | null>(null);
  const [sortDir, setSortDir] = useState<SortDir>("none");
  const [roleFilter, setRoleFilter] = useState<string>("all");

  const loadSessions = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const list = await api.get<Session[]>("/sessions");
      const enriched = await Promise.all(
        list.map(async (session) => {
          if (session.status !== "completed") return { ...session, overall_fit: null, avg_score: null };
          try {
            const evals = await api.get<Evaluation[]>(`/evaluations/${session.id}`);
            const overall = evals.find((e) => e.question_id === null);
            const perQ = evals.filter((e) => e.question_id !== null && e.score != null);
            const avg = perQ.length > 0
              ? perQ.reduce((s, e) => s + (e.score ?? 0), 0) / perQ.length
              : null;
            return { ...session, overall_fit: overall?.overall_fit ?? null, avg_score: avg };
          } catch {
            return { ...session, overall_fit: null, avg_score: null };
          }
        }),
      );
      setSessions(enriched);
    } catch (err) {
      setSessions([]);
      setError(err instanceof Error ? err.message : "Failed to load sessions.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    loadSessions();
  }, [loadSessions]);

  const showFitFilter = activeTab === "all" || activeTab === "completed";
  const completedSessions = sessions.filter((s) => s.status === "completed");
  const uniqueRoles = Array.from(new Set(sessions.map((s) => s.interview_title))).sort();

  // filter
  let visible = activeTab === "all" ? sessions : sessions.filter((s) => s.status === activeTab);
  if (roleFilter !== "all") {
    visible = visible.filter((s) => s.interview_title === roleFilter);
  }
  if (showFitFilter && fitFilter !== "all") {
    visible = fitFilter === "pending_eval"
      ? visible.filter((s) => s.status === "completed" && !s.overall_fit)
      : visible.filter((s) => s.overall_fit === fitFilter);
  }
  if (minScore !== null) {
    visible = visible.filter((s) => s.avg_score != null && s.avg_score >= minScore);
  }

  // sort
  const sorted = sortDir === "none" ? visible : [...visible].sort((a, b) => {
    const sa = a.avg_score ?? -1;
    const sb = b.avg_score ?? -1;
    return sortDir === "desc" ? sb - sa : sa - sb;
  });

  const fitCounts = {
    all: completedSessions.length,
    strong: completedSessions.filter((s) => s.overall_fit === "strong").length,
    maybe: completedSessions.filter((s) => s.overall_fit === "maybe").length,
    not_a_fit: completedSessions.filter((s) => s.overall_fit === "not_a_fit").length,
    pending_eval: completedSessions.filter((s) => !s.overall_fit).length,
  };

  const toggleSort = () => setSortDir((d) => d === "none" ? "desc" : d === "desc" ? "asc" : "none");
  const sortIcon = sortDir === "desc" ? " ↓" : sortDir === "asc" ? " ↑" : " ↕";

  return (
    <main className="p-8 md:p-12 flex-1">
      {showAssign && <AssignModal onClose={() => setShowAssign(false)} onAssigned={loadSessions} />}

      <div className="max-w-6xl mx-auto w-full space-y-8">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-black text-slate-900 tracking-tight">Reviewer Dashboard</h1>
            <p className="text-sm text-slate-500 mt-1">Review candidate interview results, alignment reports, and assign new sessions.</p>
          </div>
          <button
            onClick={() => setShowAssign(true)}
            className="flex items-center justify-center gap-2 px-5 py-2.5 bg-gradient-to-r from-teal-600 to-teal-700 hover:from-teal-700 hover:to-teal-800 text-white rounded-xl text-sm font-semibold shadow-lg shadow-teal-500/10 hover:shadow-teal-500/20 active:scale-[0.98] transition-all duration-200 shrink-0"
          >
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.5">
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" />
            </svg>
            Assign Interview
          </button>
        </div>

        {/* Status filter tabs */}
        <div className="flex items-center gap-1.5">
          {tabs.map((tab) => {
            const count = tab.key === "all" ? sessions.length : sessions.filter((s) => s.status === tab.key).length;
            const active = activeTab === tab.key;
            return (
              <button
                key={tab.key}
                onClick={() => { setActiveTab(tab.key); setFitFilter("all"); setMinScore(null); setSortDir("none"); setRoleFilter("all"); }}
                className={`px-4 py-1.5 rounded-full text-sm font-medium transition-colors ${
                  active
                    ? "bg-slate-900 text-white"
                    : "text-slate-500 hover:text-slate-800 hover:bg-slate-100"
                }`}
              >
                {tab.label}
                <span className={`ml-1.5 text-xs ${active ? "text-slate-300" : "text-slate-400"}`}>
                  {count}
                </span>
              </button>
            );
          })}
        </div>

        {/* Role & Filter Box */}
        {(uniqueRoles.length > 1 || (showFitFilter && completedSessions.length > 0)) && (
          <div className="bg-white rounded-2xl border border-slate-100 p-5 space-y-4 shadow-[0_1px_3px_rgba(0,0,0,0.01)]">
            {/* Role filter */}
            {uniqueRoles.length > 1 && (
              <div className="flex items-center gap-3 flex-wrap">
                <span className="text-xs font-bold text-slate-400 uppercase tracking-wider w-12 shrink-0">Role:</span>
                <button
                  onClick={() => setRoleFilter("all")}
                  className={`px-3 py-1 rounded-lg text-xs font-bold border transition-all ${
                    roleFilter === "all"
                      ? "bg-slate-950 text-white border-slate-950"
                      : "border-slate-200 text-slate-600 hover:bg-slate-50 hover:border-slate-300"
                  }`}
                >
                  All <span className="opacity-60 font-semibold ml-0.5">{sessions.length}</span>
                </button>
                {uniqueRoles.map((role) => {
                  const count = sessions.filter((s) => s.interview_title === role).length;
                  const active = roleFilter === role;
                  return (
                    <button
                      key={role}
                      onClick={() => setRoleFilter(role)}
                      className={`px-3 py-1 rounded-lg text-xs font-bold border transition-all ${
                        active
                          ? "bg-teal-600 text-white border-teal-600 shadow-sm"
                          : "border-slate-200 text-slate-600 hover:bg-slate-50 hover:border-slate-300"
                      }`}
                    >
                      {role} <span className="opacity-60 font-semibold ml-0.5">{count}</span>
                    </button>
                  );
                })}
              </div>
            )}

            {/* Sub-filters row */}
            {showFitFilter && completedSessions.length > 0 && (
              <div className="flex flex-col md:flex-row md:items-center gap-4 md:gap-8 pt-1">
                {/* Fit filter */}
                <div className="flex items-center gap-3 flex-wrap">
                  <span className="text-xs font-bold text-slate-400 uppercase tracking-wider w-12 shrink-0">Fit:</span>
                  {[
                    { key: "all", label: "All" },
                    { key: "strong", label: "✓ Strong" },
                    { key: "maybe", label: "Maybe" },
                    { key: "not_a_fit", label: "Not a Fit" },
                    { key: "pending_eval", label: "Pending" },
                  ].map(({ key, label }) => {
                    const active = fitFilter === key;
                    const colourMap: Record<string, string> = {
                      strong: active ? "bg-emerald-600 text-white border-emerald-600 shadow-sm" : "border-emerald-200 text-emerald-700 bg-emerald-50/50 hover:bg-emerald-50",
                      maybe: active ? "bg-amber-500 text-white border-amber-500 shadow-sm" : "border-amber-200 text-amber-700 bg-amber-50/50 hover:bg-amber-50",
                      not_a_fit: active ? "bg-rose-500 text-white border-rose-500 shadow-sm" : "border-rose-200 text-rose-700 bg-rose-50/50 hover:bg-rose-50",
                      pending_eval: active ? "bg-slate-600 text-white border-slate-600 shadow-sm" : "border-slate-200 text-slate-600 bg-slate-50/50 hover:bg-slate-100",
                      all: active ? "bg-slate-950 text-white border-slate-950 shadow-sm" : "border-slate-200 text-slate-600 bg-slate-50/50 hover:bg-slate-100",
                    };
                    return (
                      <button
                        key={key}
                        onClick={() => setFitFilter(key)}
                        className={`px-3 py-1 rounded-lg text-xs font-bold border transition-all ${colourMap[key]}`}
                      >
                        {label}
                        <span className="ml-1 opacity-60 font-semibold">{fitCounts[key as keyof typeof fitCounts]}</span>
                      </button>
                    );
                  })}
                </div>

                <div className="hidden md:block h-5 w-px bg-slate-200/80" />

                {/* Score filter */}
                <div className="flex items-center gap-3">
                  <span className="text-xs font-bold text-slate-400 uppercase tracking-wider shrink-0">Score ≥</span>
                  <div className="flex items-center gap-1 bg-slate-100/60 p-0.5 rounded-lg border border-slate-200/30">
                    {[null, 7, 8, 9].map((threshold) => {
                      const active = minScore === threshold;
                      const label = threshold === null ? "Any" : `${threshold}+`;
                      return (
                        <button
                          key={label}
                          onClick={() => setMinScore(threshold)}
                          className={`px-2.5 py-0.5 rounded-md text-[11px] font-bold transition-all ${
                            active
                              ? "bg-white text-teal-700 shadow-sm border border-slate-200/50"
                              : "text-slate-500 hover:text-slate-800"
                          }`}
                        >
                          {label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {loading && (
          <div className="flex flex-col items-center justify-center py-20 space-y-3">
            <span className="h-8 w-8 rounded-full border-3 border-teal-500 border-t-transparent animate-spin" />
            <p className="text-slate-400 text-xs font-semibold uppercase tracking-wider">Fetching dashboard data…</p>
          </div>
        )}

        {!loading && error && (
          <div className="rounded-2xl border border-rose-200 bg-rose-50/50 backdrop-blur-sm p-6 text-sm text-rose-800 flex items-start gap-3">
            <span className="text-rose-500 text-lg">⚠</span>
            <div>
              <h4 className="font-bold">Error Loading Sessions</h4>
              <p className="text-xs text-rose-700 mt-0.5">{error}</p>
            </div>
          </div>
        )}

        {!loading && !error && sessions.length === 0 && (
          <div className="rounded-3xl border border-dashed border-slate-200 bg-white p-12 text-center max-w-xl mx-auto shadow-sm">
            <div className="mx-auto w-12 h-12 rounded-2xl bg-teal-50 text-teal-600 flex items-center justify-center text-xl mb-4 shadow-sm border border-teal-100">
              <FiZap className="w-5 h-5" />
            </div>
            <h3 className="font-bold text-slate-800 text-base">No active interview sessions</h3>
            <p className="mt-1.5 text-xs text-slate-500 max-w-sm mx-auto leading-relaxed">Assign a candidate to a specific interview track to begin gathering evaluations and proctoring reports.</p>
            <div className="mt-6 flex justify-center gap-3">
              <Link href="/dashboard/interviews/new" className="px-4 py-2 border border-slate-200 hover:border-slate-300 hover:bg-slate-50 rounded-xl text-xs font-bold text-slate-700 transition-all">
                Create Interview
              </Link>
              <button onClick={() => setShowAssign(true)} className="px-4 py-2 bg-slate-950 hover:bg-slate-800 text-white rounded-xl text-xs font-bold transition-all shadow-sm">
                Assign Interview
              </button>
            </div>
          </div>
        )}

        {!loading && !error && sessions.length > 0 && (
          <div className="bg-white rounded-2xl border border-slate-200/60 overflow-hidden shadow-sm shadow-slate-100">
            {/* Table header */}
            <div className="grid grid-cols-[2fr_1.8fr_1fr_0.8fr_1.2fr] px-6 py-4 border-b border-slate-100 bg-slate-50/50">
              {["Candidate", "Role", "Status"].map((h) => (
                <span key={h} className="text-[11px] font-bold uppercase tracking-wider text-slate-400">{h}</span>
              ))}
              <button
                onClick={toggleSort}
                className="text-[11px] font-bold uppercase tracking-wider text-slate-400 hover:text-teal-700 transition-colors text-left flex items-center gap-1 group/btn"
              >
                Avg Score
                <span className="text-slate-300 group-hover/btn:text-teal-600 transition-colors">{sortIcon}</span>
              </button>
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Decision</span>
            </div>

            {/* Rows */}
            <div className="divide-y divide-slate-100">
              {sorted.length === 0 ? (
                <div className="px-6 py-12 text-center">
                  <p className="text-xs text-slate-400 font-bold uppercase tracking-wider">No sessions match this filter</p>
                  <p className="text-[11px] text-slate-400 mt-1">Try clearing or adjusting your active filter checkboxes.</p>
                </div>
              ) : (
                sorted.map((session) => {
                  const candInitials = session.candidate_name
                    ? session.candidate_name.split(" ").map(n => n[0]).join("").slice(0, 2).toUpperCase()
                    : "?";
                  
                  const rowContent = (
                    <div className="grid grid-cols-[2fr_1.8fr_1fr_0.8fr_1.2fr] px-6 py-4 items-center hover:bg-slate-50/50 transition-all duration-200 relative group">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-600 font-bold text-xs border border-slate-200/50 group-hover:bg-teal-50 group-hover:text-teal-700 group-hover:border-teal-200/50 transition-all duration-200 shadow-sm">
                          {candInitials}
                        </div>
                        <div className="min-w-0">
                          <p className="font-bold text-slate-800 text-sm truncate group-hover:text-teal-950 transition-colors">
                            {session.candidate_name}
                          </p>
                          <p className="text-xs text-slate-400 mt-0.5 truncate">{session.candidate_email}</p>
                        </div>
                      </div>
                      <p className="text-sm font-semibold text-slate-600 truncate pr-4">{session.interview_title}</p>
                      <div>
                        <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-bold border ${statusPill[session.status]}`}>
                          {statusLabel[session.status]}
                        </span>
                      </div>
                      <div>
                        <ScoreChip score={session.status === "completed" ? session.avg_score : null} />
                      </div>
                      <div className="flex items-center gap-1.5 flex-wrap">
                        {session.status === "completed" ? (
                          <FitBadge fit={session.overall_fit ?? null} />
                        ) : session.invite_url ? (
                          <>
                            {session.invite_expires_at && new Date(session.invite_expires_at) < new Date() ? (
                              <span className="inline-flex items-center px-2.5 py-1 rounded-lg text-xs font-bold border border-amber-200 bg-amber-50 text-amber-700 shadow-sm">
                                Expired
                              </span>
                            ) : (
                              <CopyLinkButton url={session.invite_url} />
                            )}
                            <RegenerateLinkButton
                              sessionId={session.id}
                              onRegenerated={(newUrl, newExpiry) => {
                                setSessions((prev) =>
                                  prev.map((s) =>
                                    s.id === session.id
                                      ? { ...s, invite_url: newUrl, invite_expires_at: newExpiry }
                                      : s,
                                  ),
                                );
                              }}
                            />
                          </>
                        ) : (
                          <span className="text-slate-300 text-xs font-medium">—</span>
                        )}
                      </div>
                    </div>
                  );

                  return session.status === "completed" ? (
                    <Link key={session.id} href={`/dashboard/candidates/${session.id}`} className="block">
                      {rowContent}
                    </Link>
                  ) : (
                    <div key={session.id}>{rowContent}</div>
                  );
                })
              )}
            </div>
          </div>
        )}
      </div>
    </main>
  );
}

