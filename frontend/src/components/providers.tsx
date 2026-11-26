"use client";

import { MotionConfig } from "motion/react";
import { spring } from "./motion";

// reducedMotion="user": with Reduce Motion on, transforms are skipped and only opacity animates,
// so slides become cross-fades.
export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <MotionConfig reducedMotion="user" transition={spring}>
      {children}
    </MotionConfig>
  );
}
