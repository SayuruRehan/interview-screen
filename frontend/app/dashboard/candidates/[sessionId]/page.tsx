"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { api } from "@/lib/api";
import { getToken } from "@/lib/auth";
import type { Evaluation, SessionDetail } from "@/lib/types";
import FitBadge from "@/components/dashboard/FitBadge";
import ScoreBreakdown from "@/components/dashboard/ScoreBreakdown";
import ProctoringReport from "@/components/dashboard/ProctoringReport";

export default function CandidateResultPage() {
  const { sessionId } = useParams<{ sessionId: string }>();
  const sid = Number(sessionId);

  const [session, setSession] = useState<SessionDetail | null>(null);
  const [evaluations, setEvaluations] = useState<Evaluation[]>([]);
  const [loading, setLoading] = useState(true);
  const [reEvaluating, setReEvaluating] = useState(false);
  const [uploadingResume, setUploadingResume] = useState(false);
  const [hasResume, setHasResume] = useState(false);
  const [showResumeText, setShowResumeText] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const fileInputRef = useRef<HTMLInputElement>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    setNotice("");
    try {
      const [sessionDetail, evals] = await Promise.all([
        api.get<SessionDetail>(`/sessions/${sid}`),
        api.get<Evaluation[]>(`/evaluations/${sid}`),
      ]);
      setSession(sessionDetail);
      setEvaluations(evals);
      setHasResume(!!(sessionDetail as SessionDetail & { has_resume?: boolean }).has_resume);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load results");
    } finally {
      setLoading(false);
    }
  }, [sid]);

  const uploadResume = async (file: File) => {
    setUploadingResume(true);
    setError("");
    setNotice("");
    try {
      const form = new FormData();
      form.append("file", file);
      await api.postForm(`/sessions/${sid}/resume`, form);
      setHasResume(true);
      setNotice("Resume uploaded. Click Re-evaluate to run a resume alignment analysis.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Resume upload failed");
    } finally {
      setUploadingResume(false);
    }
  };

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
  }, [load]);

  const downloadReport = async () => {
    const token = getToken();
    const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/evaluations/${sid}/report`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) return;
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `evaluation_${session?.candidate_name ?? sid}_${sid}.pdf`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const reEvaluate = async () => {
    setReEvaluating(true);
    setNotice("");
    try {
      const evals = await api.post<Evaluation[]>(`/evaluations/${sid}/re-evaluate`);
      setEvaluations(evals);
      setNotice("Evaluation updated.");
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Re-evaluation failed");
    } finally {
      setReEvaluating(false);
    }
  };

  if (loading) return <main className="p-8 text-slate-400 text-sm">Loading…</main>;
  if (error) return <main className="p-8 text-red-500 text-sm">{error}</main>;

  const overall = evaluations.find((item) => item.question_id === null);
  const scoredEvals = evaluations.filter((item) => item.question_id !== null && item.score !== null);
  const avgScore = scoredEvals.length > 0
    ? scoredEvals.reduce((sum, item) => sum + (item.score ?? 0), 0) / scoredEvals.length
    : 0;
  const avgLang = scoredEvals.filter(e => e.language_score != null).length > 0
    ? scoredEvals.reduce((sum, e) => sum + (e.language_score ?? 0), 0) / scoredEvals.filter(e => e.language_score != null).length
    : null;

  return (
    <main className="p-8 md:p-12 flex-1 bg-slate-50/30">
      <div className="max-w-5xl mx-auto w-full space-y-8 animate-in fade-in duration-300">
        
        {/* Top nav / Action Bar */}
        <div className="flex items-center justify-between gap-4">
          <Link 
            href="/dashboard" 
            className="inline-flex items-center gap-1.5 px-4 py-2 border border-slate-200 bg-white hover:border-slate-300 rounded-xl text-xs font-bold text-slate-600 hover:text-slate-900 transition-all shadow-sm"
          >
            <svg className="w-4 h-4 text-slate-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.5">
              <path strokeLinecap="round" strokeLinejoin="round" d="M10 19l-7-7m0 0l7-7m-7 7h18" />
            </svg>
            Back to Dashboard
          </Link>
          <div className="flex items-center gap-3">
            <button
              onClick={reEvaluate}
              disabled={reEvaluating}
              className="inline-flex items-center justify-center gap-2 px-5 py-2 bg-gradient-to-r from-teal-600 to-teal-700 hover:from-teal-700 hover:to-teal-800 text-white rounded-xl text-xs font-bold shadow-lg shadow-teal-500/10 hover:shadow-teal-500/20 active:scale-[0.98] transition-all disabled:opacity-40 disabled:pointer-events-none"
            >
              {reEvaluating ? (
                <>
                  <span className="inline-block h-3.5 w-3.5 rounded-full border-2 border-white border-t-transparent animate-spin" />
                  Re-evaluating…
                </>
              ) : (
                <>
                  <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.5">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M4 4v5h.582m15.356 2A8.001 8.001 0 1121.21 7.89M9 11l3-3m-3 3l-3-3" />
                  </svg>
                  Re-evaluate
                </>
              )}
            </button>
            <button
              onClick={downloadReport}
              className="inline-flex items-center justify-center gap-2 px-5 py-2 border border-slate-200 bg-white hover:border-slate-300 rounded-xl text-xs font-bold text-slate-700 transition-all shadow-sm"
            >
              <svg className="w-3.5 h-3.5 text-slate-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.5">
                <path strokeLinecap="round" strokeLinejoin="round" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
              </svg>
              Download PDF Report
            </button>
          </div>
        </div>

        {/* Candidate header */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-2 border-b border-slate-200/50">
          <div>
            <span className="text-[10px] font-black text-teal-600 bg-teal-50 border border-teal-100 rounded-md px-2 py-0.5 uppercase tracking-wider">Evaluation Profile</span>
            <h1 className="text-3xl font-black text-slate-900 tracking-tight mt-2">{session?.interview_title}</h1>
            <p className="text-slate-500 text-sm mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1">
              <span className="font-bold text-slate-800">{session?.candidate_name}</span>
              <span className="text-slate-300">&middot;</span>
              <span>{session?.candidate_email}</span>
              <span className="text-slate-300">&middot;</span>
              <span className="bg-slate-100 px-2 py-0.5 rounded text-xs font-mono font-semibold">Session ID #{sid}</span>
            </p>
          </div>
        </div>

        {notice && (
          <div className="rounded-2xl bg-emerald-50 border border-emerald-100 px-5 py-3 text-xs font-bold text-emerald-800 shadow-sm animate-in fade-in duration-200">
            {notice}
          </div>
        )}

        {/* Info cards row */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">

          {/* Fit & Recommendation */}
          <div className="bg-white rounded-3xl border border-slate-200/60 p-6 md:p-8 shadow-sm shadow-slate-100/50 flex flex-col justify-between">
            <div>
              <h2 className="text-base font-black text-slate-900 tracking-tight">Fit Assessment</h2>
              <p className="text-xs text-slate-400 mt-0.5 mb-5">AI-generated hiring recommendation</p>
              <div className="mb-4">
                <FitBadge fit={overall?.overall_fit ?? null} />
              </div>
              {overall?.recommendation && (
                <p className="text-sm text-slate-600 leading-relaxed font-medium">{overall.recommendation}</p>
              )}
              {!overall && <p className="text-sm text-slate-400 italic">No evaluation report has been compiled for this session yet.</p>}
            </div>
          </div>

          {/* Resume */}
          <div className="bg-white rounded-3xl border border-slate-200/60 p-6 md:p-8 shadow-sm shadow-slate-100/50 flex flex-col justify-between">
            <div>
              <h2 className="text-base font-black text-slate-900 tracking-tight">Candidate Resume</h2>
              <p className="text-xs text-slate-400 mt-0.5 mb-5">
                {hasResume ? "Resume attached — run re-evaluate to update scoring" : "No resume attached for this candidate"}
              </p>
              <input
                ref={fileInputRef}
                type="file"
                accept=".pdf,.txt,.md"
                className="hidden"
                onChange={(e) => { const f = e.target.files?.[0]; if (f) uploadResume(f); e.target.value = ""; }}
              />
              <div className="flex flex-wrap items-center gap-3">
                {hasResume && session?.resume_text && (
                  <button
                    onClick={() => setShowResumeText(!showResumeText)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold border border-slate-200 hover:border-slate-300 rounded-xl text-slate-700 bg-white hover:bg-slate-50 transition-all shadow-sm"
                  >
                    <span>📄</span> {showResumeText ? "Hide resume text" : "View resume text"}
                  </button>
                )}
                <button
                  onClick={() => fileInputRef.current?.click()}
                  disabled={uploadingResume}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold border border-slate-200 hover:border-slate-300 rounded-xl text-slate-700 bg-white hover:bg-slate-50 transition-all shadow-sm disabled:opacity-50"
                >
                  <span>↑</span> {uploadingResume ? "Uploading PDF…" : hasResume ? "Replace document" : "Upload resume (PDF)"}
                </button>
              </div>
            </div>
            {showResumeText && session?.resume_text && (
              <pre className="mt-4 text-[10px] text-slate-500 whitespace-pre-wrap font-mono leading-relaxed bg-slate-50 rounded-2xl p-4 max-h-48 overflow-y-auto border border-slate-100/80">
                {session.resume_text}
              </pre>
            )}
          </div>
        </div>

        {/* Resume vs Interview (alignment card) */}
        {overall?.resume_alignment && (() => {
          let ra: { probable_score?: number | null; alignment_summary?: string; matches?: string[]; gaps?: string[] } | null = null;
          try { ra = JSON.parse(overall.resume_alignment); } catch { /* Fallback */ }
          if (!ra) return (
            <div className="bg-amber-50/50 border border-amber-200/60 rounded-3xl p-6 md:p-8">
              <h2 className="text-base font-black text-amber-900 tracking-tight">Resume vs Interview</h2>
              <p className="text-xs text-amber-500 mt-0.5 mb-4">Verification logs comparison</p>
              <p className="text-sm text-amber-950 leading-relaxed font-medium">{overall.resume_alignment}</p>
            </div>
          );
          return (
            <div className="bg-amber-50/40 border border-amber-200/50 rounded-3xl p-6 md:p-8 shadow-sm shadow-amber-500/5">
              <div className="flex items-start justify-between gap-4 mb-4 pb-4 border-b border-amber-200/30">
                <div>
                  <h2 className="text-base font-black text-amber-900 tracking-tight">Resume vs Interview Alignment</h2>
                  <p className="text-xs text-amber-600/80 mt-0.5">Cross-reference of resume claims against active interview responses</p>
                </div>
                {ra.probable_score != null && (
                  <div className="flex flex-col items-end shrink-0 bg-white/70 px-3.5 py-2 rounded-2xl border border-amber-200/60 shadow-sm">
                    <span className="text-2xl font-black text-amber-800 tracking-tight">{ra.probable_score}<span className="text-[10px] font-bold text-amber-500">/10</span></span>
                    <span className="text-[9px] uppercase font-black tracking-widest text-amber-600 mt-0.5">Probable Score</span>
                  </div>
                )}
              </div>
              {ra.alignment_summary && (
                <p className="text-sm text-amber-900 leading-relaxed font-medium mb-6">{ra.alignment_summary}</p>
              )}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {ra.matches && ra.matches.length > 0 && (
                  <div className="bg-white/80 rounded-2xl border border-amber-200/40 p-5 space-y-3 shadow-sm">
                    <p className="text-[10px] font-black text-emerald-800 uppercase tracking-widest flex items-center gap-1.5">
                      <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                      Confirmed Credentials
                    </p>
                    <ul className="space-y-2">
                      {ra.matches.map((m, i) => (
                        <li key={i} className="text-xs text-slate-700 flex gap-2 font-medium leading-relaxed">
                          <span className="text-emerald-500 font-extrabold shrink-0">✓</span>
                          <span>{m}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
                {ra.gaps && ra.gaps.length > 0 && (
                  <div className="bg-white/80 rounded-2xl border border-amber-200/40 p-5 space-y-3 shadow-sm">
                    <p className="text-[10px] font-black text-rose-800 uppercase tracking-widest flex items-center gap-1.5">
                      <span className="h-1.5 w-1.5 rounded-full bg-rose-500" />
                      Unconfirmed Skills
                    </p>
                    <ul className="space-y-2">
                      {ra.gaps.map((g, i) => (
                        <li key={i} className="text-xs text-slate-700 flex gap-2 font-medium leading-relaxed">
                          <span className="text-rose-500 font-extrabold shrink-0">✗</span>
                          <span>{g}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            </div>
          );
        })()}

        {/* Score Summary Banner — Navy Card */}
        <div className="rounded-3xl bg-gradient-to-br from-slate-900 to-indigo-950 p-6 md:p-8 text-white shadow-xl shadow-slate-950/20 relative overflow-hidden">
          <div className="absolute right-0 top-0 h-48 w-48 bg-teal-500/10 rounded-full blur-3xl pointer-events-none" />
          <div className="absolute left-1/3 bottom-0 h-32 w-32 bg-indigo-500/10 rounded-full blur-3xl pointer-events-none" />

          <p className="text-[10px] font-black uppercase tracking-widest text-slate-400 mb-1">Overall Performance Score</p>
          <div className="flex items-baseline gap-6 mb-6">
            <div>
              <span className="text-5xl font-black tracking-tight text-amber-400 bg-gradient-to-r from-amber-300 to-amber-500 bg-clip-text text-transparent">{scoredEvals.length > 0 ? avgScore.toFixed(2) : "—"}</span>
              <span className="text-slate-300 text-xs font-bold uppercase tracking-wider ml-2">Composite Score</span>
            </div>
            {avgLang != null && (
              <div className="border-l border-slate-800 pl-6">
                <span className="text-3xl font-black text-indigo-300">{avgLang.toFixed(1)}</span>
                <span className="text-slate-400 text-xs font-bold uppercase tracking-wider ml-1.5">Language</span>
              </div>
            )}
          </div>

          {/* Global scores inline */}
          {overall?.global_scores && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-4 border-t border-slate-800/80">
              {(
                [
                  ["Language & Comm.", overall.global_scores.language_communication],
                  ["Logical Reasoning", overall.global_scores.logical_reasoning],
                  ["Attitude & Mindset", overall.global_scores.attitude_mindset],
                  ["Adaptability", overall.global_scores.adaptability],
                ] as [string, number][]
              ).map(([label, val]) => (
                <div key={label} className="bg-slate-900/60 border border-slate-800 rounded-2xl p-4 flex flex-col justify-between">
                  <div>
                    <p className="text-xs font-bold text-slate-400 leading-tight mb-1">{label}</p>
                    <p className={`text-xl font-black ${val >= 8 ? "text-emerald-400" : val >= 5 ? "text-amber-400" : "text-rose-400"}`}>
                      {val}<span className="text-slate-500 text-xs font-normal">/10</span>
                    </p>
                  </div>
                  <div className="mt-3.5 h-1.5 bg-slate-800 rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full ${val >= 8 ? "bg-emerald-500" : val >= 5 ? "bg-amber-400" : "bg-rose-500"}`}
                      style={{ width: `${val * 10}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Executive summary */}
        {overall?.executive_summary && (
          <div className="space-y-3">
            <h2 className="text-lg font-black text-slate-900 tracking-tight">Executive Summary</h2>
            <div className="bg-white rounded-3xl border border-slate-200/60 p-6 md:p-8 shadow-sm shadow-slate-100/50">
              <p className="text-sm text-slate-700 leading-relaxed font-medium">{overall.executive_summary}</p>
            </div>
          </div>
        )}

        {/* Question breakdown — full width */}
        <div className="space-y-4">
          <div>
            <h2 className="text-lg font-black text-slate-900 tracking-tight">Question Breakdown</h2>
            <p className="text-xs text-slate-400 mt-0.5">Per-question evaluations, reasoning logs, and strengths assessment</p>
          </div>
          <ScoreBreakdown evaluations={evaluations} questions={session?.questions ?? []} answers={session?.answers ?? []} sessionId={sid} />
        </div>

        {/* Proctoring */}
        <ProctoringReport sessionId={sid} focusEventsJson={session?.focus_events} questions={session?.questions ?? []} />

      </div>
    </main>
  );
}
