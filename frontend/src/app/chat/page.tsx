"use client";

import { AnimatePresence, motion } from "motion/react";
import { ArrowUp } from "lucide-react";
import { Fragment, useEffect, useRef, useState } from "react";
import { NavBar, TabBar } from "@/components/ios";
import { Logo } from "@/components/logo";
import { Pressable, Spinner } from "@/components/ui";
import { api, streamChat } from "@/lib/api";
import { useMe } from "@/lib/useMe";

type Msg = { role: "user" | "assistant"; content: string };

const SUGGESTIONS = [
  "Help me plan a focused study week",
  "I keep getting distracted by my phone",
  "Explain a topic I’m stuck on",
  "How did my week go?",
];

/** Minimal formatting for mentor replies: **bold**, bullet lines and paragraphs. */
function Rich({ text }: { text: string }) {
  return (
    <>
      {text.split("\n").map((line, i) => {
        const bullet = /^\s*[-*•]\s+/.test(line);
        const body = line.replace(/^\s*[-*•]\s+/, "").replace(/^#+\s*/, "");
        const parts = body.split(/(\*\*[^*]+\*\*)/g).map((p, j) =>
          p.startsWith("**") && p.endsWith("**") ? <strong key={j}>{p.slice(2, -2)}</strong> : <Fragment key={j}>{p}</Fragment>,
        );
        if (!line.trim()) return <div key={i} className="h-2" />;
        return bullet ? (
          <div key={i} className="flex gap-2">
            <span aria-hidden>•</span>
            <span>{parts}</span>
          </div>
        ) : (
          <div key={i}>{parts}</div>
        );
      })}
    </>
  );
}

export default function ChatPage() {
  const { me } = useMe("app");
  const [messages, setMessages] = useState<Msg[] | null>(null);
  const [input, setInput] = useState("");
  const [streaming, setStreaming] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (me?.consented) api<Msg[]>("/chat").then(setMessages).catch(() => setMessages([]));
  }, [me]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: "end" });
  }, [messages]);

  async function send(text: string) {
    const msg = text.trim();
    if (!msg || streaming) return;
    setInput("");
    setStreaming(true);
    setMessages((m) => [...(m ?? []), { role: "user", content: msg }, { role: "assistant", content: "" }]);
    const append = (chunk: string) =>
      setMessages((m) => {
        const copy = [...(m ?? [])];
        const last = copy[copy.length - 1];
        copy[copy.length - 1] = { ...last, content: last.content + chunk };
        return copy;
      });
    try {
      await streamChat(msg, append);
    } catch {
      append("Sorry, I couldn’t connect. Please check your internet and try again.");
    } finally {
      setStreaming(false);
      inputRef.current?.focus();
    }
  }

  const composer = (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        send(input);
      }}
      className="mx-auto flex max-w-xl items-end gap-2 px-3 pt-2 pb-1"
    >
      <div className="flex min-h-[36px] flex-1 items-end rounded-[18px] border border-separator-opaque bg-card pl-3.5 pr-1 focus-within:border-label-3">
        <textarea
          ref={inputRef}
          value={input}
          rows={1}
          maxLength={4000}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              send(input);
            }
          }}
          placeholder="Message"
          aria-label="Message Pulse"
          className="max-h-32 min-h-[34px] flex-1 resize-none bg-transparent py-[6px] text-[17px] leading-[22px] outline-none focus-visible:outline-none placeholder:text-label-3 [field-sizing:content]"
        />
        <Pressable
          type="submit"
          disabled={!input.trim() || streaming}
          aria-label="Send"
          className="mb-[3px] ml-1 flex h-[28px] w-[28px] shrink-0 items-center justify-center rounded-full bg-blue text-white disabled:opacity-25"
        >
          <ArrowUp size={18} strokeWidth={2.8} />
        </Pressable>
      </div>
    </form>
  );

  return (
    <div className="min-h-dvh bg-card">
      <NavBar
        opaque
        title={
          <span className="flex flex-col items-center leading-tight">
            <span className="headline text-[17px]">Pulse</span>
            <span className="text-[11px] font-normal text-label-2">{streaming ? "typing…" : "AI study mentor"}</span>
          </span>
        }
      />

      <main className="mx-auto w-full max-w-xl px-3 pt-3 pb-[calc(124px+env(safe-area-inset-bottom))]">
        {messages === null ? (
          <div className="flex justify-center pt-24">
            <Spinner />
          </div>
        ) : messages.length === 0 ? (
          <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="flex flex-col items-center px-4 pt-10 text-center">
            <Logo size={72} />
            <h1 className="title mt-5 text-[28px]">Hi{me?.name ? ` ${me.name}` : ""}, I’m Pulse.</h1>
            <p className="mt-2 max-w-sm text-[15px] leading-[1.4] text-label-2">
              Your AI study mentor. I can help you plan, understand tricky topics and build better habits with your phone.
            </p>
            <div className="mt-8 w-full max-w-sm overflow-hidden rounded-[12px] bg-bg">
              {SUGGESTIONS.map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => send(s)}
                  onTouchStart={() => undefined}
                  className="ios-row relative block w-full px-4 py-3 text-left text-[17px] text-blue transition-colors duration-75 active:bg-black/[0.07]"
                >
                  {s}
                </button>
              ))}
            </div>
            <p className="mt-6 max-w-xs text-[12px] leading-[1.4] text-label-3">
              Pulse is an AI and can make mistakes. It isn’t a counsellor. If you’re struggling, contact your university’s
              counselling service.
            </p>
          </motion.div>
        ) : (
          <div className="space-y-1.5">
            <AnimatePresence initial={false}>
              {messages.map((m, i) => (
                <motion.div
                  key={i}
                  initial={{ opacity: 0, y: 12, scale: 0.98 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}
                >
                  <div
                    className={`max-w-[78%] rounded-[19px] px-3.5 py-[7px] text-[17px] leading-[22px] ${
                      m.role === "user"
                        ? "rounded-br-[6px] bg-label text-white whitespace-pre-wrap"
                        : "rounded-bl-[6px] bg-bubble text-label"
                    }`}
                  >
                    {m.role === "assistant" && !m.content ? (
                      <Spinner className="py-1.5" />
                    ) : m.role === "assistant" ? (
                      <Rich text={m.content} />
                    ) : (
                      m.content
                    )}
                  </div>
                </motion.div>
              ))}
            </AnimatePresence>
          </div>
        )}
        <div ref={endRef} />
      </main>

      <TabBar accessory={composer} />
    </div>
  );
}
