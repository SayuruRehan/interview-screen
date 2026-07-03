"use client";

import { useEffect, useRef, useState } from "react";
import { api } from "@/lib/api";

interface Props {
  questionNumber: number;
  total: number;
  text: string;
}

type AudioState = "loading" | "playing" | "paused" | "error";

export default function QuestionCard({ questionNumber, total, text }: Props) {
  const [audioState, setAudioState] = useState<AudioState>("loading");
  const [errorMsg, setErrorMsg] = useState("");
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const blobUrlRef = useRef<string | null>(null);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setAudioState("loading");
    setErrorMsg("");

    let cancelled = false;

    api.getTtsUrl(text)
      .then((url) => fetch(url))
      .then(async (res) => {
        if (!res.ok) {
          const body = await res.json().catch(() => ({ detail: res.statusText }));
          throw new Error(`TTS ${res.status}: ${body.detail ?? res.statusText}`);
        }
        return res.blob();
      })
      .then((blob) => {
        if (cancelled) return;
        const objectUrl = URL.createObjectURL(blob);
        blobUrlRef.current = objectUrl;

        const audio = new Audio(objectUrl);
        audioRef.current = audio;
        audio.onended = () => setAudioState("paused");

        audio.play()
          .then(() => { if (!cancelled) setAudioState("playing"); })
          .catch(() => { if (!cancelled) setAudioState("paused"); });
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        const msg = err instanceof Error ? err.message : "Failed to load question audio";
        setErrorMsg(msg);
        setAudioState("error");
        console.error("TTS fetch error:", msg);
      });

    return () => {
      cancelled = true;
      if (audioRef.current) { audioRef.current.pause(); audioRef.current.src = ""; }
      if (blobUrlRef.current) { URL.revokeObjectURL(blobUrlRef.current); blobUrlRef.current = null; }
    };
  }, [text]);

  const togglePlay = () => {
    const audio = audioRef.current;
    if (!audio) return;
    if (audioState === "playing") {
      audio.pause();
      setAudioState("paused");
    } else {
      audio.currentTime = 0;
      audio.play().then(() => setAudioState("playing")).catch(console.error);
    }
  };

  const stateIcon = {
    loading: "⏳",
    playing: "🔊",
    paused: "▶️",
    error: "⚠️",
  }[audioState];

  const stateLabel = {
    loading: "Loading audio…",
    playing: "Playing — click to pause",
    paused: "Click to play question",
    error: errorMsg,
  }[audioState];

  return (
    <div className="bg-white rounded-2xl shadow p-6 mb-6">
      <div className="flex items-center justify-between mb-4">
        <span className="text-sm text-gray-400 font-medium">
          Question {questionNumber} of {total}
        </span>
        <button
          onClick={togglePlay}
          disabled={audioState === "loading" || audioState === "error"}
          title={stateLabel}
          className="flex items-center gap-1.5 text-sm px-3 py-1 rounded-full border border-gray-200 hover:border-indigo-400 hover:text-indigo-600 disabled:opacity-40 transition-all"
        >
          <span>{stateIcon}</span>
          <span className="text-gray-500 text-xs">
            {audioState === "playing" ? "Pause" : audioState === "loading" ? "Loading…" : "Play"}
          </span>
        </button>
      </div>

      <p className="text-xl font-semibold text-gray-800 leading-snug">{text}</p>

      {audioState === "error" && (
        <p className="text-red-500 text-xs mt-3">{errorMsg}</p>
      )}
    </div>
  );
}
