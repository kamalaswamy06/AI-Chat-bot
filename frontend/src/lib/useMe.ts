"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { api, getToken, type Me } from "./api";

// "account": any signed-in user · "app": participants who have consented · "settings": consented
// participants or researchers · "admin": researchers only.
type Need = "account" | "app" | "admin" | "settings";

/** Loads the signed-in user and sends them to the right place (sign in → consent → app). */
export function useMe(need: Need) {
  const router = useRouter();
  const [me, setMe] = useState<Me | null>(null);

  const refresh = useCallback(async () => {
    const m = await api<Me>("/me");
    setMe(m);
    return m;
  }, []);

  useEffect(() => {
    if (!getToken()) {
      router.replace("/signin");
      return;
    }
    refresh()
      .then((m) => {
        if (need === "admin") {
          if (m.role !== "admin") router.replace("/home");
          return;
        }
        if (m.role === "admin") {
          if (need !== "account" && need !== "settings") router.replace("/researcher");
          return;
        }
        if ((need === "app" || need === "settings") && !m.consented) router.replace("/consent");
      })
      .catch(() => router.replace("/signin"));
  }, [need, refresh, router]);

  return { me, refresh };
}

export function nextStep(m: Me): string {
  if (m.role === "admin") return "/researcher";
  if (!m.consented) return "/consent";
  return "/home";
}
