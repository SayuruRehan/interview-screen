"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { api } from "@/lib/api";
import type { Interview } from "@/lib/types";

interface QuestionDraft {
  text: string;
  order_index: number;
}

export default function EditInterviewPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const isNew = params.id === "new";

  const [title, setTitle] = useState("");
  const [jobDescription, setJobDescription] = useState("");
  const [questions, setQuestions] = useState<QuestionDraft[]>([{ text: "", order_index: 0 }]);
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(!isNew);
  const [error, setError] = useState("");

  useEffect(() => {
    if (isNew) return;
    api.get<Interview>(`/interviews/${params.id}`)
      .then((interview) => {
        setTitle(interview.title);
        setJobDescription(interview.job_description);
        setQuestions(
          interview.questions.map((q) => ({ text: q.text, order_index: q.order_index }))
        );
      })
      .catch((err) => setError(err instanceof Error ? err.message : "Failed to load interview"))
      .finally(() => setLoading(false));
  }, [isNew, params.id]);

  const addQuestion = () =>
    setQuestions([...questions, { text: "", order_index: questions.length }]);
  const removeQuestion = (i: number) =>
    setQuestions(questions.filter((_, idx) => idx !== i));
  const updateQuestion = (i: number, text: string) =>
    setQuestions(questions.map((q, idx) => (idx === i ? { ...q, text } : q)));

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError("");
    try {
      const qs = questions
        .map((q) => q.text.trim())
        .filter(Boolean)
        .map((text, i) => ({ text, order_index: i }));
      if (!title.trim()) throw new Error("Job title is required.");
      if (!jobDescription.trim()) throw new Error("Job description is required.");
      if (qs.length === 0) throw new Error("Add at least one interview question.");

      if (isNew) {
        await api.post("/interviews", {
          title: title.trim(),
          job_description: jobDescription.trim(),
          questions: qs,
        });
      } else {
        await api.put(`/interviews/${params.id}`, {
          title: title.trim(),
          job_description: jobDescription.trim(),
        });
        await api.put(`/interviews/${params.id}/questions`, qs);
      }
      router.push("/dashboard/interviews");
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Save failed");
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <main className="p-8 md:p-12 flex-1">
        <div className="max-w-3xl mx-auto w-full flex flex-col items-center justify-center py-20 space-y-3">
          <span className="h-8 w-8 rounded-full border-3 border-teal-500 border-t-transparent animate-spin" />
          <p className="text-slate-400 text-xs font-semibold uppercase tracking-wider animate-pulse">Loading track details…</p>
        </div>
      </main>
    );
  }

  return (
    <main className="p-8 md:p-12 flex-1">
      <div className="max-w-3xl mx-auto w-full space-y-8">
        {/* Header */}
        <div className="space-y-2">
          <Link
            href="/dashboard/interviews"
            className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-teal-600 hover:text-teal-700 transition-colors"
          >
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.5">
              <path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" />
            </svg>
            Back to tracks
          </Link>
          <h1 className="text-2xl font-black text-slate-900 tracking-tight">
            {isNew ? "Create Interview Track" : "Edit Interview Track"}
          </h1>
          <p className="text-sm text-slate-500 mt-1">Configure assessment titles, job specifications, and screening questions.</p>
        </div>

        <form onSubmit={save} className="space-y-6">
          {/* Main Info Card */}
          <div className="bg-white rounded-2xl border border-slate-200/60 p-6 shadow-sm shadow-slate-100/40 space-y-6">
            {/* Title */}
            <div className="space-y-1.5">
              <label className="block text-[10px] font-black uppercase tracking-wider text-slate-400">
                Track Title / Job Role
              </label>
              <input
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Engineering (Software, Cloud, AI, Data, Security)"
                className="w-full border border-slate-200 rounded-xl px-3.5 py-2.5 text-sm text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-teal-500/35 focus:border-teal-500 hover:border-slate-300 bg-white transition-all"
              />
            </div>

            {/* Job Description */}
            <div className="space-y-1.5">
              <label className="block text-[10px] font-black uppercase tracking-wider text-slate-400">
                Job Description / Focus Areas
              </label>
              <textarea
                required
                rows={4}
                value={jobDescription}
                onChange={(e) => setJobDescription(e.target.value)}
                placeholder="Describe the responsibilities and focus areas. The AI uses this to evaluate the candidate's alignment scores..."
                className="w-full border border-slate-200 rounded-xl px-3.5 py-2.5 text-sm text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-teal-500/35 focus:border-teal-500 hover:border-slate-300 bg-white transition-all resize-none leading-relaxed"
              />
            </div>
          </div>

          {/* Questions Card */}
          <div className="bg-white rounded-2xl border border-slate-200/60 shadow-sm shadow-slate-100/40 overflow-hidden">
            {/* Card Header */}
            <div className="flex items-center justify-between px-6 py-5 border-b border-slate-100 bg-slate-50/30">
              <div>
                <h3 className="text-sm font-bold text-slate-800">Assessment Questions</h3>
                <p className="text-xs text-slate-400 mt-0.5">{questions.length} question{questions.length !== 1 ? "s" : ""} configured</p>
              </div>
              <button
                type="button"
                onClick={addQuestion}
                className="flex items-center gap-1.5 px-3 py-1.5 border border-teal-200 hover:border-teal-300 bg-teal-50/40 hover:bg-teal-50 text-teal-700 rounded-lg text-xs font-bold transition-all shadow-xs"
              >
                <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.5">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" />
                </svg>
                Add Question
              </button>
            </div>

            {/* Questions List */}
            <div className="divide-y divide-slate-100">
              {questions.map((q, i) => (
                <div key={i} className="flex gap-4 px-6 py-5 items-start hover:bg-slate-50/20 transition-all">
                  <span className="flex items-center justify-center h-6 w-6 rounded-full bg-slate-100 text-slate-500 text-xs font-black shrink-0 mt-2">
                    {i + 1}
                  </span>
                  <textarea
                    required
                    rows={2}
                    value={q.text}
                    onChange={(e) => updateQuestion(i, e.target.value)}
                    placeholder={`Enter screening question ${i + 1}...`}
                    className="flex-1 border border-slate-200 rounded-xl px-3.5 py-2.5 text-sm text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-teal-500/35 focus:border-teal-500 hover:border-slate-300 bg-white transition-all resize-none leading-relaxed"
                  />
                  {questions.length > 1 && (
                    <button
                      type="button"
                      onClick={() => removeQuestion(i)}
                      className="p-2 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-xl transition-all self-start mt-1 shrink-0"
                      title="Remove question"
                    >
                      <svg className="w-4.5 h-4.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                        <path strokeLinecap="round" strokeLinejoin="round" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                      </svg>
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>

          {error && (
            <p className="rounded-xl bg-rose-50 border border-rose-100 px-4 py-2.5 text-xs text-rose-700">
              {error}
            </p>
          )}

          {/* Action Footer */}
          <div className="flex items-center gap-3 pt-2">
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2.5 bg-gradient-to-r from-teal-600 to-teal-700 hover:from-teal-700 hover:to-teal-800 text-white rounded-xl text-sm font-bold shadow-lg shadow-teal-500/10 hover:shadow-teal-500/20 active:scale-[0.98] transition-all disabled:opacity-50"
            >
              {saving ? "Saving Track…" : (isNew ? "Create Track" : "Save Changes")}
            </button>
            <button
              type="button"
              onClick={() => router.back()}
              className="px-5 py-2.5 border border-slate-200 hover:border-slate-300 hover:bg-slate-50 text-slate-600 rounded-xl text-sm font-bold transition-all"
            >
              Cancel
            </button>
          </div>
        </form>
      </div>
    </main>
  );
}
