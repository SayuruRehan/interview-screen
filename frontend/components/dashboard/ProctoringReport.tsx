"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { getToken } from "@/lib/auth";
import type { FocusEvent, Question, SnapshotMeta } from "@/lib/types";

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";

interface Props {
  sessionId: number;
  focusEventsJson: string | null | undefined;
  questions: Question[];
}

function formatRelative(ts: number, baseTs: number): string {
  const diff = Math.max(0, Math.round((ts - baseTs) / 1000));
  const mm = Math.floor(diff / 60).toString().padStart(2, "0");
  const ss = (diff % 60).toString().padStart(2, "0");
  return `${mm}:${ss}`;
}

export default function ProctoringReport({ sessionId, focusEventsJson, questions }: Props) {
  const [snapshots, setSnapshots] = useState<SnapshotMeta[]>([]);
  const [lightbox, setLightbox] = useState<SnapshotMeta | null>(null);
  const [mediaToken, setMediaToken] = useState<string>("");
  const token = getToken();

  // Map question DB id → display number (1-based order)
  const questionOrderMap = Object.fromEntries(
    questions.map((q, i) => [q.id, i + 1])
  );

  useEffect(() => {
    if (!token) return;
    fetch(`${API_URL}/sessions/${sessionId}/snapshots`, {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then((r) => r.ok ? r.json() : [])
      .then(setSnapshots)
      .catch(() => {});
    // Fetch a short-lived media token for snapshot image URLs
    api.getMediaToken().then(setMediaToken).catch(() => {});
  }, [sessionId, token]);

  let focusEvents: FocusEvent[] = [];
  try {
    if (focusEventsJson) focusEvents = JSON.parse(focusEventsJson);
  } catch {}

  const switchCount = focusEvents.filter((e) => e.type === "hide").length;
  const baseTs = focusEvents[0]?.ts ?? 0;
  const hasData = focusEvents.length > 0 || snapshots.length > 0;

  // Group snapshots by question order number
  const byQuestion: Record<string, SnapshotMeta[]> = {};
  for (const s of snapshots) {
    const label = s.question_id != null && questionOrderMap[s.question_id] != null
      ? `Question ${questionOrderMap[s.question_id]}`
      : "General";
    if (!byQuestion[label]) byQuestion[label] = [];
    byQuestion[label].push(s);
  }

  if (!hasData) {
    return (
      <div className="bg-white rounded-2xl border border-slate-200 p-5 mb-6">
        <h2 className="text-base font-bold text-slate-800 mb-0.5">Proctoring Report</h2>
        <p className="text-xs text-slate-400">No proctoring data available — this session predates monitoring or was completed before monitoring was enabled.</p>
      </div>
    );
  }

  return (
    <>
      <div className="bg-white rounded-3xl border border-slate-200/60 p-6 md:p-8 shadow-sm shadow-slate-100/50 mb-8">
        <h2 className="text-lg font-black text-slate-900 tracking-tight">Proctoring Report</h2>
        <p className="text-xs text-slate-400 mb-6">Session integrity data — does not affect evaluations</p>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-8">

          {/* Tab switches */}
          <div className="border border-slate-100 bg-slate-50/20 rounded-2xl p-5">
            <p className="text-[10px] font-black uppercase tracking-widest text-slate-400 mb-4">Tab / Window Switches</p>
            {focusEvents.length === 0 ? (
              <p className="text-xs text-slate-400 font-medium italic">No focus event data recorded during this session.</p>
            ) : (
              <>
                <div className="flex items-center gap-2 mb-4">
                  <span className={`inline-flex items-center px-3 py-1 rounded-lg text-xs font-bold border ${
                    switchCount > 2
                      ? "bg-rose-50 text-rose-700 border-rose-200"
                      : "bg-slate-100 text-slate-700 border-slate-200"
                  }`}>
                    {switchCount} {switchCount === 1 ? "switch" : "switches"}
                  </span>
                  {switchCount > 2 && (
                    <span className="text-xs text-rose-600 font-bold uppercase tracking-wider flex items-center gap-1">
                      <span className="h-1.5 w-1.5 rounded-full bg-rose-500 animate-ping" />
                      ⚠ Attention Required
                    </span>
                  )}
                </div>
                <ul className="space-y-2 max-h-56 overflow-y-auto pr-1">
                  {focusEvents.map((e, i) => (
                    <li key={i} className="flex items-center justify-between text-xs text-slate-600 border-b border-slate-100/50 pb-1.5 last:border-0 last:pb-0">
                      <div className="flex items-center gap-2">
                        <span className={`h-2 w-2 rounded-full shrink-0 ${e.type === "hide" ? "bg-amber-400 shadow-sm shadow-amber-400/20" : "bg-emerald-400 shadow-sm shadow-emerald-400/20"}`} />
                        <span className="font-semibold text-slate-700">{e.type === "hide" ? "Left assessment screen" : "Returned to screen"}</span>
                      </div>
                      <span className="font-mono text-[10px] font-bold text-slate-400 bg-slate-100 px-1.5 py-0.5 rounded">{formatRelative(e.ts, baseTs)}</span>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </div>

          {/* Webcam snapshots */}
          <div className="border border-slate-100 bg-slate-50/20 rounded-2xl p-5">
            <p className="text-[10px] font-black uppercase tracking-widest text-slate-400 mb-4">Webcam Snapshots</p>
            {snapshots.length === 0 ? (
              <p className="text-xs text-slate-400 font-medium italic">No snapshots captured — camera permission was likely denied.</p>
            ) : (
              <div className="space-y-4 max-h-64 overflow-y-auto pr-1">
                {Object.entries(byQuestion).map(([label, snaps]) => (
                  <div key={label} className="space-y-2">
                    <p className="text-xs font-bold text-slate-500 uppercase tracking-wide">{label}</p>
                    <div className="grid grid-cols-4 sm:grid-cols-5 gap-2">
                      {snaps.map((snap) => (
                        <button
                          key={snap.id}
                          onClick={() => setLightbox(snap)}
                          className="aspect-video rounded-xl border border-slate-200/80 overflow-hidden hover:scale-105 hover:ring-2 hover:ring-teal-500 hover:border-transparent transition-all duration-200 shadow-sm"
                        >
                          <img
                            src={`${API_URL}/sessions/${sessionId}/snapshots/${snap.id}?token=${mediaToken}`}
                            alt={`Webcam preview`}
                            className="w-full h-full object-cover"
                          />
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

        </div>
      </div>

      {/* Lightbox — overlay */}
      {lightbox && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 p-4 backdrop-blur-md animate-in fade-in duration-200"
          onClick={() => setLightbox(null)}
        >
          <div className="relative max-w-2xl w-full bg-slate-900 border border-slate-800 rounded-3xl p-3 shadow-2xl animate-in zoom-in-95 duration-200" onClick={(e) => e.stopPropagation()}>
            <img
              src={`${API_URL}/sessions/${sessionId}/snapshots/${lightbox.id}?token=${mediaToken}`}
              alt="Webcam capture full size"
              className="w-full rounded-2xl object-cover"
            />
            <div className="mt-4 px-2 flex items-center justify-between">
              <div>
                <p className="text-xs font-bold text-teal-400 uppercase tracking-wider">
                  {lightbox.question_id != null && questionOrderMap[lightbox.question_id] != null
                    ? `Question ${questionOrderMap[lightbox.question_id]}`
                    : "General Screen Capture"
                  }
                </p>
                <p className="text-[10px] text-slate-400 mt-0.5">
                  {new Date(lightbox.captured_at.endsWith("Z") ? lightbox.captured_at : lightbox.captured_at + "Z").toLocaleString()}
                </p>
              </div>
              <button
                onClick={() => setLightbox(null)}
                className="text-xs font-bold text-slate-300 hover:text-white px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 transition-all border border-slate-700/60"
              >
                Close View
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
