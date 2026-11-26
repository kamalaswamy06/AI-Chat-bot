"use client";

import { motion } from "motion/react";
import { ChartColumn, MessageCircle, ShieldCheck, Sparkles } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { Logo } from "@/components/logo";
import { PressLink } from "@/components/ui";
import { api, getToken, type Me } from "@/lib/api";
import { nextStep } from "@/lib/useMe";

const FEATURES = [
  { icon: MessageCircle, title: "A peer who gets it", body: "Chat any time with Pulse, an AI study mentor that talks like a friend." },
  { icon: ChartColumn, title: "See your patterns", body: "A 30-second daily check-in shows how screen time, study and focus connect." },
  { icon: Sparkles, title: "Small nudges", body: "Specific, doable suggestions at the right moment. Never any shaming." },
  { icon: ShieldCheck, title: "Private by design", body: "Researchers only see a code, never your name. Leave whenever you like." },
];

const rise = (i: number) => ({
  initial: { opacity: 0, y: 14 },
  animate: { opacity: 1, y: 0 },
  transition: { type: "spring" as const, bounce: 0, visualDuration: 0.5, delay: 0.05 * i },
});

/** Welcome screen in the style of Apple's onboarding ("What's New") screens. */
export default function Welcome() {
  const router = useRouter();

  // Already signed in: go straight into the app.
  useEffect(() => {
    if (getToken()) api<Me>("/me").then((m) => router.replace(nextStep(m))).catch(() => undefined);
  }, [router]);

  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col bg-card px-8 pt-[max(64px,calc(env(safe-area-inset-top)+40px))] pb-[max(24px,env(safe-area-inset-bottom))] sm:my-8 sm:min-h-0 sm:rounded-[28px]">
      <motion.div {...rise(0)} className="flex justify-center">
        <Logo size={84} />
      </motion.div>
      <motion.h1 {...rise(1)} className="display mt-7 text-center text-[34px]">
        Welcome to
        <br />
        PeerPulse
      </motion.h1>

      <div className="mt-10 space-y-7">
        {FEATURES.map((f, i) => (
          <motion.div key={f.title} {...rise(2 + i)} className="flex gap-4">
            <f.icon size={30} strokeWidth={1.8} className="mt-0.5 shrink-0" />
            <div>
              <h2 className="headline text-[15px]">{f.title}</h2>
              <p className="mt-0.5 text-[15px] leading-[1.4] text-label-2">{f.body}</p>
            </div>
          </motion.div>
        ))}
      </div>

      <motion.div {...rise(7)} className="mt-auto pt-12">
        <p className="mb-5 text-center text-[13px] leading-[1.4] text-label-2">
          PeerPulse is part of a university research study. Taking part is voluntary.
        </p>
        <PressLink href="/signin?mode=register" size="lg">
          Continue
        </PressLink>
        <div className="mt-3 flex justify-center">
          <PressLink href="/signin" variant="plain" size="md">
            I already have an account
          </PressLink>
        </div>
      </motion.div>
    </main>
  );
}
