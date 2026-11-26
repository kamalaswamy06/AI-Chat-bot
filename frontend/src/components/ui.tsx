"use client";

import { AnimatePresence, motion, type HTMLMotionProps, type PanInfo } from "motion/react";
import Link from "next/link";
import { useEffect, useId } from "react";
import { pressSpring, releaseSpring, sheetSpring, spring } from "./motion";

/* ------------------------------------------------------------------ Pressable / Button */

type Variant = "primary" | "secondary" | "plain" | "danger" | "tinted";
type Size = "sm" | "md" | "lg";

const variants: Record<Variant, string> = {
  primary: "bg-blue text-white",
  secondary: "bg-fill text-label",
  tinted: "bg-blue/12 text-blue",
  plain: "bg-transparent text-blue",
  danger: "bg-red/12 text-red",
};
const sizes: Record<Size, string> = {
  sm: "h-9 px-4 text-[15px] rounded-full",
  md: "h-11 px-5 text-[17px] rounded-full",
  lg: "h-[52px] px-7 text-[17px] rounded-2xl w-full",
};

/** Responds on touch-down (scale .97 in ~100ms), springs back on release. */
export function Pressable({ className = "", ...props }: HTMLMotionProps<"button">) {
  return (
    <motion.button
      whileTap={{ scale: 0.97, transition: pressSpring }}
      transition={releaseSpring}
      className={`select-none touch-manipulation ${className}`}
      {...props}
    />
  );
}

export function Button({
  variant = "primary",
  size = "md",
  className = "",
  disabled,
  ...props
}: HTMLMotionProps<"button"> & { variant?: Variant; size?: Size }) {
  return (
    <Pressable
      disabled={disabled}
      className={`inline-flex items-center justify-center gap-2 font-semibold tracking-[-0.01em] ${sizes[size]} ${
        variants[variant]
      } disabled:opacity-40 disabled:pointer-events-none ${className}`}
      {...props}
    />
  );
}

/** A link that presses like a button. */
export function PressLink({
  href,
  variant = "primary",
  size = "md",
  className = "",
  children,
}: {
  href: string;
  variant?: Variant;
  size?: Size;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <motion.div
      whileTap={{ scale: 0.97, transition: pressSpring }}
      transition={releaseSpring}
      className={size === "lg" ? "flex w-full" : "inline-flex"}
    >
      <Link
        href={href}
        className={`inline-flex items-center justify-center gap-2 font-semibold tracking-[-0.01em] select-none ${sizes[size]} ${variants[variant]} ${className}`}
      >
        {children}
      </Link>
    </motion.div>
  );
}

/* ------------------------------------------------------------------ Segmented control */

export function Segmented<T extends string | number>({
  value,
  onChange,
  options,
  className = "",
}: {
  value: T;
  onChange: (v: T) => void;
  options: { value: T; label: React.ReactNode }[];
  className?: string;
}) {
  const id = useId();
  return (
    <div role="radiogroup" className={`flex rounded-[11px] bg-fill p-[3px] ${className}`}>
      {options.map((o) => {
        const active = o.value === value;
        return (
          <Pressable
            key={String(o.value)}
            role="radio"
            aria-checked={active}
            type="button"
            onClick={() => onChange(o.value)}
            className="relative flex-1 h-9 rounded-[9px] text-[15px] font-medium"
          >
            {active && (
              <motion.span
                layoutId={`seg-${id}`}
                transition={spring}
                className="absolute inset-0 rounded-[9px] bg-card shadow-[var(--shadow-float)]"
              />
            )}
            <span className={`relative ${active ? "text-label" : "text-label-2"}`}>{o.label}</span>
          </Pressable>
        );
      })}
    </div>
  );
}

/* ------------------------------------------------------------------ Switch */

/** iOS switch: 51×31, blue when on, knob moves on the default spring. */
export function Switch({
  checked,
  onChange,
  disabled,
  label,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  disabled?: boolean;
  label: string;
}) {
  return (
    <motion.button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      whileTap={{ scale: 0.97, transition: pressSpring }}
      transition={releaseSpring}
      className={`relative h-[31px] w-[51px] shrink-0 rounded-full transition-colors duration-200 disabled:opacity-40 ${
        checked ? "bg-blue" : "bg-fill-strong"
      }`}
    >
      <motion.span
        initial={false}
        animate={{ x: checked ? 20 : 0 }}
        transition={spring}
        className="absolute left-[2px] top-[2px] h-[27px] w-[27px] rounded-full bg-white shadow-[0_3px_8px_rgba(0,0,0,0.15),0_3px_1px_rgba(0,0,0,0.06)]"
      />
    </motion.button>
  );
}

/* ------------------------------------------------------------------ Slider */

export function Slider({
  label,
  value,
  onChange,
  max = 16,
  step = 0.5,
  unit = "h",
}: {
  label: string;
  value: number;
  onChange: (v: number) => void;
  max?: number;
  step?: number;
  unit?: string;
}) {
  const pct = `${(value / max) * 100}%`;
  return (
    <label className="block">
      <div className="flex items-baseline justify-between">
        <span className="text-[15px] text-label-2">{label}</span>
        <span className="title text-[28px] tabular-nums">
          {value % 1 ? value.toFixed(1) : value}
          <span className="ml-0.5 text-[17px] text-label-2 font-semibold">{unit}</span>
        </span>
      </div>
      <input
        type="range"
        className="ios mt-1"
        min={0}
        max={max}
        step={step}
        value={value}
        style={{ ["--pct" as string]: pct }}
        onChange={(e) => onChange(Number(e.target.value))}
      />
    </label>
  );
}

/* ------------------------------------------------------------------ Text field */

export function Field({ label, className = "", ...props }: React.InputHTMLAttributes<HTMLInputElement> & { label: string }) {
  return (
    <label className="block">
      <span className="sr-only">{label}</span>
      <input
        placeholder={label}
        className={`w-full h-[52px] rounded-2xl bg-card px-4 text-[17px] text-label placeholder:text-label-3 outline-none focus:ring-[3px] focus:ring-blue/40 ${className}`}
        {...props}
      />
    </label>
  );
}

/* ------------------------------------------------------------------ Sheet */

/**
 * iOS-style bottom sheet: slides up, drag down 1:1 to dismiss, rubber-bands at the top,
 * a flick hands its velocity to the dismissal, and closing mid-animation turns around in place.
 */
export function Sheet({
  open,
  onClose,
  title,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title?: string;
  children: React.ReactNode;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [open, onClose]);

  function onDragEnd(_: unknown, info: PanInfo) {
    if (info.offset.y > 140 || info.velocity.y > 600) onClose();
  }

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center">
          <motion.div
            className="absolute inset-0 bg-black/40"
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
            className="relative w-full max-w-lg max-h-[92dvh] overflow-y-auto rounded-t-[28px] sm:rounded-[28px] bg-card pb-[max(24px,env(safe-area-inset-bottom))] shadow-2xl"
            initial={{ y: "100%" }}
            animate={{ y: 0 }}
            exit={{ y: "100%" }}
            transition={sheetSpring}
            drag="y"
            dragConstraints={{ top: 0, bottom: 0 }}
            dragElastic={{ top: 0.08, bottom: 1 }}
            dragTransition={{ bounceStiffness: 400, bounceDamping: 32 }}
            onDragEnd={onDragEnd}
          >
            <div className="sticky top-0 z-10 bg-card pt-2 pb-1 cursor-grab active:cursor-grabbing">
              <div className="mx-auto h-[5px] w-9 rounded-full bg-fill-strong" />
              {title && <h2 className="title text-[22px] px-6 pt-4">{title}</h2>}
            </div>
            <div className="px-6 pt-3">{children}</div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}

/* ------------------------------------------------------------------ Misc */

export function Spinner({ className = "" }: { className?: string }) {
  return (
    <span className={`inline-flex gap-1 ${className}`} aria-label="Loading">
      {[0, 1, 2].map((i) => (
        <span key={i} className="typing-dot h-2 w-2 rounded-full bg-label-3" style={{ animationDelay: `${i * 0.15}s` }} />
      ))}
    </span>
  );
}

export function ErrorText({ children }: { children: React.ReactNode }) {
  return (
    <AnimatePresence initial={false}>
      {children ? (
        <motion.p
          initial={{ opacity: 0, y: -4 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -4 }}
          className="text-[15px] text-red"
          role="alert"
        >
          {children}
        </motion.p>
      ) : null}
    </AnimatePresence>
  );
}
