"use client";

import AuthGate from "@/components/AuthGate";

export default function InterviewShell({ children }: { children: React.ReactNode }) {
  return (
    <AuthGate role="candidate">
      <div className="h-screen flex flex-col bg-slate-950 relative overflow-hidden text-white">
        {/* Background Glow Blobs */}
        <div className="absolute top-1/4 left-1/4 -translate-x-1/2 -translate-y-1/2 w-80 h-80 bg-teal-500/10 rounded-full blur-[120px] pointer-events-none" />
        <div className="absolute bottom-1/4 right-1/4 translate-x-1/2 translate-y-1/2 w-80 h-80 bg-indigo-500/10 rounded-full blur-[120px] pointer-events-none" />

        {/* Header with ZILLIONe logo */}
        <header className="w-full h-16 border-b border-white/5 bg-slate-950/40 backdrop-blur-md flex justify-between items-center px-6 relative z-20 shrink-0">
          <div className="flex items-center gap-2">
            <img src="/zillione-logo.png" alt="ZILLIONe Logo" className="h-8 object-contain" />
          </div>
          <span className="text-[10px] font-black uppercase tracking-wider text-slate-400">Interview Screen</span>
        </header>

        {/* Content Area */}
        <div className="flex-1 h-[calc(100vh-4rem)] overflow-hidden relative z-10">
          {children}
        </div>
      </div>
    </AuthGate>
  );
}
