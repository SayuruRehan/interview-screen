"use client";

import { useState } from "react";
import type { Answer, Evaluation, Question } from "@/lib/types";
import { api } from "@/lib/api";

interface Props {
  evaluations: Evaluation[];
  questions: Question[];
  answers: Answer[];
  sessionId: number;
}

function ScoreBar({ score }: { score: number | null }) {
  const pct = ((score ?? 0) / 10) * 100;
  const colour =
    (score ?? 0) >= 8 
      ? "bg-gradient-to-r from-emerald-500 to-teal-500" 
      : (score ?? 0) >= 6 
      ? "bg-gradient-to-r from-amber-400 to-amber-500" 
      : "bg-gradient-to-r from-rose-400 to-rose-500";
  return (
    <div className="h-1.5 bg-slate-100 rounded-full mb-4 overflow-hidden">
      <div className={`h-full rounded-full transition-all duration-500 ${colour}`} style={{ width: `${pct}%` }} />
    </div>
  );
}

export default function ScoreBreakdown({ evaluations, questions, answers, sessionId }: Props) {
  const [expanded, setExpanded] = useState<Record<number, boolean>>({});
  const [audioUrls, setAudioUrls] = useState<Record<number, string | "loading" | "error">>({});

  const loadAudio = async (questionId: number) => {
    setAudioUrls((prev) => ({ ...prev, [questionId]: "loading" }));
    try {
      const data = await api.get<{ url: string }>(`/answers/${sessionId}/${questionId}/audio-url`);
      setAudioUrls((prev) => ({ ...prev, [questionId]: data.url }));
    } catch {
      setAudioUrls((prev) => ({ ...prev, [questionId]: "error" }));
    }
  };
  const perQuestion = evaluations.filter((e) => e.question_id !== null);

  const toggle = (id: number) => setExpanded((prev) => ({ ...prev, [id]: !prev[id] }));

  if (perQuestion.length === 0) return null;

  return (
    <div className="space-y-4">

      {perQuestion.map((evaluation) => {
        const question = questions.find((q) => q.id === evaluation.question_id);
        const answer = answers.find((a) => a.question_id === evaluation.question_id);
        const qid = evaluation.question_id!;
        const isOpen = expanded[qid] ?? false;
        const score = evaluation.score;
        const scoreColour =
          (score ?? 0) >= 8 ? "text-emerald-600" : (score ?? 0) >= 6 ? "text-amber-500" : "text-rose-600";

        return (
          <div key={evaluation.id} className="border border-slate-200/60 rounded-2xl bg-white overflow-hidden shadow-sm shadow-slate-100/50 hover:border-slate-300/80 transition-all duration-200">
            <div className="p-6">
              <div className="flex justify-between items-start gap-4 mb-3">
                <p className="font-bold text-slate-800 text-sm md:text-base flex-1 leading-snug">{question?.text ?? `Question ${qid}`}</p>
                <div className="flex items-center gap-4 shrink-0 bg-slate-50 px-3 py-1.5 rounded-xl border border-slate-100">
                  {evaluation.language_score != null && (
                    <div className="text-right border-r border-slate-200/80 pr-3">
                      <p className="text-[10px] font-black text-slate-400 uppercase tracking-wider mb-0.5">Lang</p>
                      <span className="text-sm font-extrabold text-indigo-600">
                        {evaluation.language_score}<span className="text-[10px] text-slate-400 font-normal">/10</span>
                      </span>
                    </div>
                  )}
                  <div className="text-right">
                    <p className="text-[10px] font-black text-slate-400 uppercase tracking-wider mb-0.5">Score</p>
                    <span className={`text-base font-black ${scoreColour}`}>
                      {score ?? "—"}<span className="text-[10px] text-slate-400 font-normal">/10</span>
                    </span>
                  </div>
                </div>
              </div>

              <ScoreBar score={score} />

              {evaluation.reasoning && (
                <p className="text-sm text-slate-600 mb-4 leading-relaxed bg-slate-50/30 border border-slate-100/50 rounded-xl p-3.5">{evaluation.reasoning}</p>
              )}

              {evaluation.language_assessment && (
                <p className="text-xs text-indigo-700 bg-indigo-50/60 border border-indigo-100/60 rounded-xl px-3.5 py-2 mb-4 leading-relaxed font-semibold">
                  <span className="text-[10px] font-black uppercase tracking-wider text-indigo-400 block mb-0.5">Language Assessment</span>
                  {evaluation.language_assessment}
                </p>
              )}

              {(evaluation.strengths?.length || evaluation.weaknesses?.length) ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-4">
                  {evaluation.strengths?.length ? (
                    <div className="bg-emerald-50/20 border border-emerald-100/60 rounded-xl p-3">
                      <p className="text-[10px] font-black text-emerald-700 mb-2 uppercase tracking-widest flex items-center gap-1.5">
                        <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                        Strengths
                      </p>
                      <ul className="space-y-1.5">
                        {evaluation.strengths.map((s, i) => (
                          <li key={i} className="text-xs text-slate-600 flex gap-2 items-start leading-relaxed font-medium">
                            <span className="text-emerald-500 font-bold shrink-0">✓</span>
                            <span>{s}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  ) : null}
                  {evaluation.weaknesses?.length ? (
                    <div className="bg-rose-50/20 border border-rose-100/60 rounded-xl p-3">
                      <p className="text-[10px] font-black text-rose-700 mb-2 uppercase tracking-widest flex items-center gap-1.5">
                        <span className="h-1.5 w-1.5 rounded-full bg-rose-500" />
                        Gaps
                      </p>
                      <ul className="space-y-1.5">
                        {evaluation.weaknesses.map((w, i) => (
                          <li key={i} className="text-xs text-slate-600 flex gap-2 items-start leading-relaxed font-medium">
                            <span className="text-rose-400 font-bold shrink-0">✗</span>
                            <span>{w}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  ) : null}
                </div>
              ) : null}

              {(answer?.transcript || answer?.has_audio) && (
                <div className="flex flex-wrap items-center gap-3 pt-1 border-t border-slate-100">
                  {answer?.transcript && (
                    <button
                      onClick={() => toggle(qid)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 border border-slate-200 hover:border-slate-300 rounded-xl text-xs text-teal-700 hover:bg-slate-50 font-bold transition-all"
                    >
                      <svg className="w-3.5 h-3.5 text-slate-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.5">
                        {isOpen ? (
                          <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
                        ) : (
                          <path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" />
                        )}
                      </svg>
                      {isOpen ? "Hide transcript" : "Show candidate response"}
                    </button>
                  )}
                  {answer?.has_audio && (() => {
                    const state = audioUrls[qid];
                    if (!state) return (
                      <button
                        onClick={() => loadAudio(qid)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 border border-slate-200 hover:border-slate-300 rounded-xl text-xs text-slate-600 hover:bg-slate-50 font-bold transition-all"
                      >
                        ▶ Play recording
                      </button>
                    );
                    if (state === "loading") return (
                      <span className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs text-slate-400 font-bold">
                        <span className="inline-block h-3.5 w-3.5 rounded-full border-2 border-slate-300 border-t-slate-600 animate-spin" />
                        Loading audio…
                      </span>
                    );
                    if (state === "error") return (
                      <span className="text-xs text-rose-500 font-semibold px-3 py-1.5">Audio unavailable</span>
                    );
                    return (
                      <audio
                        controls
                        src={state}
                        className="h-8 w-60 [&::-webkit-media-controls-panel]:bg-slate-50/80 rounded-lg border border-slate-200"
                      />
                    );
                  })()}
                </div>
              )}
            </div>

            {answer?.transcript && isOpen && (
              <div className="border-t border-slate-100 bg-slate-50/80 px-6 py-4">
                <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1.5">Candidate&apos;s raw answer transcript</p>
                <p className="text-sm text-slate-600 leading-relaxed font-medium italic">&ldquo;{answer.transcript}&rdquo;</p>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
