"use client";

import { AnimatePresence, motion, useScroll, useTransform } from "motion/react";
import { ChartColumn, ChevronLeft, ChevronRight, MessageCircle, Settings, Sun, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { pressSpring, releaseSpring, sheetSpring, spring } from "./motion";

/* ------------------------------------------------------------------ Screen + navigation bar */

/** Content column for a screen. Leaves room for the tab bar when there is one. */
export function Screen({ children, tabBar = true, className = "" }: { children: React.ReactNode; tabBar?: boolean; className?: string }) {
  return (
    <main
      className={`mx-auto w-full max-w-xl ${
        tabBar ? "pb-[calc(84px+env(safe-area-inset-bottom))]" : "pb-[max(24px,env(safe-area-inset-bottom))]"
      } ${className}`}
    >
      {children}
    </main>
  );
}

/**
 * iOS navigation bar. Transparent over the large title; as the large title scrolls away the bar fades
 * into glass and the small centred title fades in. `opaque` keeps it glass from the start (chat).
 */
export function NavBar({
  title,
  leading,
  trailing,
  opaque = false,
}: {
  title?: React.ReactNode;
  leading?: React.ReactNode;
  trailing?: React.ReactNode;
  opaque?: boolean;
}) {
  const { scrollY } = useScroll();
  const progress = useTransform(scrollY, [18, 44], [0, 1]);
  return (
    <header className="sticky top-0 z-40 pt-[env(safe-area-inset-top)]">
      <motion.div aria-hidden style={{ opacity: opaque ? 1 : progress }} className="glass hairline absolute inset-0" />
      <div className="relative mx-auto grid h-11 max-w-xl grid-cols-[1fr_auto_1fr] items-center px-2">
        <div className="flex items-center justify-start">{leading}</div>
        <motion.div style={{ opacity: opaque ? 1 : progress }} className="headline max-w-[60vw] truncate text-center text-[17px]">
          {title}
        </motion.div>
        <div className="flex items-center justify-end">{trailing}</div>
      </div>
    </header>
  );
}

/** "‹ Back" in the navigation bar. */
export function BackButton({ href, label = "Back", onClick }: { href?: string; label?: string; onClick?: () => void }) {
  const inner = (
    <>
      <ChevronLeft size={26} strokeWidth={2.4} className="-mr-0.5" />
      <span className="text-[17px]">{label}</span>
    </>
  );
  const cls = "flex h-11 items-center pr-2 text-blue select-none";
  return (
    <motion.div whileTap={{ scale: 0.97, transition: pressSpring }} transition={releaseSpring}>
      {href ? (
        <Link href={href} className={cls}>
          {inner}
        </Link>
      ) : (
        <button type="button" onClick={onClick} className={cls}>
          {inner}
        </button>
      )}
    </motion.div>
  );
}

/** 34pt large title with an optional small caps line above it (like Fitness / Health). */
export function LargeTitle({ title, eyebrow, children }: { title: string; eyebrow?: string; children?: React.ReactNode }) {
  return (
    <div className="px-4 pb-3">
      {eyebrow && <p className="text-[13px] font-semibold uppercase tracking-[0.04em] text-label-2">{eyebrow}</p>}
      <h1 className="title text-[34px] leading-[41px]">{title}</h1>
      {children}
    </div>
  );
}

/** Screens pushed on top of another (sign in, consent) slide in from the right. */
export function PushIn({ children }: { children: React.ReactNode }) {
  return (
    <motion.div initial={{ x: 36, opacity: 0 }} animate={{ x: 0, opacity: 1 }} transition={spring}>
      {children}
    </motion.div>
  );
}

/* ------------------------------------------------------------------ Tab bar */

type Tab = { href: string; label: string; icon: LucideIcon };
const PARTICIPANT_TABS: Tab[] = [
  { href: "/home", label: "Today", icon: Sun },
  { href: "/chat", label: "Mentor", icon: MessageCircle },
  { href: "/settings", label: "Settings", icon: Settings },
];
const ADMIN_TABS: Tab[] = [
  { href: "/researcher", label: "Overview", icon: ChartColumn },
  { href: "/settings", label: "Settings", icon: Settings },
];

/** Bottom tab bar. `accessory` (e.g. the chat composer) sits inside the same glass layer, above the tabs. */
export function TabBar({ admin = false, accessory }: { admin?: boolean; accessory?: React.ReactNode }) {
  const path = usePathname();
  const tabs = admin ? ADMIN_TABS : PARTICIPANT_TABS;
  return (
    <nav aria-label="Tabs" className="glass hairline-top fixed inset-x-0 bottom-0 z-40 pb-[env(safe-area-inset-bottom)]">
      {accessory}
      <div className="mx-auto flex max-w-xl">
        {tabs.map((t) => {
          const active = path.startsWith(t.href);
          return (
            <Link key={t.href} href={t.href} aria-current={active ? "page" : undefined} className="flex-1 select-none">
              <motion.span
                whileTap={{ scale: 0.92, transition: pressSpring }}
                transition={releaseSpring}
                className={`flex h-[50px] flex-col items-center justify-center gap-[3px] ${active ? "text-blue" : "text-label-3"}`}
              >
                <t.icon size={25} strokeWidth={active ? 2.2 : 1.8} />
                <span className="text-[10px] font-medium leading-none tracking-[0.01em]">{t.label}</span>
              </motion.span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}

/* ------------------------------------------------------------------ Inset grouped list */

export function ListSection({
  header,
  footer,
  children,
}: {
  header?: React.ReactNode;
  footer?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section className="mt-8 first:mt-3">
      {header && <h2 className="px-8 pb-1.5 text-[13px] uppercase tracking-[0.02em] text-label-2">{header}</h2>}
      <div className="mx-4 overflow-hidden rounded-[12px] bg-card">{children}</div>
      {footer && <div className="px-8 pt-1.5 text-[13px] leading-[1.4] text-label-2">{footer}</div>}
    </section>
  );
}

type RowTone = "default" | "blue" | "red";

/**
 * A row in an inset grouped list. Tappable rows highlight on touch-down, like iOS.
 * `icon` draws a white glyph on a black rounded square (Settings style, monochrome).
 */
export function ListRow({
  icon: Icon,
  label,
  detail,
  value,
  href,
  onClick,
  chevron,
  tone = "default",
  center = false,
  children,
}: {
  icon?: LucideIcon;
  label: React.ReactNode;
  detail?: React.ReactNode;
  value?: React.ReactNode;
  href?: string;
  onClick?: () => void;
  chevron?: boolean;
  tone?: RowTone;
  center?: boolean;
  children?: React.ReactNode;
}) {
  const interactive = !!(href || onClick);
  const color = tone === "blue" ? "text-blue" : tone === "red" ? "text-red" : "text-label";
  const body = (
    <>
      {Icon && (
        <span className="mr-3 flex h-[29px] w-[29px] shrink-0 items-center justify-center rounded-[7px] bg-label text-white">
          <Icon size={17} strokeWidth={2.1} />
        </span>
      )}
      <span className={`min-w-0 flex-1 py-[11px] ${center ? "text-center" : ""}`}>
        <span className={`block text-[17px] leading-[22px] ${color}`}>{label}</span>
        {detail && <span className="mt-0.5 block text-[15px] leading-[20px] text-label-2">{detail}</span>}
      </span>
      {value !== undefined && <span className="ml-3 shrink-0 text-[17px] text-label-2">{value}</span>}
      {children && <span className="ml-3 flex shrink-0 items-center">{children}</span>}
      {chevron && <ChevronRight size={20} strokeWidth={2.2} className="ml-1.5 shrink-0 text-label-3/70" />}
    </>
  );
  const cls = `ios-row relative flex min-h-[44px] w-full items-center px-4 text-left select-none ${
    interactive ? "transition-colors duration-75 active:bg-black/[0.07]" : ""
  }`;
  const style = { ["--inset" as string]: Icon ? "57px" : "16px" };
  if (href)
    return (
      <Link href={href} className={cls} style={style} onTouchStart={() => undefined}>
        {body}
      </Link>
    );
  if (onClick)
    return (
      <button type="button" onClick={onClick} className={cls} style={style} onTouchStart={() => undefined}>
        {body}
      </button>
    );
  return (
    <div className={cls} style={style}>
      {body}
    </div>
  );
}

/* ------------------------------------------------------------------ Action sheet */

type SheetAction = { label: string; destructive?: boolean; onSelect: () => void };

/** iOS action sheet: a message, the actions, and a separate Cancel button. Slides up, leaves downward. */
export function ActionSheet({
  open,
  onClose,
  title,
  message,
  actions,
}: {
  open: boolean;
  onClose: () => void;
  title?: string;
  message?: string;
  actions: SheetAction[];
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-50 flex items-end justify-center">
          <motion.div
            className="absolute inset-0 bg-black/35"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={spring}
            onClick={onClose}
          />
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label={title}
            className="relative w-full max-w-md px-2 pb-[max(8px,env(safe-area-inset-bottom))]"
            initial={{ y: "110%" }}
            animate={{ y: 0 }}
            exit={{ y: "110%" }}
            transition={sheetSpring}
          >
            <div className="overflow-hidden rounded-[14px] bg-card">
              {(title || message) && (
                <div className="hairline px-4 py-3.5 text-center">
                  {title && <p className="text-[13px] font-semibold text-label-2">{title}</p>}
                  {message && <p className="mt-0.5 text-[13px] leading-[1.4] text-label-2">{message}</p>}
                </div>
              )}
              {actions.map((a, i) => (
                <button
                  key={a.label}
                  type="button"
                  onClick={a.onSelect}
                  onTouchStart={() => undefined}
                  className={`block h-[57px] w-full text-[20px] transition-colors duration-75 active:bg-black/[0.07] ${
                    a.destructive ? "text-red" : "text-blue"
                  } ${i > 0 ? "hairline-top" : ""}`}
                >
                  {a.label}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={onClose}
              onTouchStart={() => undefined}
              className="mt-2 block h-[57px] w-full rounded-[14px] bg-card text-[20px] font-semibold text-blue transition-colors duration-75 active:bg-fill"
            >
              Cancel
            </button>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
