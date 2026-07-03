"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { api } from "@/lib/api";
import { saveAuth } from "@/lib/auth";

type State = "loading" | "ready" | "expired" | "completed" | "invalid";

interface ValidateResponse {
  interview_title: string;
  candidate_name: string;
}

interface ClaimResponse {
  access_token: string;
  token_type: string;
  role: "reviewer" | "candidate";
  name: string;
  user_id: number;
  session_id: number;
  interview_title: string;
}

export default function InvitePage() {
  const { token } = useParams<{ token: string }>();
  const router = useRouter();

  const [state, setState] = useState<State>("loading");
  const [info, setInfo] = useState<ValidateResponse | null>(null);
  const [starting, setStarting] = useState(false);
  const [beginError, setBeginError] = useState("");
  const [agreed, setAgreed] = useState(false);

  useEffect(() => {
    api.get<ValidateResponse>(`/auth/validate-invite/${token}`)
      .then((res) => {
        setInfo(res);
        setState("ready");
      })
      .catch((err: Error) => {
        const msg = err.message ?? "";
        if (msg.includes("expired") || msg.includes("410")) setState("expired");
        else if (msg.includes("completed") || msg.includes("409")) setState("completed");
        else setState("invalid");
      });
  }, [token]);

  const begin = async () => {
    if (!info) return;
    setStarting(true);
    setBeginError("");
    try {
      const data = await api.post<ClaimResponse>(`/auth/claim-invite/${token}`);
      saveAuth({
        access_token: data.access_token,
        role: data.role,
        name: data.name,
        user_id: data.user_id,
      });
      router.push(`/interview/${data.session_id}`);
    } catch (err: unknown) {
      setStarting(false);
      const msg = err instanceof Error ? err.message : "";
      if (msg.includes("expired") || msg.includes("410")) setState("expired");
      else if (msg.includes("completed") || msg.includes("409")) setState("completed");
      else setBeginError("Something went wrong. Please try again or contact the recruiter.");
    }
  };

  return (
    <main className="min-h-screen bg-slate-950 flex flex-col items-center justify-center p-6 relative overflow-hidden animate-in fade-in duration-300">
      {/* Background Glow Blobs */}
      <div className="absolute top-1/4 left-1/4 -translate-x-1/2 -translate-y-1/2 w-80 h-80 bg-teal-500/10 rounded-full blur-[120px] pointer-events-none" />
      <div className="absolute bottom-1/4 right-1/4 translate-x-1/2 translate-y-1/2 w-80 h-80 bg-indigo-500/10 rounded-full blur-[120px] pointer-events-none" />

      {/* Header with ZILLIONe logo visible at all times */}
      <header className="w-full absolute top-0 left-0 p-6 flex justify-between items-center border-b border-white/5 bg-slate-950/40 backdrop-blur-md z-20">
        <div className="flex items-center gap-2">
          <img src="/zillione-logo.png" alt="ZILLIONe Logo" className="h-8 object-contain" />
        </div>
        <span className="text-[10px] font-black uppercase tracking-wider text-slate-400">Interview Screen</span>
      </header>

      <div className="w-full max-w-md relative z-10 mt-20">
        {state === "loading" && (
          <div className="bg-slate-900/40 border border-white/10 rounded-2xl p-6 text-center backdrop-blur-xl">
            <div className="inline-block h-6 w-6 rounded-full border-4 border-slate-700 border-t-teal-500 animate-spin mb-3" />
            <p className="text-xs text-slate-400">Validating your invite link…</p>
          </div>
        )}

        {state === "ready" && info && (
          <div className="bg-slate-900/40 border border-white/10 rounded-2xl overflow-hidden backdrop-blur-xl shadow-2xl">
            <div className="border-b border-white/5 bg-slate-950/20 px-6 py-4">
              <p className="text-[10px] font-semibold uppercase tracking-widest text-teal-400 mb-1">Screening Interview</p>
              <h1 className="text-lg font-bold text-white leading-tight">{info.interview_title}</h1>
            </div>
            <div className="px-6 py-5">
              <p className="text-white text-xs mb-1 font-medium">
                Hi <span className="font-semibold text-teal-400">{info.candidate_name}</span>,
              </p>
              <p className="text-slate-400 text-xs mb-4 leading-relaxed">
                I'm your AI interviewer. This is a short, conversational chat &mdash; 3 questions, around 10 minutes total.
              </p>
              
              <div className="mb-4">
                <h2 className="text-[10px] font-bold text-teal-400 mb-1.5 uppercase tracking-wide">What to expect</h2>
                <div className="bg-slate-950/40 rounded-xl border border-white/5 p-3 space-y-2 text-[11px] text-slate-300">
                  <div className="flex items-start gap-2">
                    <span className="text-teal-400 mt-0.5">•</span>
                    <span className="leading-relaxed">Each question appears on screen and is also read aloud.</span>
                  </div>
                  <div className="flex items-start gap-2">
                    <span className="text-teal-400 mt-0.5">•</span>
                    <span className="leading-relaxed">You'll respond by speaking &mdash; just like a normal interview.</span>
                  </div>
                  <div className="flex items-start gap-2">
                    <span className="text-teal-400 mt-0.5">•</span>
                    <span className="leading-relaxed">Take a breath before answering; there's no rush, and no trick questions.</span>
                  </div>
                  <div className="flex items-start gap-2">
                    <span className="text-teal-400 mt-0.5">•</span>
                    <span className="leading-relaxed">Aim for 2&ndash;3 minutes per answer. Speak naturally, in your own words.</span>
                  </div>
                </div>
              </div>

              <div className="bg-amber-500/10 border border-amber-500/20 rounded-xl px-3.5 py-2.5 mb-3 text-[11px] text-amber-200 leading-relaxed">
                <span className="font-semibold text-amber-400">⚠️ Integrity notice: </span>
                This interview uses webcam snapshots and tab-switch detection to verify session integrity. You'll be prompted for camera access before starting &mdash; camera access is required, and you won't be able to proceed without it.
              </div>

              <div className="bg-slate-950/40 border border-white/5 rounded-xl px-3.5 py-2.5 mb-4 text-[11px] text-slate-300 leading-relaxed flex items-center gap-2">
                <span className="text-sm">🔇</span>
                <span>Please make sure you're in a quiet environment &mdash; your answers are recorded via microphone.</span>
              </div>

              <div className="mb-4">
                <h2 className="text-[10px] font-bold text-teal-400 mb-1.5 uppercase tracking-wide">Consent & agreement</h2>
                <p className="text-[11px] text-slate-400 leading-relaxed">
                  By agreeing below, you consent to your information being processed to assess your application and to help improve the safety and quality of our hiring platform.
                </p>
              </div>
              
              {/* Terms and conditions checkbox */}
              <label className="flex items-start gap-2.5 cursor-pointer group mb-5 text-[11px] text-slate-300">
                <input
                  type="checkbox"
                  checked={agreed}
                  onChange={(e) => setAgreed(e.target.checked)}
                  className="mt-0.5 h-3.5 w-3.5 rounded border-white/10 bg-slate-950/30 text-teal-600 focus:ring-teal-500/30 focus:ring-offset-0 focus:outline-none transition-colors"
                />
                <span className="leading-relaxed select-none group-hover:text-white transition-colors">
                  I agree to the <a href="/terms" target="_blank" rel="noopener noreferrer" className="text-teal-400 font-semibold hover:text-teal-300 transition-colors underline cursor-pointer">Terms & Conditions</a>.
                </span>
              </label>

              {beginError && (
                <p className="mb-4 rounded-xl border border-rose-950/30 bg-rose-950/30 px-3.5 py-2 text-xs text-rose-300">
                  {beginError}
                </p>
              )}
              
              <button
                onClick={begin}
                disabled={starting || !agreed}
                className="w-full py-2.5 bg-gradient-to-r from-teal-600 to-teal-700 hover:from-teal-700 hover:to-teal-800 text-white rounded-xl text-xs font-bold shadow-md shadow-teal-500/10 hover:shadow-teal-500/20 active:scale-[0.98] transition-all disabled:opacity-40 cursor-pointer"
              >
                {starting ? "Starting…" : "Begin Interview →"}
              </button>
            </div>
          </div>
        )}

        {state === "expired" && (
          <div className="bg-slate-900/40 border border-white/10 rounded-2xl p-8 text-center backdrop-blur-xl">
            <div className="inline-flex items-center justify-center w-12 h-12 rounded-full bg-amber-500/10 text-amber-400 text-xl mb-4">⏱</div>
            <h2 className="text-base font-bold text-white mb-2">Invite link expired</h2>
            <p className="text-sm text-slate-400 leading-relaxed">
              This invite link is no longer valid. Please contact the recruiter to have a new link sent.
            </p>
          </div>
        )}

        {state === "completed" && (
          <div className="bg-slate-900/40 border border-white/10 rounded-2xl p-8 text-center backdrop-blur-xl">
            <div className="inline-flex items-center justify-center w-12 h-12 rounded-full bg-green-500/10 text-green-400 text-xl mb-4">✓</div>
            <h2 className="text-base font-bold text-white mb-2">Interview already completed</h2>
            <p className="text-sm text-slate-400 leading-relaxed">
              You've already completed this interview. The team will be in touch soon.
            </p>
          </div>
        )}

        {state === "invalid" && (
          <div className="bg-slate-900/40 border border-white/10 rounded-2xl p-8 text-center backdrop-blur-xl">
            <div className="inline-flex items-center justify-center w-12 h-12 rounded-full bg-rose-500/10 text-rose-400 text-xl mb-4">×</div>
            <h2 className="text-base font-bold text-white mb-2">Invalid link</h2>
            <p className="text-sm text-slate-400 leading-relaxed">
              This invite link is not recognised. Please double-check the link or contact the recruiter.
            </p>
          </div>
        )}
      </div>
    </main>
  );
}
