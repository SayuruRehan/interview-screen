import Navbar from "@/components/Navbar";
import AuthGate from "@/components/AuthGate";

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  return (
    <AuthGate role="reviewer">
      <div className="min-h-screen flex flex-col bg-slate-50/50 bg-glow">
        <Navbar />
        <div className="flex-1 flex flex-col">{children}</div>
      </div>
    </AuthGate>
  );
}
