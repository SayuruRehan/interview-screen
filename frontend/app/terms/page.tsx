"use client";

import Link from "next/link";

export default function TermsPage() {
  const closeTab = () => {
    if (typeof window !== "undefined") {
      window.close();
    }
  };

  return (
    <main className="min-h-screen bg-slate-950 flex flex-col items-center justify-center p-6 relative overflow-hidden animate-in fade-in duration-300">
      {/* Background Glow Blobs */}
      <div className="absolute top-1/4 left-1/4 -translate-x-1/2 -translate-y-1/2 w-96 h-96 bg-teal-500/10 rounded-full blur-[140px] pointer-events-none" />
      <div className="absolute bottom-1/4 right-1/4 translate-x-1/2 translate-y-1/2 w-96 h-96 bg-indigo-500/10 rounded-full blur-[140px] pointer-events-none" />

      {/* Header with ZILLIONe logo */}
      <header className="w-full absolute top-0 left-0 p-6 flex justify-between items-center border-b border-white/5 bg-slate-950/40 backdrop-blur-md z-20">
        <div className="flex items-center gap-2">
          <img src="/zillione-logo.png" alt="ZILLIONe Logo" className="h-8 object-contain" />
        </div>
        <span className="text-[10px] font-black uppercase tracking-wider text-slate-400">Terms & Conditions</span>
      </header>

      <div className="w-full max-w-2xl relative z-10 mt-24 mb-12">
        <div className="bg-slate-900/40 border border-white/10 rounded-2xl overflow-hidden backdrop-blur-xl shadow-2xl">
          <div className="border-b border-white/5 bg-slate-950/20 px-8 py-6">
            <h1 className="text-xl font-bold text-white tracking-tight">Terms & Conditions</h1>
            <p className="text-xs text-teal-400 mt-1 uppercase font-semibold tracking-wider">AI Screening Interview</p>
          </div>

          <div className="px-8 py-6 space-y-5 text-sm text-slate-300 max-h-[60vh] overflow-y-auto custom-scrollbar">
            <div className="text-xs text-slate-400 border-b border-white/5 pb-3">
              <p className="font-semibold text-slate-300">Last updated: 19 June 2026</p>
              <p className="mt-1 leading-relaxed">
                By proceeding with this AI-assisted screening interview (&ldquo;Interview&rdquo;), you agree to the following terms with Zillione Technologies (Pvt) Ltd.
              </p>
            </div>

            <ol className="space-y-4 list-decimal pl-4 text-xs text-slate-300">
              <li className="leading-relaxed">
                <span className="font-bold text-white">Acceptance</span> &mdash; Ticking the consent box and clicking &ldquo;Begin Interview&rdquo; confirms you accept these terms. If you don't agree, don't proceed.
              </li>
              <li className="leading-relaxed">
                <span className="font-bold text-white">Eligibility</span> &mdash; You're at least 18, you're the person who applied, and the information you provide is truthful and your own.
              </li>
              <li className="leading-relaxed">
                <span className="font-bold text-white">Use of AI</span> &mdash; An AI conducts the Interview, records and transcribes your responses, and helps assess them. A human reviews AI outputs before any hiring decision is made.
              </li>
              <li className="leading-relaxed">
                <span className="font-bold text-white">Session integrity</span> &mdash; We record audio, take periodic webcam snapshots, detect tab-switching, and log basic device info. Camera and microphone access are required.
              </li>
              <li className="leading-relaxed">
                <span className="font-bold text-white">Data we collect</span> &mdash; Your application details, audio recordings and transcripts, webcam snapshots, and session activity logs.
              </li>
              <li className="leading-relaxed">
                <span className="font-bold text-white">How we use it</span> &mdash; Only to assess your application, verify session integrity, and improve our hiring platform. We don't sell your data or use it to train third-party AI.
              </li>
              <li className="leading-relaxed">
                <span className="font-bold text-white">Retention</span> &mdash; Kept for the active hiring process and a reasonable period after, then deleted or anonymized.
              </li>
              <li className="leading-relaxed">
                <span className="font-bold text-white">Confidentiality</span> &mdash; Interview questions and materials are Zillione's property. Don't record, copy, or share them.
              </li>
              <li className="leading-relaxed">
                <span className="font-bold text-white">Honest participation</span> &mdash; Complete the Interview yourself &mdash; no impersonation, scripts, external AI tools (e.g. ChatGPT, Copilot, Gemini), or help from others. Violations may lead to disqualification.
              </li>
              <li className="leading-relaxed">
                <span className="font-bold text-white">No employment guarantee</span> &mdash; Completing the Interview doesn't guarantee a job offer or next round.
              </li>
              <li className="leading-relaxed">
                <span className="font-bold text-white">Third parties</span> &mdash; We use trusted providers (e.g. cloud and AI infrastructure) bound by confidentiality and data protection obligations.
              </li>
              <li className="leading-relaxed">
                <span className="font-bold text-white">Changes</span> &mdash; These terms may be updated. The version in force when you take your Interview applies.
              </li>
              <li className="leading-relaxed">
                <span className="font-bold text-white">Contact</span> &mdash; <a href="https://www.zillione.com/contact" target="_blank" rel="noopener noreferrer" className="text-teal-400 hover:underline">www.zillione.com</a> &mdash; Zillione Technologies (Pvt) Ltd.
              </li>
            </ol>
          </div>

          <div className="border-t border-white/5 bg-slate-950/20 px-8 py-5 flex justify-end gap-3">
            <button
              onClick={closeTab}
              className="px-5 py-2 bg-slate-800 hover:bg-slate-700 text-white rounded-xl text-xs font-semibold cursor-pointer transition-colors"
            >
              Close Window
            </button>
          </div>
        </div>
      </div>
    </main>
  );
}
