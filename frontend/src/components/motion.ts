import type { Transition } from "motion/react";

/** Default UI spring: damping 1.0, response ~0.35s. No bounce. */
export const spring: Transition = { type: "spring", bounce: 0, visualDuration: 0.35 };

/** Sheets and drawers: damping 0.8, response 0.3. */
export const sheetSpring: Transition = { type: "spring", bounce: 0.2, visualDuration: 0.3 };

/** Press feedback: reacts within ~100ms of touch-down. */
export const pressSpring: Transition = { type: "spring", bounce: 0, visualDuration: 0.1 };

/** Release: settles back a little slower than the press. */
export const releaseSpring: Transition = { type: "spring", bounce: 0, visualDuration: 0.3 };
