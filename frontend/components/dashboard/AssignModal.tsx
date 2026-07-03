"use client";

import { useEffect, useState, useRef } from "react";
import { api } from "@/lib/api";
import type { Interview } from "@/lib/types";

interface Props {
  onClose: () => void;
  onAssigned: () => void;
}

export default function AssignModal({ onClose, onAssigned }: Props) {
  const [interviews, setInterviews] = useState<Interview[]>([]);
  const [interviewId, setInterviewId] = useState<number | "">("");
  const [candidateName, setCandidateName] = useState("");
  const [candidateEmail, setCandidateEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [loadingOptions, setLoadingOptions] = useState(true);
  const [error, setError] = useState("");
  const [inviteUrl, setInviteUrl] = useState("");
  const [copied, setCopied] = useState(false);

  const [dropdownOpen, setDropdownOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    api.get<Interview[]>("/interviews")
      .then(setInterviews)
      .catch(() => setError("Failed to load interviews."))
      .finally(() => setLoadingOptions(false));
  }, []);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setDropdownOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, []);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!interviewId || !candidateEmail || !candidateName) return;
    setError("");
    setLoading(true);
    try {
      const session = await api.post<{ invite_url?: string }>("/sessions", {
        interview_id: interviewId,
        candidate_email: candidateEmail,
        candidate_name: candidateName,
      });
      if (session.invite_url) {
        setInviteUrl(session.invite_url);
      }
      onAssigned();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to send invite");
    } finally {
      setLoading(false);
    }
  };

  const copyLink = async () => {
    await navigator.clipboard.writeText(inviteUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="fixed inset-0 bg-slate-950/45 backdrop-blur-xs flex items-center justify-center z-50 p-4 animate-in fade-in duration-200">
      <div className="bg-white rounded-3xl shadow-2xl w-full max-w-md border border-slate-100/80 animate-in zoom-in-95 duration-200">
 
        {/* Header */}
        <div className="flex items-center justify-between px-8 py-6 border-b border-slate-100">
          <div>
            <h2 className="text-lg font-black text-slate-900 tracking-tight">Add Candidate</h2>
            <p className="text-xs text-slate-400 mt-1">An invite link will be emailed automatically</p>
          </div>
          <button 
            onClick={onClose} 
            className="text-slate-400 hover:text-slate-700 h-8 w-8 rounded-lg flex items-center justify-center hover:bg-slate-50 text-xl leading-none transition-all"
          >
            ×
          </button>
        </div>
 
        {inviteUrl ? (
          /* Success state */
          <div className="px-8 py-8 space-y-6">
            <div className="flex items-start gap-3.5 bg-emerald-50/50 border border-emerald-100 rounded-2xl p-4">
              <span className="flex items-center justify-center w-8 h-8 rounded-full bg-emerald-500 text-white text-sm font-bold shrink-0 shadow-sm shadow-emerald-500/10">✓</span>
              <div>
                <p className="text-sm font-bold text-slate-900">Invite sent to {candidateEmail}</p>
                <p className="text-xs text-slate-500 mt-0.5">They will receive an email containing their secure interview session link.</p>
              </div>
            </div>
 
            <div className="bg-slate-50/80 rounded-2xl border border-slate-200/60 p-4">
              <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-2">Backup link</p>
              <p className="text-xs text-slate-600 break-all font-mono leading-relaxed bg-white border border-slate-100 rounded-lg p-2.5">{inviteUrl}</p>
            </div>
 
            <div className="flex gap-3 pt-1">
              <button
                onClick={copyLink}
                className={`flex-1 py-2.5 rounded-xl text-sm font-bold transition-all ${
                  copied
                    ? "bg-emerald-600 text-white shadow-md shadow-emerald-500/10"
                    : "bg-slate-950 text-white hover:bg-slate-800 shadow-md shadow-slate-900/10"
                }`}
              >
                {copied ? "✓ Copied!" : "Copy Link"}
              </button>
              <button
                onClick={onClose}
                className="flex-1 py-2.5 border border-slate-200 rounded-xl text-sm font-bold text-slate-600 hover:bg-slate-50 hover:border-slate-300 transition-all"
              >
                Done
              </button>
            </div>
          </div>
        ) : (
          /* Form state */
          <form onSubmit={submit} className="px-8 py-6 space-y-5">
            {loadingOptions && (
              <div className="flex items-center gap-2 py-2">
                <span className="h-4 w-4 rounded-full border-2 border-slate-300 border-t-slate-600 animate-spin" />
                <p className="text-xs text-slate-400 font-bold uppercase tracking-wider">Loading tracks…</p>
              </div>
            )}
 
            <div className="space-y-1.5">
              <label className="block text-[10px] font-black uppercase tracking-wider text-slate-400">Full Name</label>
              <input
                required
                type="text"
                value={candidateName}
                onChange={(e) => setCandidateName(e.target.value)}
                placeholder="Jane Smith"
                className="w-full border border-slate-200 rounded-xl px-3.5 py-2.5 text-sm text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-teal-500/35 focus:border-teal-500 hover:border-slate-300 bg-white"
              />
            </div>
 
            <div className="space-y-1.5">
              <label className="block text-[10px] font-black uppercase tracking-wider text-slate-400">Email Address</label>
              <input
                required
                type="email"
                value={candidateEmail}
                onChange={(e) => setCandidateEmail(e.target.value)}
                placeholder="jane@company.com"
                className="w-full border border-slate-200 rounded-xl px-3.5 py-2.5 text-sm text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-teal-500/35 focus:border-teal-500 hover:border-slate-300 bg-white"
              />
            </div>
 
            <div className="space-y-1.5 relative" ref={dropdownRef}>
              <label className="block text-[10px] font-black uppercase tracking-wider text-slate-400">Interview Track</label>
              
              <button
                type="button"
                onClick={() => !loadingOptions && interviews.length > 0 && setDropdownOpen(!dropdownOpen)}
                disabled={loadingOptions || interviews.length === 0}
                className={`w-full border text-left rounded-xl px-3.5 py-2.5 text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-teal-500/35 focus:border-teal-500 bg-white disabled:bg-slate-50 disabled:text-slate-400 flex items-center justify-between transition-all duration-200 cursor-pointer disabled:cursor-not-allowed ${
                  dropdownOpen 
                    ? "border-teal-500 ring-2 ring-teal-500/35 shadow-sm" 
                    : "border-slate-200 hover:border-slate-300"
                }`}
              >
                <span className="truncate">
                  {interviews.length === 0 
                    ? (loadingOptions ? "Loading tracks…" : "No interviews available")
                    : interviewId 
                      ? interviews.find(iv => iv.id === interviewId)?.title 
                      : "Select a track…"}
                </span>
                <svg
                  className={`h-4 w-4 text-slate-400 transition-transform duration-200 shrink-0 ml-2 ${
                    dropdownOpen ? "rotate-180" : ""
                  }`}
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                  strokeWidth={2.5}
                >
                  <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
                </svg>
              </button>

              {dropdownOpen && (
                <div className="absolute z-50 w-full bottom-full mb-1.5 bg-white border border-slate-200/95 rounded-2xl shadow-xl py-1.5 max-h-60 overflow-y-auto animate-in fade-in slide-in-from-bottom-2 duration-200 scrollbar-thin">
                  {interviews.map((iv) => {
                    const isSelected = iv.id === interviewId;
                    return (
                      <button
                        key={iv.id}
                        type="button"
                        onClick={() => {
                          setInterviewId(iv.id);
                          setDropdownOpen(false);
                        }}
                        className={`w-full text-left px-4 py-2.5 text-sm flex items-center justify-between transition-colors duration-150 cursor-pointer ${
                          isSelected
                            ? "bg-teal-50/70 text-teal-900 font-semibold"
                            : "hover:bg-slate-50 text-slate-700 hover:text-slate-900"
                        }`}
                      >
                        <span className="truncate mr-3">{iv.title}</span>
                        {isSelected && (
                          <svg
                            className="h-4 w-4 text-teal-600 shrink-0"
                            fill="none"
                            viewBox="0 0 24 24"
                            stroke="currentColor"
                            strokeWidth={3}
                          >
                            <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                          </svg>
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
 
            {error && (
              <p className="rounded-xl bg-rose-50 border border-rose-100 px-4 py-2.5 text-xs text-rose-700">{error}</p>
            )}
 
            <div className="flex gap-3 pt-2">
              <button
                type="submit"
                disabled={loading || loadingOptions || !interviewId || !candidateEmail || !candidateName}
                className="flex-1 py-2.5 bg-gradient-to-r from-teal-600 to-teal-700 hover:from-teal-700 hover:to-teal-800 text-white rounded-xl text-sm font-bold shadow-lg shadow-teal-500/10 hover:shadow-teal-500/20 active:scale-[0.98] transition-all disabled:opacity-40 disabled:pointer-events-none"
              >
                {loading ? "Sending invite…" : "Send Invite"}
              </button>
              <button
                type="button"
                onClick={onClose}
                className="flex-1 py-2.5 border border-slate-200 rounded-xl text-sm font-bold text-slate-600 hover:bg-slate-50 transition-colors"
              >
                Cancel
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
