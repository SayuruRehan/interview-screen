"use client";

import { useEffect, useRef, useState } from "react";
import { api } from "@/lib/api";
import type { FocusEvent, SessionDetail } from "@/lib/types";

interface Props {
  session: SessionDetail;
  onComplete: () => Promise<void> | void;
  startIndex?: number;
  videoStream?: MediaStream | null;
  addFocusEvent?: (e: FocusEvent) => void;
  onSnapshotCapture?: (questionId: number, blob: Blob) => void;
}

type Phase =
  | "speaking"
  | "audio_error"
  | "countdown"
  | "recording"
  | "transcribing"
  | "confirming"
  | "submitting"
  | "error";

interface Message {
  id: string;
  role: "ai" | "candidate";
  text: string;
  questionIndex: number;
}

function getBestMimeType(): string {
  const types = ["audio/webm;codecs=opus", "audio/webm", "audio/ogg;codecs=opus", "audio/mp4"];
  return types.find((type) => MediaRecorder.isTypeSupported(type)) ?? "";
}

function formatElapsed(seconds: number): string {
  const mins = Math.floor(seconds / 60).toString().padStart(2, "0");
  const secs = (seconds % 60).toString().padStart(2, "0");
  return `${mins}:${secs}`;
}

export default function MeetingRoom({ session, onComplete, startIndex, videoStream, addFocusEvent, onSnapshotCapture }: Props) {
  const [currentIndex, setCurrentIndex] = useState(startIndex ?? 0);
  const [phase, setPhase] = useState<Phase>("speaking");
  const [countdown, setCountdown] = useState(3);
  const [conversation, setConversation] = useState<Message[]>([]);
  const [elapsed, setElapsed] = useState(0);
  const [errorMsg, setErrorMsg] = useState("");

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const blobUrlRef = useRef<string | null>(null);
  const countdownRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const advanceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const startedQuestionRef = useRef<number | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const snapshotTimerRefs = useRef<ReturnType<typeof setTimeout>[]>([]);

  const question = session.questions[currentIndex];
  const isRecording = phase === "recording";

  // Elapsed timer
  useEffect(() => {
    const timer = setInterval(() => setElapsed((v) => v + 1), 1000);
    return () => clearInterval(timer);
  }, []);

  // Scroll to bottom on new messages
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [conversation, phase]);

  // Attach video stream to video element
  useEffect(() => {
    if (videoRef.current && videoStream) {
      videoRef.current.srcObject = videoStream;
    }
  }, [videoStream]);

  // Focus / visibility event tracking
  useEffect(() => {
    if (!addFocusEvent) return;
    const onHide = () => addFocusEvent({ type: "hide", ts: Date.now() });
    const onShow = () => addFocusEvent({ type: "show", ts: Date.now() });
    const onVisChange = () => (document.hidden ? onHide() : onShow());
    document.addEventListener("visibilitychange", onVisChange);
    window.addEventListener("blur", onHide);
    window.addEventListener("focus", onShow);
    return () => {
      document.removeEventListener("visibilitychange", onVisChange);
      window.removeEventListener("blur", onHide);
      window.removeEventListener("focus", onShow);
    };
  }, [addFocusEvent]);

  // Camera kill-switch — if the video track ends mid-interview, block immediately
  useEffect(() => {
    if (!videoStream) return;
    const tracks = videoStream.getVideoTracks();
    if (tracks.length === 0) return;

    const handleEnded = () => {
      if (mediaRecorderRef.current?.state === "recording") mediaRecorderRef.current.stop();
      stopAudio();
      clearCountdown();
      clearAdvanceTimer();
      setErrorMsg("Camera was disabled. Camera access is required — please reload and allow camera permission to continue.");
      setPhase("error");
    };

    tracks.forEach((t) => t.addEventListener("ended", handleEnded));
    return () => tracks.forEach((t) => t.removeEventListener("ended", handleEnded));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [videoStream]);

  // Per-question: play audio + schedule snapshots
  useEffect(() => {
    if (!question || startedQuestionRef.current === currentIndex) return;
    startedQuestionRef.current = currentIndex;
    setConversation((items) => [
      ...items,
      { id: `ai-${question.id}`, role: "ai", text: question.text, questionIndex: currentIndex },
    ]);
    playQuestionAudio(question.text);

    // Clear previous snapshot timers then schedule 2 random captures for this question
    snapshotTimerRefs.current.forEach(clearTimeout);
    snapshotTimerRefs.current = [];
    if (videoStream && onSnapshotCapture) {
      const delays = [
        2000 + Math.random() * 8000,
        15000 + Math.random() * 10000,
      ];
      delays.forEach((delay) => {
        const tid = setTimeout(() => captureSnapshot(question.id), delay);
        snapshotTimerRefs.current.push(tid);
      });
    }

    return () => { clearCountdown(); clearAdvanceTimer(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentIndex, question?.id]);

  function captureSnapshot(questionId: number) {
    if (!videoRef.current || !videoStream || !onSnapshotCapture) return;
    const video = videoRef.current;
    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth || 320;
    canvas.height = video.videoHeight || 240;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.drawImage(video, 0, 0);
    canvas.toBlob((blob) => {
      if (blob) onSnapshotCapture(questionId, blob);
    }, "image/jpeg", 0.85);
  }

  function clearCountdown() {
    if (countdownRef.current) { clearInterval(countdownRef.current); countdownRef.current = null; }
  }
  function clearAdvanceTimer() {
    if (advanceRef.current) { clearTimeout(advanceRef.current); advanceRef.current = null; }
  }
  function stopAudio() {
    if (audioRef.current) { audioRef.current.pause(); audioRef.current.src = ""; audioRef.current = null; }
    if (blobUrlRef.current) { URL.revokeObjectURL(blobUrlRef.current); blobUrlRef.current = null; }
  }

  async function playQuestionAudio(text: string) {
    stopAudio(); clearCountdown();
    setPhase("speaking"); setErrorMsg("");
    try {
      const ttsUrl = await api.getTtsUrl(text);
      const response = await fetch(ttsUrl);
      if (!response.ok) {
        const body = await response.json().catch(() => ({ detail: response.statusText }));
        throw new Error(body.detail ?? response.statusText);
      }
      const blob = await response.blob();
      const objectUrl = URL.createObjectURL(blob);
      blobUrlRef.current = objectUrl;
      const audio = new Audio(objectUrl);
      audioRef.current = audio;
      audio.onended = beginCountdown;
      await audio.play();
    } catch (error) {
      setErrorMsg(error instanceof Error ? error.message : "Question audio could not be played");
      setPhase("audio_error");
    }
  }

  async function retryAudio() {
    if (audioRef.current) {
      setPhase("speaking"); setErrorMsg("");
      try { audioRef.current.currentTime = 0; await audioRef.current.play(); return; } catch {}
    }
    await playQuestionAudio(question.text);
  }

  function beginCountdown() {
    clearCountdown();
    setPhase("countdown");
    let value = 3;
    setCountdown(value);
    countdownRef.current = setInterval(() => {
      value -= 1;
      setCountdown(value);
      if (value <= 0) { clearCountdown(); void startRecording(); }
    }, 1000);
  }

  async function startRecording() {
    clearAdvanceTimer(); setErrorMsg("");
    if (!navigator.mediaDevices?.getUserMedia) {
      setErrorMsg("Microphone access is unavailable. This page must be served over HTTPS.");
      setPhase("error");
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mimeType = getBestMimeType();
      const recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
      streamRef.current = stream;
      chunksRef.current = [];
      recorder.ondataavailable = (e) => { if (e.data.size > 0) chunksRef.current.push(e.data); };
      recorder.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
        void uploadAudio(recorder.mimeType);
      };
      mediaRecorderRef.current = recorder;
      recorder.start(1000);
      setPhase("recording");
    } catch (error) {
      const isDenied = error instanceof DOMException &&
        (error.name === "NotAllowedError" || error.name === "PermissionDeniedError");
      setErrorMsg(
        isDenied
          ? "Microphone permission denied. Allow microphone access in your browser settings and reload."
          : (error instanceof Error ? error.message : "Microphone access failed"),
      );
      setPhase("error");
    }
  }

  function stopRecording() {
    if (mediaRecorderRef.current?.state === "recording") {
      setPhase("transcribing");
      mediaRecorderRef.current.stop();
    }
  }

  async function uploadAudio(mimeType: string) {
    const ext = mimeType.includes("webm") ? "webm" : mimeType.includes("ogg") ? "ogg" : "mp4";
    const blob = new Blob(chunksRef.current, { type: mimeType });
    if (blob.size === 0) {
      setErrorMsg("No audio was captured. Check your microphone and try again.");
      setPhase("error");
      return;
    }
    const form = new FormData();
    form.append("file", blob, `audio.${ext}`);
    try {
      const result = await api.postForm<{ transcript: string; answer_id: number }>(
        `/answers/${session.id}/${question.id}`, form,
      );
      setConversation((items) => [
        ...items.filter((m) => !(m.role === "candidate" && m.questionIndex === currentIndex)),
        { id: `candidate-${question.id}-${result.answer_id}`, role: "candidate", text: result.transcript, questionIndex: currentIndex },
      ]);
      setPhase("confirming");
      advanceRef.current = setTimeout(() => { void advanceQuestion(); }, 2500);
    } catch (error) {
      setErrorMsg(error instanceof Error ? error.message : "Transcription failed");
      setPhase("error");
    }
  }

  async function advanceQuestion() {
    clearAdvanceTimer();
    if (currentIndex + 1 >= session.questions.length) {
      setPhase("submitting");
      await onComplete();
      return;
    }
    setCurrentIndex((v) => v + 1);
  }

  useEffect(() => {
    return () => {
      stopAudio(); clearCountdown(); clearAdvanceTimer();
      snapshotTimerRefs.current.forEach(clearTimeout);
      if (mediaRecorderRef.current?.state === "recording") mediaRecorderRef.current.stop();
      streamRef.current?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  const statusLabel = {
    speaking: "AI interviewer is speaking…",
    audio_error: "Audio issue — action needed",
    countdown: `Recording begins in ${countdown}`,
    recording: "Recording your answer",
    transcribing: "Transcribing…",
    confirming: "Transcript captured",
    submitting: "Submitting interview…",
    error: "Something went wrong",
  }[phase];

  const progressDots = session.questions.map((_, i) => (
    <div
      key={i}
      className={`h-1.5 rounded-full transition-all ${
        i < currentIndex ? "bg-teal-400 w-6" : i === currentIndex ? "bg-white w-6" : "bg-white/20 w-3"
      }`}
    />
  ));

  return (
    <main className="h-full overflow-hidden bg-transparent text-slate-100 flex flex-col relative animate-in fade-in duration-300">

      {/* PiP camera preview */}
      {videoStream && (
        <div className="absolute top-4 left-4 z-20 shadow-2xl">
          <div className="relative">
            <video
              ref={videoRef}
              autoPlay
              muted
              playsInline
              className="w-28 rounded-xl border border-white/10 object-cover opacity-90 shadow-md"
              style={{ aspectRatio: "4/3" }}
            />
            {/* Active camera badge */}
            <div className="absolute bottom-1.5 right-1.5 bg-slate-950/85 border border-green-500/30 rounded-md px-1.5 py-0.5 flex items-center gap-1 text-[8px] font-bold text-green-400">
              <span className="h-1.5 w-1.5 rounded-full bg-green-400 animate-pulse" />
              Live
            </div>
          </div>
        </div>
      )}

      {/* ── Top bar ── */}
      <header className="shrink-0 flex items-center justify-between px-6 py-3 border-b border-white/5 bg-slate-950/20 backdrop-blur-md">
        <div className="flex items-center gap-3 min-w-0">
          <p className="text-sm font-semibold text-white truncate">{session.interview_title}</p>
          <span className="hidden sm:flex items-center gap-1.5">
            {progressDots}
          </span>
        </div>
        <div className="flex items-center gap-4 text-xs text-slate-400 shrink-0">
          <span className="hidden sm:flex items-center gap-1.5">
            <span className={`h-1.5 w-1.5 rounded-full ${isRecording ? "bg-red-400 animate-pulse" : "bg-slate-600"}`} />
            {isRecording ? "Live" : "Ready"}
          </span>
          {videoStream && (
            <span className="flex items-center gap-1 text-slate-500">
              <span className="h-1.5 w-1.5 rounded-full bg-green-400" />
              Cam
            </span>
          )}
          <span className="font-mono text-slate-300">{formatElapsed(elapsed)}</span>
          <span className="text-slate-500">Q {currentIndex + 1}/{session.questions.length}</span>
        </div>
      </header>

      {/* ── Body ── */}
      <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-[1fr_360px]">

        {/* Left: AI + question */}
        <div className="flex flex-col items-center justify-center px-6 py-4 gap-5 min-h-0 overflow-y-auto w-full custom-scrollbar">

          {/* Avatar */}
          <div className="relative flex items-center justify-center">
            {/* Pulsing outer aura */}
            <div className={`absolute w-32 h-32 rounded-full blur-xl opacity-40 transition-all duration-1000 ${
              isRecording 
                ? "bg-rose-500 animate-pulse" 
                : phase === "speaking" 
                  ? "bg-teal-400 animate-pulse" 
                  : "bg-indigo-500"
            }`} />
            
            {phase === "speaking" && (
              <span className="absolute inset-0 rounded-full border border-teal-400/40 animate-ping" style={{ width: 110, height: 110, top: -7, left: -7 }} />
            )}
            {isRecording && (
              <span className="absolute rounded-full border border-rose-500/40 animate-ping" style={{ width: 120, height: 120, top: -12, left: -12 }} />
            )}
            
            {/* Core Orb */}
            <div className={`relative w-24 h-24 rounded-full flex flex-col items-center justify-center border transition-all duration-500 shadow-2xl ${
              isRecording
                ? "bg-gradient-to-br from-rose-950/60 to-slate-900/60 border-rose-500/40 text-rose-200"
                : phase === "speaking"
                  ? "bg-gradient-to-br from-teal-950/60 to-slate-900/60 border-teal-500/40 text-teal-200"
                  : "bg-gradient-to-br from-slate-900 to-slate-950 border-white/10 text-slate-300"
            }`}>
              {/* Dynamic Icon */}
              {phase === "speaking" ? (
                <svg className="w-8 h-8 text-teal-400 animate-bounce" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M19 11a7 7 0 01-7 7m0 0a7 7 0 01-7-7m7 7v4m0 0H8m4 0h4m-4-8a3 3 0 01-3-3V5a3 3 0 116 0v6a3 3 0 01-3 3z" />
                </svg>
              ) : isRecording ? (
                <div className="flex items-center gap-1">
                  <span className="h-4 w-1 bg-rose-400 rounded-full animate-bounce" style={{ animationDelay: "0ms" }} />
                  <span className="h-6 w-1 bg-rose-400 rounded-full animate-bounce" style={{ animationDelay: "150ms" }} />
                  <span className="h-4 w-1 bg-rose-400 rounded-full animate-bounce" style={{ animationDelay: "300ms" }} />
                </div>
              ) : (
                <svg className="w-8 h-8 text-slate-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M9.75 17L9 20l-1 1h8l-1-1-.75-3M3 13h18M5 17h14a2 2 0 002-2V5a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
                </svg>
              )}
              <span className={`text-[10px] font-black uppercase tracking-widest mt-1.5 ${
                isRecording ? "text-rose-400" : phase === "speaking" ? "text-teal-400" : "text-slate-400"
              }`}>
                {isRecording ? "Rec" : phase === "speaking" ? "AI Voice" : "Interviewer"}
              </span>
            </div>
          </div>

          {/* Status chip */}
          <div className="flex flex-col items-center gap-1.5">
            <div className={`px-3 py-1 rounded-full border text-xs font-semibold flex items-center gap-2 ${
              isRecording
                ? "bg-rose-500/10 border-rose-500/20 text-rose-300 animate-pulse"
                : phase === "speaking"
                  ? "bg-teal-500/10 border-teal-500/20 text-teal-300"
                  : "bg-slate-950/40 border-white/5 text-slate-400"
            }`}>
              <span className={`h-1.5 w-1.5 rounded-full ${
                isRecording ? "bg-rose-400" : phase === "speaking" ? "bg-teal-400" : "bg-slate-500"
              }`} />
              {statusLabel}
            </div>
            {phase === "countdown" && (
              <p className="text-4xl font-black text-teal-400 tabular-nums tracking-wider animate-ping">{countdown}</p>
            )}
          </div>

          {/* Question card */}
          <div className="w-full max-w-xl rounded-2xl border border-white/10 bg-slate-900/40 px-6 py-5 backdrop-blur-xl shadow-2xl relative overflow-hidden group hover:border-teal-500/30 transition-all duration-300">
            {/* Subtle glow border */}
            <div className="absolute top-0 left-0 w-1 h-full bg-teal-500/50" />
            <p className="text-[10px] font-bold uppercase tracking-widest text-teal-400 mb-2">
              Question {currentIndex + 1} of {session.questions.length}
            </p>
            <p className="text-base font-semibold text-white leading-relaxed">{question.text}</p>
          </div>

          {/* Error Banner */}
          {errorMsg && (
            <div className="w-full max-w-md bg-rose-500/10 border border-rose-500/20 rounded-xl px-4 py-2.5 flex items-center gap-2.5 text-xs text-rose-300 shadow-md">
              <span className="text-base shrink-0">⚠️</span>
              <p className="leading-relaxed">{errorMsg}</p>
            </div>
          )}

          {phase === "audio_error" && (
            <div className="flex gap-3">
              <button
                onClick={retryAudio}
                className="px-5 py-2 bg-gradient-to-r from-teal-600 to-teal-700 hover:from-teal-700 hover:to-teal-800 text-white rounded-xl text-xs font-bold shadow-md shadow-teal-500/10 hover:shadow-teal-500/20 active:scale-[0.98] transition-all cursor-pointer"
              >
                Play question
              </button>
              <button
                onClick={beginCountdown}
                className="px-5 py-2 bg-slate-950/40 border border-white/10 text-xs font-bold text-slate-300 rounded-xl hover:bg-white/5 active:scale-[0.98] transition-all cursor-pointer"
              >
                Skip to recording
              </button>
            </div>
          )}
        </div>

        {/* Right: Conversation log */}
        <aside className="hidden lg:flex flex-col min-h-0 border-l border-white/5 bg-slate-950/40 backdrop-blur-md">
          <div className="shrink-0 px-5 py-3.5 border-b border-white/5 bg-slate-950/20">
            <p className="text-xs font-semibold uppercase tracking-widest text-slate-500">Transcript</p>
          </div>
          <div className="flex-1 min-h-0 overflow-y-auto px-4 py-4 space-y-3">
            {conversation.length === 0 && (
              <p className="text-xs text-slate-600 text-center py-6">Messages will appear here as the interview progresses</p>
            )}
            {conversation.map((msg) => (
              <div key={msg.id} className={`flex ${msg.role === "candidate" ? "justify-end" : "justify-start"}`}>
                <div className={`max-w-[88%] rounded-2xl px-4 py-3 text-xs leading-relaxed ${
                  msg.role === "candidate"
                    ? "bg-teal-600/20 text-teal-100 border border-teal-500/20 shadow-md"
                    : "bg-slate-900/60 text-slate-200 border border-white/5 shadow-md"
                }`}>
                  <p className={`text-[9px] font-black uppercase tracking-wider mb-1 ${
                    msg.role === "candidate" ? "text-teal-400" : "text-slate-400"
                  }`}>
                    {msg.role === "ai" ? "Interviewer" : "You"}
                  </p>
                  {msg.text}
                </div>
              </div>
            ))}
            <div ref={bottomRef} />
          </div>
        </aside>
      </div>

      {/* ── Footer action bar ── */}
      {isRecording && (
        <footer className="shrink-0 flex items-center justify-center py-4 border-t border-white/5 bg-slate-950/40 backdrop-blur-md">
          <button
            onClick={stopRecording}
            className="flex items-center gap-3 px-8 py-3 rounded-full bg-red-500 hover:bg-red-600 text-white font-bold text-xs shadow-lg shadow-red-900/40 transition-all active:scale-95 cursor-pointer"
          >
            <span className="h-2 w-2 rounded-sm bg-white animate-pulse" />
            Stop Recording
          </button>
        </footer>
      )}
    </main>
  );
}
