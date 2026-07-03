"use client";

import { useEffect, useRef, useState } from "react";

interface Props {
  onConfirmed: () => void;
}

type State = "idle" | "recording" | "playing" | "done" | "error";

function getBestMimeType(): string {
  const types = ["audio/webm;codecs=opus", "audio/webm", "audio/ogg;codecs=opus", "audio/mp4"];
  return types.find((t) => MediaRecorder.isTypeSupported(t)) ?? "";
}

export default function MicTest({ onConfirmed }: Props) {
  const [state, setState] = useState<State>("idle");
  const [errorMsg, setErrorMsg] = useState("");
  const chunksRef = useRef<Blob[]>([]);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const objectUrlRef = useRef<string | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    return () => {
      if (objectUrlRef.current) URL.revokeObjectURL(objectUrlRef.current);
      audioRef.current?.pause();
    };
  }, []);

  const startRecording = async () => {
    setErrorMsg("");
    if (!navigator.mediaDevices?.getUserMedia) {
      setErrorMsg("Microphone access is unavailable. This page must be served over HTTPS.");
      setState("error");
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mimeType = getBestMimeType();
      const recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
      chunksRef.current = [];
      recorder.ondataavailable = (e) => { if (e.data.size > 0) chunksRef.current.push(e.data); };
      recorder.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(chunksRef.current, { type: recorder.mimeType });
        if (blob.size === 0) {
          setErrorMsg("No audio was captured. Check your microphone is not muted and try again.");
          setState("error");
          return;
        }
        if (objectUrlRef.current) URL.revokeObjectURL(objectUrlRef.current);
        const url = URL.createObjectURL(blob);
        objectUrlRef.current = url;
        const audio = new Audio(url);
        audioRef.current = audio;
        audio.onended = () => setState("done");
        audio.onerror = () => {
          setErrorMsg("Playback failed. Your browser may not support this audio format.");
          setState("error");
        };
        setState("playing");
        audio.play().catch(() => {
          setErrorMsg("Playback was blocked. Click the play button below to hear your recording.");
          setState("error");
        });
      };
      recorderRef.current = recorder;
      recorder.start(250);
      setState("recording");
    } catch (err) {
      const isDenied = err instanceof DOMException &&
        (err.name === "NotAllowedError" || err.name === "PermissionDeniedError");
      setErrorMsg(
        isDenied
          ? "Microphone permission denied. Allow microphone access in your browser settings."
          : (err instanceof Error ? err.message : "Microphone access denied"),
      );
      setState("error");
    }
  };

  const stopRecording = () => recorderRef.current?.stop();

  const reset = () => {
    audioRef.current?.pause();
    audioRef.current = null;
    if (objectUrlRef.current) { URL.revokeObjectURL(objectUrlRef.current); objectUrlRef.current = null; }
    chunksRef.current = [];
    recorderRef.current = null;
    setErrorMsg("");
    setState("idle");
  };

  return (
    <div className="bg-[#161b22] border border-white/8 rounded-2xl px-8 py-7 text-center">
      <h2 className="text-lg font-bold text-white mb-1">Microphone check</h2>
      <p className="text-slate-400 text-sm mb-6 leading-relaxed">
        Read the phrase below aloud, then listen to the playback to confirm your audio is working.
      </p>

      <div className="bg-white/4 border border-white/8 rounded-xl px-6 py-4 mb-8">
        <p className="text-slate-200 font-medium text-base italic leading-relaxed">
          &ldquo;The quick brown fox jumps over the lazy dog&rdquo;
        </p>
      </div>

      {state === "idle" && (
        <div className="flex flex-col items-center gap-3">
          <button
            onClick={startRecording}
            className="w-16 h-16 rounded-full bg-teal-500/15 border-2 border-teal-400/40 flex items-center justify-center hover:bg-teal-500/25 active:scale-95 transition-all group"
            title="Start recording"
          >
            <svg className="w-6 h-6 text-teal-400" fill="currentColor" viewBox="0 0 24 24">
              <path d="M12 1a4 4 0 014 4v6a4 4 0 01-8 0V5a4 4 0 014-4zm-1 17.93V21h-2v2h6v-2h-2v-2.07A8.001 8.001 0 0020 11h-2a6 6 0 01-12 0H4a8.001 8.001 0 007 6.93z"/>
            </svg>
          </button>
          <p className="text-xs text-slate-500">Tap to start recording</p>
        </div>
      )}

      {state === "recording" && (
        <div className="flex flex-col items-center gap-3">
          <button
            onClick={stopRecording}
            className="w-16 h-16 rounded-full bg-red-500/20 border-2 border-red-400/50 flex items-center justify-center hover:bg-red-500/30 active:scale-95 transition-all"
            title="Stop recording"
          >
            <span className="w-5 h-5 rounded-sm bg-red-400" />
          </button>
          <p className="text-xs text-red-400 font-medium">Recording… tap to stop</p>
          <div className="flex gap-1">
            {[0,1,2,3].map(i => (
              <span key={i} className="h-1 w-4 rounded-full bg-red-400/50 animate-pulse" style={{ animationDelay: `${i * 100}ms` }} />
            ))}
          </div>
        </div>
      )}

      {state === "playing" && (
        <div className="flex flex-col items-center gap-3">
          <div className="w-16 h-16 rounded-full bg-slate-800 border border-white/10 flex items-center justify-center animate-pulse">
            <svg className="w-6 h-6 text-slate-300" fill="currentColor" viewBox="0 0 24 24">
              <path d="M3 9v6h4l5 5V4L7 9H3zm13.5 3c0-1.77-1.02-3.29-2.5-4.03v8.05c1.48-.73 2.5-2.25 2.5-4.02z"/>
            </svg>
          </div>
          <p className="text-xs text-slate-400">Playing back your recording…</p>
        </div>
      )}

      {state === "done" && (
        <div className="flex flex-col items-center gap-4">
          <p className="text-sm text-slate-300 font-medium">Did you hear yourself clearly?</p>
          <div className="flex gap-3">
            <button
              onClick={onConfirmed}
              className="px-6 py-2.5 bg-slate-900 border border-white/10 text-white rounded-xl text-sm font-semibold hover:bg-slate-800 transition-colors"
            >
              Yes, begin interview
            </button>
            <button
              onClick={reset}
              className="px-6 py-2.5 bg-white/5 border border-white/10 text-slate-300 rounded-xl text-sm font-semibold hover:bg-white/8 transition-colors"
            >
              Try again
            </button>
          </div>
        </div>
      )}

      {state === "error" && (
        <div className="flex flex-col items-center gap-3">
          <p className="text-red-400 text-sm text-center max-w-xs">{errorMsg}</p>
          <div className="flex gap-3">
            {objectUrlRef.current && (
              <button
                onClick={() => {
                  const audio = new Audio(objectUrlRef.current!);
                  audioRef.current = audio;
                  audio.onended = () => setState("done");
                  setState("playing");
                  audio.play().catch(() => setState("done"));
                }}
                className="px-5 py-2 bg-teal-600/20 border border-teal-400/30 text-teal-300 rounded-xl text-sm font-semibold hover:bg-teal-600/30 transition-colors"
              >
                Play recording
              </button>
            )}
            <button onClick={reset} className="px-5 py-2 bg-white/5 border border-white/10 text-slate-300 rounded-xl text-sm font-semibold hover:bg-white/8 transition-colors">
              Try again
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
