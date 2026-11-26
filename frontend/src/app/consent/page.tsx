"use client";

import { motion } from "motion/react";
import { Check } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { LargeTitle, ListSection, NavBar, PushIn, Screen } from "@/components/ios";
import { spring } from "@/components/motion";
import { Button, ErrorText } from "@/components/ui";
import { api, ApiError, type Me } from "@/lib/api";
import { CONSENT_STATEMENTS, STUDY_INFO } from "@/lib/study";
import { nextStep, useMe } from "@/lib/useMe";

export default function ConsentPage() {
  const router = useRouter();
  const { me } = useMe("account");
  const [checked, setChecked] = useState<boolean[]>(CONSENT_STATEMENTS.map(() => false));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function agree() {
    setBusy(true);
    try {
      const m = await api<Me>("/consent", { method: "POST" });
      router.replace(nextStep(m));
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Something went wrong");
      setBusy(false);
    }
  }

  return (
    <>
      <NavBar title="Consent" />
      <Screen tabBar={false}>
        <PushIn>
          <LargeTitle title="Before you begin">
            <p className="mt-1 text-[15px] leading-[1.4] text-label-2">
              {me?.name ? `Hi ${me.name}. ` : ""}Please read the participant information and give your consent.
            </p>
          </LargeTitle>

          <ListSection header="Participant information">
            {STUDY_INFO.map((s) => (
              <div key={s.h} className="ios-row relative px-4 py-3">
                <h3 className="headline text-[17px]">{s.h}</h3>
                <p className="mt-1 text-[15px] leading-[1.45] text-label-2">{s.p}</p>
              </div>
            ))}
          </ListSection>

          <ListSection header="Your consent" footer="All three are needed to take part.">
            {CONSENT_STATEMENTS.map((s, i) => (
              <button
                key={s}
                type="button"
                role="checkbox"
                aria-checked={checked[i]}
                onClick={() => setChecked((c) => c.map((v, j) => (j === i ? !v : v)))}
                onTouchStart={() => undefined}
                className="ios-row relative flex w-full items-start gap-3 px-4 py-3 text-left transition-colors duration-75 active:bg-black/[0.07]"
              >
                <span
                  className={`mt-px flex h-[22px] w-[22px] shrink-0 items-center justify-center rounded-full border-[1.5px] ${
                    checked[i] ? "border-blue bg-blue" : "border-label-3"
                  }`}
                >
                  <motion.span initial={false} animate={{ scale: checked[i] ? 1 : 0 }} transition={spring}>
                    <Check size={14} strokeWidth={3.5} className="text-white" />
                  </motion.span>
                </span>
                <span className="text-[17px] leading-[22px]">{s}</span>
              </button>
            ))}
          </ListSection>

          <div className="mx-4 mt-6 space-y-3">
            <ErrorText>{error}</ErrorText>
            <Button size="lg" disabled={!checked.every(Boolean) || busy} onClick={agree}>
              {busy ? "Saving…" : "Agree and Continue"}
            </Button>
          </div>
        </PushIn>
      </Screen>
    </>
  );
}
