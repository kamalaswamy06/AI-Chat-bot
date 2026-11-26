"use client";

import { BookOpen, Hash, LifeBuoy } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ActionSheet, LargeTitle, ListRow, ListSection, NavBar, Screen, TabBar } from "@/components/ios";
import { DevicesSection } from "@/components/devices";
import { RemindersSection } from "@/components/reminders";
import { Sheet, Spinner } from "@/components/ui";
import { api, setToken } from "@/lib/api";
import { STUDY_INFO } from "@/lib/study";
import { useMe } from "@/lib/useMe";

export default function SettingsPage() {
  const router = useRouter();
  const { me } = useMe("settings");
  const [about, setAbout] = useState(false);
  const [support, setSupport] = useState(false);
  const [signOutSheet, setSignOutSheet] = useState(false);
  const [withdrawSheet, setWithdrawSheet] = useState(false);
  const [error, setError] = useState("");
  const admin = me?.role === "admin";

  function signOut() {
    setToken(null);
    router.replace("/");
  }

  async function withdraw() {
    setWithdrawSheet(false);
    try {
      await api("/me", { method: "DELETE" });
      signOut();
    } catch {
      setError("Couldn’t withdraw. Check your connection and try again.");
    }
  }

  const initial = (me?.name || me?.email || "?").trim().charAt(0).toUpperCase();

  return (
    <>
      <NavBar title="Settings" />
      <Screen>
        <LargeTitle title="Settings" />

        {!me ? (
          <div className="flex justify-center pt-24">
            <Spinner />
          </div>
        ) : (
          <>
            {/* Profile card, like the Apple Account row */}
            <ListSection>
              <div className="flex items-center gap-4 px-4 py-3">
                <span className="flex h-[60px] w-[60px] shrink-0 items-center justify-center rounded-full bg-label text-[26px] font-semibold text-white">
                  {initial}
                </span>
                <div className="min-w-0">
                  <p className="headline truncate text-[20px]">{me.name || (admin ? "Researcher" : "Participant")}</p>
                  <p className="truncate text-[15px] text-label-2">{me.email}</p>
                </div>
              </div>
            </ListSection>

            {!admin && (
              <>
                <ListSection header="Study" footer="Researchers only ever see this code, never your name or email.">
                  <ListRow icon={Hash} label="Participant Code" value={<span className="font-mono text-[15px]">{me.participant_code}</span>} />
                  <ListRow icon={BookOpen} label="About This Study" chevron onClick={() => setAbout(true)} />
                  <ListRow icon={LifeBuoy} label="Get Support" chevron onClick={() => setSupport(true)} />
                </ListSection>

                <DevicesSection />

                <RemindersSection />
              </>
            )}

            <ListSection>
              <ListRow label="Sign Out" tone="blue" center onClick={() => setSignOutSheet(true)} />
            </ListSection>

            {!admin && (
              <ListSection footer={error ? <span className="text-red">{error}</span> : "Permanently deletes your account, check-ins and chats."}>
                <ListRow label="Withdraw from Study" tone="red" center onClick={() => setWithdrawSheet(true)} />
              </ListSection>
            )}

            <p className="mt-8 text-center text-[13px] text-label-3">PeerPulse · research prototype</p>
          </>
        )}
      </Screen>
      <TabBar admin={admin} />

      <Sheet open={about} onClose={() => setAbout(false)} title="About This Study">
        <div className="space-y-4 pb-2">
          {STUDY_INFO.map((s) => (
            <div key={s.h}>
              <h3 className="headline text-[17px]">{s.h}</h3>
              <p className="mt-1 text-[15px] leading-[1.45] text-label-2">{s.p}</p>
            </div>
          ))}
        </div>
      </Sheet>

      <Sheet open={support} onClose={() => setSupport(false)} title="Get Support">
        <div className="space-y-3 pb-2 text-[15px] leading-[1.5] text-label-2">
          <p>
            Pulse is an AI study mentor. It can’t give medical or mental-health advice, and it isn’t a counsellor.
          </p>
          <p>
            If you’re feeling overwhelmed, please talk to your <span className="font-semibold text-label">university counselling service</span>,
            or someone you trust.
          </p>
          <p>
            If you’re in danger or thinking about hurting yourself, call your <span className="font-semibold text-label">local emergency number</span> now.
          </p>
        </div>
      </Sheet>

      <ActionSheet
        open={signOutSheet}
        onClose={() => setSignOutSheet(false)}
        message="You can sign back in at any time with your email and password."
        actions={[{ label: "Sign Out", onSelect: signOut }]}
      />
      <ActionSheet
        open={withdrawSheet}
        onClose={() => setWithdrawSheet(false)}
        title="Withdraw from the study?"
        message="Your account, check-ins and chats will be permanently deleted. This can’t be undone."
        actions={[{ label: "Withdraw and Delete My Data", destructive: true, onSelect: withdraw }]}
      />
    </>
  );
}
