"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { api } from "@/lib/api";
import type { Interview } from "@/lib/types";
import { FiBriefcase, FiCode, FiBarChart2, FiClipboard, FiUsers, FiFileText } from "react-icons/fi";

export default function InterviewsListPage() {
  const [interviews, setInterviews] = useState<Interview[]>([]);
  const [loading, setLoading] = useState(true);
  const [viewMode, setViewMode] = useState<"grid" | "table">("grid");

  useEffect(() => {
    api.get<Interview[]>("/interviews")
      .then(setInterviews)
      .finally(() => setLoading(false));
  }, []);

  const getTrackTheme = (title: string) => {
    const t = title.toLowerCase();
    if (t.includes("engineer") || t.includes("software") || t.includes("cloud") || t.includes("data") || t.includes("security") || t.includes("ai")) {
      return {
        bg: "bg-teal-50/70 border-teal-100/60",
        text: "text-teal-700",
        icon: <FiCode className="w-5 h-5 text-teal-600" />
      };
    }
    if (t.includes("business analysis") || t.includes("analyst") || t.includes("finance") || t.includes("sales") || t.includes("marketing") || t.includes("development")) {
      return {
        bg: "bg-indigo-50/70 border-indigo-100/60",
        text: "text-indigo-700",
        icon: <FiBarChart2 className="w-5 h-5 text-indigo-600" />
      };
    }
    if (t.includes("project") || t.includes("management") || t.includes("product")) {
      return {
        bg: "bg-amber-50/70 border-amber-100/60",
        text: "text-amber-700",
        icon: <FiClipboard className="w-5 h-5 text-amber-600" />
      };
    }
    if (t.includes("human") || t.includes("resource") || t.includes("people") || t.includes("talent")) {
      return {
        bg: "bg-rose-50/70 border-rose-100/60",
        text: "text-rose-700",
        icon: <FiUsers className="w-5 h-5 text-rose-600" />
      };
    }
    return {
      bg: "bg-slate-50/70 border-slate-100/60",
      text: "text-slate-700",
      icon: <FiFileText className="w-5 h-5 text-slate-600" />
    };
  };

  if (loading) {
    return (
      <main className="p-8 md:p-12 flex-1">
        <div className="max-w-6xl mx-auto w-full flex flex-col items-center justify-center py-20 space-y-3">
          <span className="h-8 w-8 rounded-full border-3 border-teal-500 border-t-transparent animate-spin" />
          <p className="text-slate-400 text-xs font-semibold uppercase tracking-wider animate-pulse">Loading interview tracks…</p>
        </div>
      </main>
    );
  }

  return (
    <main className="p-8 md:p-12 flex-1">
      <div className="max-w-6xl mx-auto w-full space-y-8">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-black text-slate-900 tracking-tight">Interview Tracks</h1>
            <p className="text-sm text-slate-500 mt-1">Manage standard assessment tracks, evaluation questions, and job profiles.</p>
          </div>
          
          <div className="flex items-center gap-3">
            {/* View mode toggle switch */}
            <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl border border-slate-200/40">
              <button
                type="button"
                onClick={() => setViewMode("grid")}
                className={`p-1.5 rounded-lg transition-all cursor-pointer ${
                  viewMode === "grid"
                    ? "bg-white text-slate-800 shadow-xs border border-slate-200/20"
                    : "text-slate-400 hover:text-slate-600"
                }`}
                title="Grid View"
              >
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.5">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M4 6a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2V6zM14 6a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2V6zM4 16a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2v-2zM14 16a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2v-2z" />
                </svg>
              </button>
              <button
                type="button"
                onClick={() => setViewMode("table")}
                className={`p-1.5 rounded-lg transition-all cursor-pointer ${
                  viewMode === "table"
                    ? "bg-white text-slate-800 shadow-xs border border-slate-200/20"
                    : "text-slate-400 hover:text-slate-600"
                }`}
                title="Table View"
              >
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.5">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M4 6h16M4 12h16M4 18h16" />
                </svg>
              </button>
            </div>

            <Link
              href="/dashboard/interviews/new"
              className="flex items-center justify-center gap-2 px-5 py-2.5 bg-gradient-to-r from-teal-600 to-teal-700 hover:from-teal-700 hover:to-teal-800 text-white rounded-xl text-sm font-semibold shadow-lg shadow-teal-500/10 hover:shadow-teal-500/20 active:scale-[0.98] transition-all duration-200 shrink-0"
            >
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.5">
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" />
              </svg>
              Create Track
            </Link>
          </div>
        </div>

        {interviews.length === 0 ? (
          <div className="rounded-3xl border border-dashed border-slate-200 bg-white p-12 text-center max-w-xl mx-auto shadow-sm">
            <div className="mx-auto w-12 h-12 rounded-2xl bg-teal-50 text-teal-600 flex items-center justify-center text-xl mb-4 shadow-sm border border-teal-100">
              <FiBriefcase className="w-5 h-5" />
            </div>
            <h3 className="font-bold text-slate-800 text-base">No interview tracks yet</h3>
            <p className="mt-1.5 text-xs text-slate-500 max-w-sm mx-auto leading-relaxed">Create structured interview tracks containing questions to start evaluating and comparing candidates.</p>
            <div className="mt-6 flex justify-center">
              <Link
                href="/dashboard/interviews/new"
                className="px-5 py-2.5 bg-gradient-to-r from-teal-600 to-teal-700 hover:from-teal-700 hover:to-teal-800 text-white rounded-xl text-xs font-bold shadow-md shadow-teal-500/10 hover:shadow-teal-500/20 active:scale-[0.98] transition-all"
              >
                Create interview →
              </Link>
            </div>
          </div>
        ) : viewMode === "grid" ? (
          /* Grid Card View */
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {interviews.map((iv) => {
              const theme = getTrackTheme(iv.title);
              return (
                <Link
                  key={iv.id}
                  href={`/dashboard/interviews/${iv.id}`}
                  className="group bg-white rounded-2xl border border-slate-200/60 p-6 flex flex-col justify-between hover:shadow-md hover:border-slate-300 hover:scale-[1.005] transition-all duration-200 cursor-pointer shadow-sm relative overflow-hidden"
                >
                  {/* Accent Top Bar */}
                  <div className="absolute top-0 inset-x-0 h-1 bg-gradient-to-r from-teal-500/80 to-indigo-500/80 opacity-0 group-hover:opacity-100 transition-opacity" />
                  
                  <div>
                    {/* Icon Header */}
                    <div className="flex items-center justify-between">
                      <div className={`h-10 w-10 flex items-center justify-center rounded-xl border ${theme.bg} transition-colors shadow-xs`}>
                        {theme.icon}
                      </div>
                      <div className="h-8 w-8 rounded-lg flex items-center justify-center bg-slate-50 border border-slate-100 text-slate-400 group-hover:bg-teal-50 group-hover:text-teal-600 group-hover:border-teal-100 transition-colors">
                        <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.5">
                          <path strokeLinecap="round" strokeLinejoin="round" d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z" />
                        </svg>
                      </div>
                    </div>

                    {/* Track Title */}
                    <h3 className="font-bold text-slate-800 text-base mt-4 group-hover:text-teal-950 transition-colors line-clamp-1">
                      {iv.title}
                    </h3>

                    {/* Job Description Excerpt */}
                    <p className="text-xs text-slate-400 mt-2 line-clamp-2 leading-relaxed min-h-[32px]">
                      {iv.job_description || "No job description provided for this interview track."}
                    </p>
                  </div>

                  {/* Footer Stats */}
                  <div className="border-t border-slate-100 mt-5 pt-4 flex items-center justify-between">
                    <span className={`text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full border ${theme.bg} ${theme.text}`}>
                      {iv.questions.length} {iv.questions.length === 1 ? "Question" : "Questions"}
                    </span>
                    <span className="text-xs font-bold text-slate-400 group-hover:text-teal-600 transition-colors flex items-center gap-1">
                      Manage <span className="translate-x-0 group-hover:translate-x-0.5 transition-transform">→</span>
                    </span>
                  </div>
                </Link>
              );
            })}
          </div>
        ) : (
          /* Table List View */
          <div className="bg-white rounded-2xl border border-slate-200/60 overflow-hidden shadow-sm shadow-slate-100/50">
            {/* Table Header */}
            <div className="grid grid-cols-[2.5fr_2fr_1.2fr_100px] px-6 py-4 border-b border-slate-100 bg-slate-50/50">
              <span className="text-[11px] font-black uppercase tracking-wider text-slate-400">Track Title / Job Role</span>
              <span className="text-[11px] font-black uppercase tracking-wider text-slate-400">Job Focus Area</span>
              <span className="text-[11px] font-black uppercase tracking-wider text-slate-400">Questions</span>
              <span className="text-[11px] font-black uppercase tracking-wider text-slate-400 text-right">Action</span>
            </div>

            {/* Rows */}
            <div className="divide-y divide-slate-100">
              {interviews.map((iv) => {
                const theme = getTrackTheme(iv.title);
                return (
                  <div
                    key={iv.id}
                    className="grid grid-cols-[2.5fr_2fr_1.2fr_100px] px-6 py-4 items-center hover:bg-slate-50/50 transition-all duration-200 group"
                  >
                    {/* Title */}
                    <div>
                      <Link
                        href={`/dashboard/interviews/${iv.id}`}
                        className="font-bold text-slate-800 text-sm hover:text-teal-700 transition-colors line-clamp-1"
                      >
                        {iv.title}
                      </Link>
                    </div>

                    {/* Job Description Snippet */}
                    <p className="text-xs text-slate-400 line-clamp-1 pr-6 leading-relaxed">
                      {iv.job_description || "No description provided."}
                    </p>

                    {/* Questions count badge */}
                    <div>
                      <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider border ${theme.bg} ${theme.text}`}>
                        {iv.questions.length} Q{iv.questions.length === 1 ? "" : "s"}
                      </span>
                    </div>

                    {/* Edit Link */}
                    <div className="text-right">
                      <Link
                        href={`/dashboard/interviews/${iv.id}`}
                        className="inline-flex items-center gap-1 text-xs font-bold text-teal-600 hover:text-teal-700 transition-colors"
                      >
                        Edit
                        <svg className="w-3.5 h-3.5 translate-x-0 group-hover:translate-x-0.5 transition-transform" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.5">
                          <path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" />
                        </svg>
                      </Link>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </main>
  );
}
