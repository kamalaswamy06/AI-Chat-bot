"use client";

import { AnimatePresence, motion } from "motion/react";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { BackButton, LargeTitle, NavBar, PushIn, Screen } from "@/components/ios";
import { Button, ErrorText, Pressable } from "@/components/ui";
import { api, ApiError, setToken, type Me } from "@/lib/api";
import { nextStep } from "@/lib/useMe";

type Mode = "signin" | "register";

/** A text field inside an inset grouped form (iOS Settings-style). */
function FormField(props: React.InputHTMLAttributes<HTMLInputElement> & { label: string }) {
  const { label, ...rest } = props;
  return (
    <label className="ios-row relative flex min-h-[48px] items-center px-4">
      <span className="sr-only">{label}</span>
      <input
        placeholder={label}
        className="h-[48px] w-full bg-transparent text-[17px] text-label outline-none placeholder:text-label-3"
        {...rest}
      />
    </label>
  );
}

function SignInForm() {
  const params = useSearchParams();
  const router = useRouter();
  const [mode, setMode] = useState<Mode>(params.get("mode") === "register" ? "register" : "signin");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const register = mode === "register";

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      const res = await api<{ token: string; user: Me }>(register ? "/auth/register" : "/auth/login", {
        body: { email, password, name: register ? name : undefined },
      });
      setToken(res.token);
      router.replace(nextStep(res.user));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Something went wrong");
      setBusy(false);
    }
  }

  return (
    <>
      <NavBar leading={<BackButton href="/" label="Welcome" />} title={register ? "Create Account" : "Sign In"} />
      <Screen tabBar={false}>
        <PushIn>
          <LargeTitle title={register ? "Create Account" : "Sign In"}>
            <p className="mt-1 text-[15px] text-label-2">
              {register ? "Use your university email if you can." : "Welcome back. Sign in to continue."}
            </p>
          </LargeTitle>

          <form onSubmit={submit}>
            <div className="mx-4 mt-4 overflow-hidden rounded-[12px] bg-card">
              <AnimatePresence initial={false}>
                {register && (
                  <motion.div key="name" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
                    <FormField label="First name (optional)" value={name} onChange={(e) => setName(e.target.value)} autoComplete="given-name" />
                  </motion.div>
                )}
              </AnimatePresence>
              <FormField label="Email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" inputMode="email" autoCapitalize="none" />
              <FormField
                label={register ? "Password (8+ characters)" : "Password"}
                type="password"
                required
                minLength={8}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete={register ? "new-password" : "current-password"}
              />
            </div>

            <div className="mx-4 mt-3 min-h-[20px] px-4">
              <ErrorText>{error}</ErrorText>
            </div>

            <div className="mx-4 mt-3">
              <Button type="submit" size="lg" disabled={busy}>
                {busy ? "Please wait…" : register ? "Continue" : "Sign In"}
              </Button>
            </div>
          </form>

          <p className="mt-6 text-center text-[15px] text-label-2">
            {register ? "Already have an account? " : "New to PeerPulse? "}
            <Pressable
              type="button"
              onClick={() => {
                setMode(register ? "signin" : "register");
                setError("");
              }}
              className="inline font-medium text-blue"
            >
              {register ? "Sign In" : "Create Account"}
            </Pressable>
          </p>
        </PushIn>
      </Screen>
    </>
  );
}

export default function SignInPage() {
  return (
    <Suspense>
      <SignInForm />
    </Suspense>
  );
}
