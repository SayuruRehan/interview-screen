"use client";

import { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { api, ApiError } from "@/lib/api";
import { clearAuth, getAuth, updateStoredUser, type AuthUser } from "@/lib/auth";

interface MeResponse {
  id: number;
  name: string;
  email: string;
  role: AuthUser["role"];
}

interface Props {
  role: AuthUser["role"];
  children: React.ReactNode;
}

export default function AuthGate({ role, children }: Props) {
  const router = useRouter();
  const pathname = usePathname();
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const stored = getAuth();
    if (!stored) {
      router.replace("/login?reason=session");
      return;
    }

    api.get<MeResponse>("/auth/me")
      .then((me) => {
        if (cancelled) return;
        if (me.role !== role) {
          router.replace("/dashboard");
          return;
        }
        updateStoredUser({
          user_id: me.id,
          name: me.name,
          email: me.email,
          role: me.role,
        });
        setReady(true);
      })
      .catch((error) => {
        if (cancelled) return;
        if (error instanceof ApiError && error.status === 401) {
          clearAuth();
        }
        router.replace("/login?reason=session");
      });

    return () => {
      cancelled = true;
    };
  }, [pathname, role, router]);

  if (!ready) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-gray-50 text-sm text-gray-500">
        Checking your session...
      </main>
    );
  }

  return <>{children}</>;
}
