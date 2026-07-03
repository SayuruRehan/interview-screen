"use client";

import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { api } from "@/lib/api";
import type { Interview } from "@/lib/types";

interface CompareRow {
  candidate_name: string;
  candidate_id: number;
  session_id: number;
  transcript: string;
  score: number | null;
  reasoning: string | null;
}

function scoreChip(score: number | null) {
  if (score === null) {
    return (
      <span className="text-sm font-bold px-2.5 py-0.5 rounded-lg border bg-slate-100 text-slate-400 border-slate-200">
        —
      </span>
    );
  }
  const cls =
    score >= 8
      ? "bg-amber-50 text-amber-700 border-amber-200"
      : score >= 5
        ? "bg-yellow-50 text-yellow-700 border-yellow-200"
        : "bg-red-50 text-red-600 border-red-200";
  return (
    <span className={`text-sm font-bold px-2.5 py-0.5 rounded-lg border ${cls}`}>
      {score}<span className="font-normal text-xs opacity-60">/10</span>
    </span>
  );
}

function CompareContent() {
  const searchParams = useSearchParams();
  const interviewId = searchParams.get("interview_id");

  const [interview, setInterview] = useState<Interview | null>(null);
  const [selectedQuestion, setSelectedQuestion] = useState<number | null>(null);
  const [rows, setRows] = useState<CompareRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!interviewId) {
      setError("Choose an interview from a candidate results page before comparing candidates.");
      return;
    }
    setError("");
    api.get<Interview>(`/interviews/${interviewId}`).then((iv) => {
      setInterview(iv);
      if (iv.questions.length > 0) setSelectedQuestion(iv.questions[0].id);
    }).catch((err) => setError(err instanceof Error ? err.message : "Failed to load interview."));
  }, [interviewId]);

  useEffect(() => {
    if (!selectedQuestion) return;
    setLoading(true);
    setError("");
    api.get<CompareRow[]>(`/sessions/compare?question_id=${selectedQuestion}`)
      .then(setRows)
      .catch((err) => setError(err instanceof Error ? err.message : "Failed to load comparison."))
      .finally(() => setLoading(false));
  }, [selectedQuestion]);

  return (
    <main className="min-h-screen bg-white px-8 py-8">
      <Link href="/dashboard" className="text-sm text-teal-600 hover:text-teal-700">
        ← Back to dashboard
      </Link>

      <div className="mt-3 mb-6">
        <h1 className="text-2xl font-bold text-slate-800">Compare Candidates</h1>
        {interview && <p className="text-slate-500 text-sm mt-1">{interview.title}</p>}
      </div>

      {error && (
        <p className="mb-6 max-w-2xl rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </p>
      )}

      {interview && interview.questions.length > 0 && (
        <div className="flex gap-2 mb-5 flex-wrap">
          {interview.questions.map((question, i) => (
            <button
              key={question.id}
              onClick={() => setSelectedQuestion(question.id)}
              className={`px-3.5 py-1.5 rounded-lg text-sm border font-medium transition-colors ${
                selectedQuestion === question.id
                  ? "bg-slate-900 text-white border-slate-900"
                  : "bg-white text-slate-600 border-slate-200 hover:border-slate-400"
              }`}
            >
              Q{i + 1}
            </button>
          ))}
        </div>
      )}

      {interview && interview.questions.length === 0 && (
        <p className="text-slate-500 text-sm">This interview has no questions to compare.</p>
      )}

      {selectedQuestion && interview && (
        <div className="bg-slate-50 rounded-xl border border-slate-200 px-5 py-4 mb-6">
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-1">Question</p>
          <p className="text-slate-800 font-medium text-sm leading-relaxed">
            {interview.questions.find((q) => q.id === selectedQuestion)?.text}
          </p>
        </div>
      )}

      {loading && (
        <div className="flex items-center gap-2 text-slate-500 text-sm py-4">
          <div className="h-4 w-4 rounded-full border-2 border-slate-200 border-t-slate-500 animate-spin" />
          Loading…
        </div>
      )}

      {!loading && !error && rows.length === 0 && selectedQuestion && (
        <p className="text-slate-500 text-sm py-4">No answers for this question yet.</p>
      )}

      {!loading && rows.length > 0 && (
        <div className="space-y-3">
          {rows.map((row) => (
            <div key={row.session_id} className="bg-white rounded-xl border border-slate-200 px-5 py-4">
              <div className="flex items-center justify-between mb-2">
                <p className="font-semibold text-slate-800">{row.candidate_name}</p>
                <div className="flex items-center gap-3">
                  {scoreChip(row.score)}
                  <Link
                    href={`/dashboard/candidates/${row.session_id}`}
                    className="text-xs text-teal-600 hover:text-teal-700 font-medium"
                  >
                    View full results →
                  </Link>
                </div>
              </div>
              {row.transcript ? (
                <p className="text-sm text-slate-600 italic mb-2">&quot;{row.transcript}&quot;</p>
              ) : (
                <p className="text-sm text-slate-400 italic mb-2">No answer recorded</p>
              )}
              {row.reasoning && (
                <p className="text-xs text-slate-500 border-t border-slate-100 pt-2 mt-2 leading-relaxed">
                  {row.reasoning}
                </p>
              )}
            </div>
          ))}
        </div>
      )}
    </main>
  );
}

export default function ComparePage() {
  return (
    <Suspense fallback={
      <main className="min-h-screen bg-white px-8 py-8 text-slate-500 text-sm">Loading…</main>
    }>
      <CompareContent />
    </Suspense>
  );
}
