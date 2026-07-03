"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { getAuth } from "@/lib/auth";

export default function RootPage() {
  const router = useRouter();
  useEffect(() => {
    const auth = getAuth();
    if (!auth) { router.replace("/login"); return; }
    router.replace(auth.role === "reviewer" ? "/dashboard" : "/login");
  }, [router]);
  return null;
}
