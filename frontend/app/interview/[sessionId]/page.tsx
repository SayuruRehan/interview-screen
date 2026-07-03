"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { api } from "@/lib/api";
import { clearAuth, getToken } from "@/lib/auth";
import type { FocusEvent, SessionDetail } from "@/lib/types";
import MeetingRoom from "@/components/interview/MeetingRoom";
import MicTest from "@/components/interview/MicTest";

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";

type Phase = "loading" | "intro" | "mic_test" | "meeting" | "submitting" | "done" | "error";

export default function InterviewPage() {
  const { sessionId } = useParams<{ sessionId: string }>();
  const router = useRouter();
  const sid = Number(sessionId);

  const [session, setSession] = useState<SessionDetail | null>(null);
  const [phase, setPhase] = useState<Phase>("loading");
  const [error, setError] = useState("");
  const [videoStream, setVideoStream] = useState<MediaStream | null>(null);
  const [startIndex, setStartIndex] = useState(0);
  const focusEventsRef = useRef<FocusEvent[]>([]);

  useEffect(() => {
    api.get<SessionDetail>(`/sessions/${sid}`)
      .then((s) => {
        setSession(s);
        if (s.status === "completed") {
          setPhase("done");
        } else if (s.status === "in_progress") {
          // Compute first unanswered question so scouting via restart is blocked
          const answeredIds = new Set(
            s.answers.filter((a) => a.transcript !== null).map((a) => a.question_id)
          );
          const firstUnanswered = s.questions.findIndex((q) => !answeredIds.has(q.id));
          setStartIndex(firstUnanswered === -1 ? 0 : firstUnanswered);
          setPhase("mic_test"); // skip intro — resume directly
        } else {
          setPhase("intro"); // pending: normal first-time flow
        }
      })
      .catch((err) => {
        setError(err instanceof Error ? err.message : "Failed to load session");
        setPhase("error");
      });
  }, [sid]);

  // Request video stream when transitioning to meeting phase
  const startInterview = async () => {
    if (session?.status === "pending") {
      await api.post(`/sessions/${sid}/start`).catch(() => {});
    }
    // Request camera separately — mic is handled inside MeetingRoom per question
    try {
      const stream = await navigator.mediaDevices?.getUserMedia({ video: { width: 640, height: 480, facingMode: "user" } });
      setVideoStream(stream);
    } catch {
      setError("Camera access is required to proceed. Please allow camera permission and try again.");
      setPhase("error");
      return;
    }
    setPhase("meeting");
  };

  const addFocusEvent = useCallback((e: FocusEvent) => {
    const last = focusEventsRef.current[focusEventsRef.current.length - 1];
    if (last && last.type === e.type && e.ts - last.ts < 100) return; // dedup
    focusEventsRef.current.push(e);
  }, []);

  const handleSnapshotCapture = useCallback((questionId: number, blob: Blob) => {
    const token = getToken();
    if (!token) return;
    const form = new FormData();
    form.append("file", blob, "snapshot.jpg");
    form.append("question_id", String(questionId));
    fetch(`${API_URL}/sessions/${sid}/snapshots`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}` },
      body: form,
    }).catch(() => {}); // fire and forget
  }, [sid]);

  const submitInterview = async () => {
    setPhase("submitting");
    // Stop video stream
    videoStream?.getTracks().forEach((t) => t.stop());
    // Post proctoring events (ignore errors — never block submit)
    await fetch(`${API_URL}/sessions/${sid}/proctoring`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${getToken()}`,
      },
      body: JSON.stringify({ focus_events: focusEventsRef.current }),
    }).catch(() => {});
    try {
      await api.post(`/sessions/${sid}/submit`);
      clearAuth();
      setPhase("done");
    } catch {
      setError("Submission failed. Please try again.");
      setPhase("error");
    }
  };

  const darkShell = "h-full bg-transparent flex items-center justify-center";

  if (phase === "loading") {
    return (
      <main className={darkShell}>
        <div className="flex flex-col items-center gap-3">
          <div className="h-8 w-8 rounded-full border-4 border-white/10 border-t-teal-400 animate-spin" />
          <p className="text-sm text-slate-500">Loading interview…</p>
        </div>
      </main>
    );
  }

  if (phase === "error") {
    return (
      <main className={darkShell}>
        <div className="text-center max-w-sm px-6">
          <p className="text-red-400 text-sm">{error}</p>
          <p className="mt-2 text-xs text-slate-500">Your progress is saved. Re-enter the interview link to resume from where you left off.</p>
          <button onClick={() => router.back()} className="mt-4 text-xs text-slate-500 hover:text-slate-300 underline underline-offset-2">
            Go back
          </button>
        </div>
      </main>
    );
  }

  if (phase === "submitting") {
    return (
      <main className={darkShell}>
        <div className="flex flex-col items-center gap-4">
          <div className="h-10 w-10 rounded-full border-4 border-white/10 border-t-teal-400 animate-spin" />
          <p className="text-base font-semibold text-white">Submitting your interview…</p>
          <p className="text-xs text-slate-500">Please don't close this tab</p>
        </div>
      </main>
    );
  }

  if (phase === "done") {
    return (
      <main className={darkShell}>
        <div className="text-center max-w-sm px-6">
          <div className="inline-flex items-center justify-center w-16 h-16 rounded-full bg-teal-500/15 border border-teal-400/30 mb-5">
            <svg className="w-8 h-8 text-teal-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
            </svg>
          </div>
          <h1 className="text-xl font-bold text-white mb-2">Interview complete</h1>
          <p className="text-slate-400 text-sm leading-relaxed">
            Thank you for your time. Your responses have been recorded and the team will be in touch shortly.
          </p>
          <p className="mt-6 text-xs text-slate-600">You may close this tab.</p>
        </div>
      </main>
    );
  }

  if (phase === "meeting" && session) {
    return (
      <MeetingRoom
        session={session}
        startIndex={startIndex}
        onComplete={submitInterview}
        videoStream={videoStream}
        addFocusEvent={addFocusEvent}
        onSnapshotCapture={handleSnapshotCapture}
      />
    );
  }

  return (
    <main className="h-full flex flex-col items-center justify-center px-4 py-6 overflow-y-auto bg-transparent">
      <div className="w-full max-w-lg">
        {phase === "mic_test" && <MicTest onConfirmed={startInterview} />}

        {phase === "intro" && session && (
          <div className="bg-slate-900/40 border border-white/10 rounded-2xl overflow-hidden backdrop-blur-xl shadow-2xl w-full">
            <div className="border-b border-white/5 bg-slate-950/20 px-8 py-6">
              <p className="text-xs font-semibold uppercase tracking-widest text-teal-400 mb-1">Screening Interview</p>
              <h1 className="text-xl font-bold text-white leading-tight">{session.interview_title}</h1>
            </div>
            <div className="px-8 py-7">
              <div className="mb-5 text-sm text-slate-400 leading-relaxed">
                <p>You will be asked <span className="text-white font-semibold">{session.questions.length} question{session.questions.length !== 1 ? "s" : ""}</span>. Each question will be read aloud — record your spoken response, then confirm before moving on.</p>
              </div>
              <div className="bg-amber-500/10 border border-amber-500/20 rounded-xl px-4 py-3 mb-5 text-xs text-amber-200 leading-relaxed">
                <span className="font-semibold text-amber-400">Integrity notice: </span>
                This interview uses webcam snapshots and tab-switch detection to verify session integrity. You will be prompted for camera permission before starting. <span className="text-amber-200 font-semibold">Camera access is required</span> — you will not be able to proceed without it.
              </div>
              <p className="text-xs text-slate-500 mb-5 text-center">
                Speak your answers aloud — each question will be read to you
              </p>
              <button
                onClick={() => setPhase("mic_test")}
                className="w-full py-3 bg-gradient-to-r from-teal-600 to-teal-700 hover:from-teal-700 hover:to-teal-800 text-white rounded-xl text-sm font-bold shadow-md shadow-teal-500/10 hover:shadow-teal-500/20 active:scale-[0.98] transition-all disabled:opacity-40 cursor-pointer"
              >
                Check microphone & begin →
              </button>
            </div>
          </div>
        )}
      </div>
    </main>
  );
}
