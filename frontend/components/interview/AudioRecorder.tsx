"use client";

import { useRef, useState } from "react";
import { api } from "@/lib/api";

interface Props {
  sessionId: number;
  questionId: number;
  onTranscript: (transcript: string, answerId: number) => void;
}

function getBestMimeType(): string {
  const types = ["audio/webm;codecs=opus", "audio/webm", "audio/ogg;codecs=opus", "audio/mp4"];
  return types.find((t) => MediaRecorder.isTypeSupported(t)) ?? "";
}

export default function AudioRecorder({ sessionId, questionId, onTranscript }: Props) {
  const [state, setState] = useState<"idle" | "recording" | "uploading" | "error">("idle");
  const [errorMsg, setErrorMsg] = useState("");
  const [debugInfo, setDebugInfo] = useState("");
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);

  const startRecording = async () => {
    setErrorMsg("");
    setDebugInfo("");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mimeType = getBestMimeType();
      const recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
      setDebugInfo(`Recording as ${recorder.mimeType}`);
      chunksRef.current = [];
      recorder.ondataavailable = (e) => { if (e.data.size > 0) chunksRef.current.push(e.data); };
      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        await uploadAudio(recorder.mimeType);
      };
      mediaRecorderRef.current = recorder;
      recorder.start();
      setState("recording");
    } catch (err) {
      setErrorMsg(`Microphone error: ${err instanceof Error ? err.message : "Access denied"}`);
      setState("error");
    }
  };

  const stopRecording = () => {
    mediaRecorderRef.current?.stop();
    setState("uploading");
  };

  const uploadAudio = async (mimeType: string) => {
    const ext = mimeType.includes("webm") ? "webm" : mimeType.includes("ogg") ? "ogg" : "mp4";
    const blob = new Blob(chunksRef.current, { type: mimeType });
    setDebugInfo(`Sending ${(blob.size / 1024).toFixed(1)} KB as ${ext} to ASR…`);

    const form = new FormData();
    form.append("file", blob, `audio.${ext}`);
    try {
      const res = await api.postForm<{ transcript: string; answer_id: number }>(
        `/answers/${sessionId}/${questionId}`,
        form,
      );
      setDebugInfo("");
      onTranscript(res.transcript, res.answer_id);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Upload failed";
      setErrorMsg(msg);
      setDebugInfo("");
      setState("error");
    }
  };

  return (
    <div className="flex flex-col items-center gap-4">
      {state === "idle" && (
        <button
          onClick={startRecording}
          className="w-20 h-20 rounded-full bg-indigo-600 text-white flex items-center justify-center text-3xl shadow-lg hover:bg-indigo-700 active:scale-95 transition-all"
          title="Start recording"
        >
          🎙
        </button>
      )}
      {state === "recording" && (
        <button
          onClick={stopRecording}
          className="w-20 h-20 rounded-full bg-red-500 text-white flex items-center justify-center text-3xl shadow-lg animate-pulse hover:bg-red-600 active:scale-95 transition-all"
          title="Stop recording"
        >
          ⏹
        </button>
      )}
      {state === "uploading" && (
        <div className="w-20 h-20 rounded-full bg-gray-200 flex items-center justify-center text-2xl">
          ⏳
        </div>
      )}
      {state === "error" && (
        <div className="text-center">
          <p className="text-red-600 text-sm mb-2">{errorMsg}</p>
          <button onClick={() => setState("idle")} className="text-indigo-600 underline text-sm">Try again</button>
        </div>
      )}
      <p className="text-sm text-gray-500">
        {state === "idle" && "Tap the mic to record your answer"}
        {state === "recording" && "Recording… tap to stop"}
        {state === "uploading" && "Transcribing your answer…"}
      </p>
      {debugInfo && <p className="text-xs text-gray-400">{debugInfo}</p>}
    </div>
  );
}
