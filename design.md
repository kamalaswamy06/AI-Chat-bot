# PeerPulse Design System: iOS White

The single source of truth for how PeerPulse looks, moves and feels. Every UI change follows this file.

- **Look:** iOS light ("white") theme, **monochrome**: black, white and grays, with system blue used *only* for
  buttons and controls. Light only; the app does not switch to dark mode.
- **Feel:** iOS-style interaction from the *apple-design* principles (Emil Kowalski,
  github.com/emilkowalski/skills), drawn from Apple's public WWDC design talks and rewritten for the web.
- **Code:** tokens live in `frontend/src/app/globals.css`, springs in `frontend/src/components/motion.ts`,
  components in `frontend/src/components/ui.tsx`.

---

## 1. Principles

1. **Content first.** Black on white, quiet chrome. Blue means "you can tap this", and nothing else.
2. **Respond instantly.** Every touch gets feedback on touch-down, never on release.
3. **Interruptible beats smooth.** Any animation can reverse mid-flight from exactly where it is, carrying its speed.
4. **Physical, not scripted.** Springs instead of durations; drag is 1:1; edges rubber-band.
5. **Calm for a wellbeing study.** No streak-shaming red, no flashing, no infinite feeds. Encourage, don't alarm.

---

## 2. Colour: iOS white theme

### Backgrounds and surfaces

| Token | Value | iOS name | Use |
|---|---|---|---|
| `--bg` | `#F2F2F7` | systemGroupedBackground | Page background on every screen except chat |
| `--card` | `#FFFFFF` | secondarySystemGroupedBackground | Cards, list groups, sheets, chat background |
| `--fill` | `rgba(118,118,128,0.12)` | tertiarySystemFill | Segmented controls, inputs inside white cards, secondary buttons |
| `--fill-strong` | `rgba(120,120,128,0.20)` | systemFill | Slider tracks, progress tracks |
| `--bubble` | `#E9E9EB` | (Messages) | Received chat bubbles |

### Text

| Token | Value | Use |
|---|---|---|
| `--label` | `#000000` | Primary text (iOS label) |
| `--label-2` | `#6E6E73` | Secondary text. Darker than iOS's `rgba(60,60,67,.6)` so it passes WCAG AA (5:1 on white) |
| `--label-3` | `#8E8E93` | Placeholders, hints, chart axis labels only (never essential text) |

### Lines

| Token | Value | Use |
|---|---|---|
| `--separator` | `rgba(60,60,67,0.29)` | 0.5px hairlines between rows and under bars |
| `--separator-opaque` | `#C6C6C8` | Borders where translucency would look muddy |

### Accent: blue, for buttons and controls only

| Token | Hex | Use |
|---|---|---|
| `--blue` | `#007AFF` | Filled and tinted buttons, links, the send button, slider fill, checkboxes, focus rings |
| `--red` | `#FF3B30` | **Only** error messages and the withdraw/delete action |

Blue is never used for text that isn't tappable, data, icons, badges, headings or decoration.

### Everything else is black, white or gray

| Element | Colour |
|---|---|
| Headings, numbers, stats, icons | `--label` (black) |
| Secondary text, labels, "From Pulse" | `--label-2` |
| Logo | Black rounded square, white pulse line |
| Feature / mentor icons | White icon on a black rounded square |
| Charts, series 1 (screen time) | `--label` (black) |
| Charts, series 2 (study time) | `--chart-2` (`#C7C7CC`) |
| Sent chat bubble | Black with white text |
| Received chat bubble | `--bubble` (`#E9E9EB`) with black text |
| Badges (e.g. study group) | Black with white text, or `--fill` with black text |
| Progress bars | Black on `--fill-strong` |
| Mood | Monochrome line icons (no emoji) |
| Grays available | `#8E8E93` `#AEAEB2` `#C7C7CC` `#D1D1D6` `#E5E5EA` `#F2F2F7` |

No gradients, no coloured backgrounds, no colour-coded data. Tinted buttons use blue at 12% (`bg-blue/12`) with blue text.

---

## 3. Typography

Font: **Inter** (closest free match to SF Pro), falling back to `-apple-system, BlinkMacSystemFont, "SF Pro Text", "Segoe UI", sans-serif`.
Numbers in stats and tables use `tabular-nums`.

| Style | Size / line height | Weight | Tracking | Use |
|---|---|---|---|---|
| Display (`.display`) | 36–88px / 1.04 | 700 | −0.035em | Page heroes, greetings |
| Large Title | 34 / 41 | 700 | −0.025em | Screen titles |
| Title 1 (`.title`) | 28 / 34 | 700 | −0.025em | Section titles, big numbers |
| Title 2 | 22 / 28 | 700 | −0.02em | Sheet titles |
| Title 3 | 20 / 25 | 600 | −0.015em | Card titles |
| Headline (`.headline`) | 17 / 22 | 600 | −0.015em | Row titles, emphasis |
| Body | 17 / 22 | 400 | −0.01em | Default text, chat bubbles |
| Callout | 16 / 21 | 400 | 0 | Card body copy |
| Subheadline | 15 / 20 | 400 | 0 | Secondary text, buttons (sm) |
| Footnote | 13 / 18 | 400 | 0 | Labels under stats, disclaimers |
| Caption | 12 / 16, 11 / 13 | 400 | 0 | Chart axes, timestamps |

**Rule:** tracking tightens and line height closes as type grows. Small text is never tracked negatively.
Body text never goes below 15px; inputs are 17px so iOS Safari doesn't zoom on focus.

---

## 4. Layout, spacing, shape

- **Grid:** 4px base. Common steps: 4, 8, 12, 16, 20, 24, 32, 48.
- **Side margins:** 16px on phones, 20px from 640px up. Content max width: 768px (app), 1024px (landing).
- **Touch targets:** at least 44 × 44px.
- **Corner radius:**

| Element | Radius |
|---|---|
| Cards, stat tiles, check-in card | 16px |
| Inset grouped lists | 12px |
| Sheets (top corners) | 28px |
| Large buttons, inputs, option rows | 16px |
| Pill buttons, chips, nav tabs | full (capsule) |
| Segmented control / thumb | 11px / 9px |
| App icon / logo | 22% of size |

- **Elevation:** iOS white is flat. Cards on `--bg` get no real shadow, at most `0 1px 2px rgba(0,0,0,.04)`.
  Real shadows are only for things that float: sheets, segmented thumbs, slider thumbs, the primary CTA.
- **Separators:** 0.5px `--separator`, inset to the text start on list rows.

---

## 5. Materials (glass)

| Surface | Background | Filter |
|---|---|---|
| Top navigation bar | `rgba(255,255,255,0.72)` | `blur(20px) saturate(180%)` + bottom hairline |
| Chat composer bar | same | same + top hairline |

- **One glass layer only.** Never put glass on glass (no glass card inside a glass bar), and never light glass on a light glass panel.
- Content scrolls *under* the glass; that's what makes it read as glass.
- With **Reduce Transparency** on, glass becomes solid `--bg`.

---

## 6. App structure (native iOS patterns)

PeerPulse is laid out like an iOS app, not a website. Building blocks live in `frontend/src/components/ios.tsx`.

| Pattern | Where | Rules |
|---|---|---|
| **Tab bar** (`TabBar`) | Bottom of every signed-in screen | Glass, 50px plus the home-indicator safe area. Icon above a 10px label. Active tab blue, inactive `--label-3`. Participants: Today · Mentor · Settings. Researchers: Overview · Settings. Switching tabs has no animation, as on iOS |
| **Navigation bar** (`NavBar`) | Top of every screen | 44px. Transparent over a large title; fades to glass with a small centred title as the large title scrolls away. `opaque` for chat |
| **Large title** (`LargeTitle`) | Top-level screens | 34px bold, optional small-caps line above (the date on Today) |
| **Back button** (`BackButton`) | Pushed screens | Blue "‹ Back" or "‹ Welcome" on the left of the nav bar |
| **Inset grouped list** (`ListSection`, `ListRow`) | Settings, forms, exports | 16px side margin, radius 12, white rows of at least 44px, 0.5px separators inset to where the text starts, uppercase Footnote header, Footnote footer. Tappable rows highlight gray on touch-down (they don't scale) |
| **Row icons** | Settings rows | White glyph on a 29px black rounded square (radius 7): Settings-style, monochrome |
| **Action sheet** (`ActionSheet`) | Confirming sign-out and withdrawal | Slides up from the bottom: message, actions (red only for delete), separate bold Cancel |
| **Sheet** (`Sheet`) | Check-in, About, Support | Drag to dismiss, see §8 |
| **Welcome screen** | `/` | Apple onboarding layout: app icon, "Welcome to PeerPulse", 4 feature rows with line icons, footnote, Continue button |
| **Pushed screens** (`PushIn`) | Sign in, consent | Slide in from the right on open |
| **Chat** | Mentor tab | White, Messages-style. The message field (rounded pill with a blue send button) shares the tab bar's glass layer, so there is no glass on glass |

**Font:** `-apple-system` first, so iPhones and Macs get the real SF font. Inter is the fallback elsewhere.

## 7. Components

**Buttons** (all press with scale 0.97, see §8)

| Variant | Look | Use |
|---|---|---|
| Filled | `--blue` background, white text | One primary action per screen |
| Tinted | blue at 12%, blue text | Secondary positive actions (Helpful, Export) |
| Gray | `--fill`, black text | Neutral (Cancel, Not really) |
| Plain | text only, blue | Tertiary (Sign in in the nav) |
| Destructive | red at 12%, red text | Withdraw / delete, always with an inline confirm step |

Sizes: sm 36px capsule · md 44px capsule · lg 52px full-width, radius 16.

**Cards**: white, radius 22, padding 16–24. Stat tiles show the number in black Title 1 with a gray Footnote label.

**Segmented control**: `--fill` track, white thumb with a soft shadow that slides between options on a spring (`layoutId`).

**Switch**: iOS 51 × 31 track, `--fill-strong` when off and blue when on (it's a control), 27px white knob
sliding on the default spring. Used for on/off settings such as the daily reminder.

**Settings card** (e.g. Daily reminder): white card; title row with a Headline, gray Subheadline and a switch;
extra rows below a 0.5px hairline; status and help text in Footnote `--label-2`.

**Slider**: 4px `--fill-strong` track, blue fill up to the thumb, 28px white thumb with an iOS shadow. Value shown as a black Title 1 number above.

**Text fields**: 52px, radius 16, 17px text. White on gray pages, `--fill` inside white cards and sheets. Focus ring: 3px blue at 40%.

**Sheet**: white, slides up from the bottom, grabber 36 × 5px. See §7 for drag behaviour.

**Chat**: white page like Messages.
Sent bubbles: black with white text, radius 20 with the bottom-right corner at 6.
Received: `--bubble` (`#E9E9EB`) with black text, bottom-left corner at 6.
Max width 82%. Typing indicator: three gray dots.

**Nudge card**: white card, "FROM PULSE" Footnote caps in `--label-2`, Body text, Tinted + Gray buttons.

**Navigation**: glass top bar with the logo, a capsule tab switcher (white pill slides between tabs), and a plain "Sign out".

---

## 8. Motion

### The 17 interaction principles (with the numbers)

| # | Principle | Rule |
|---|---|---|
| 01 | Respond on press | Feedback on touch-down: `scale(0.97)` within 100ms |
| 02 | Direct manipulation | Dragged things move 1:1 and keep the grab point (pointer capture) |
| 03 | **Interruptible** | **Most important.** Any animation can turn around mid-flight from where it is |
| 04 | Springs, not curves | No fixed durations; damping and response instead |
| 05 | Velocity handoff | A flick's speed carries into the following animation (v ÷ distance) |
| 06 | Momentum | Predict where a throw would land (deceleration ≈ 0.998), then snap there |
| 07 | Spatial consistency | Things leave the way they came in |
| 08 | Hint the direction | In-between frames point toward where things are going |
| 09 | Rubber-banding | Past an edge, resist softly (constant 0.55) instead of stopping dead |
| 10 | Gesture details | Highlight on touch; ~10px threshold before a drag commits |
| 11 | Smooth frames | Animate only `transform` and `opacity` |
| 12 | Materials & depth | Translucent layers with `backdrop-filter`; never light glass on light glass |
| 13 | Multimodal feedback | Motion, sound and haptics fire in the same frame, only when it matters |
| 14 | Reduced motion | `prefers-reduced-motion`: slides become gentle cross-fades |
| 15 | Typography | Tracking and line height change with size (−0.02em and tighter for large type) |
| 16 | The eight principles | Purpose, Agency, Responsibility, Familiarity, Flexibility, Simplicity, Craft, Delight |
| 17 | Process | Prototype, play it in slow motion, test with real people on a real phone |

### Springs

| Interaction | Damping | Response | `motion` config |
|---|---|---|---|
| Default UI | 1.0 | 0.3–0.4s | `{ type: "spring", bounce: 0, visualDuration: 0.35 }` |
| Move / reposition | 1.0 | 0.4s | `bounce: 0, visualDuration: 0.4` |
| Rotation | 0.8 | 0.4s | `bounce: 0.2, visualDuration: 0.4` |
| Drawer / sheet | 0.8 | 0.3s | `bounce: 0.2, visualDuration: 0.3` |
| Press down | 1.0 | 0.1s | `bounce: 0, visualDuration: 0.1` |
| Release | 1.0 | 0.3s | `bounce: 0, visualDuration: 0.3` |

Bounce only after a flick (a gesture threw it). Taps and toggles never bounce.

### Cheat sheet

| What | Value |
|---|---|
| Press feedback | `scale(0.97)` · 100ms |
| Default spring | damping 1.0 · response 0.3–0.4 |
| After a flick | damping ~0.8 |
| Drag start | ~10px, then 1:1 |
| Past an edge | rubber-band, 0.55 |
| Flick landing | deceleration ≈ 0.998 |
| Glass | `blur(20px) saturate(180%)` |
| Big headlines | `letter-spacing: −0.02em` or tighter |
| Animate only | `transform`, `opacity` |
| Reduce Motion | cross-fade, no slide |

### How it's applied in PeerPulse

- `<Providers>` wraps the app in `<MotionConfig reducedMotion="user" transition={spring}>`.
- `<Pressable>` / `<Button>` / `<PressLink>`: `whileTap={{ scale: .97 }}` with the press spring, release spring back.
- `<Sheet>`: enters from the bottom and exits to the bottom (spatial consistency); drag down 1:1 to dismiss
  (closes past 140px or a flick over 600px/s); top edge rubber-bands; closing mid-animation reverses in place.
- Segmented thumb and nav pill move on the default spring via `layoutId`.
- Lists (nudges, chat bubbles) enter with a small rise + fade and leave the way they came.
- Colour changes may use a short CSS transition (150ms). Movement never does.

---

## 9. Accessibility

- **Reduce Motion:** transforms off, opacity cross-fades stay. CSS keyframes (typing dots) stop.
- **Reduce Transparency:** glass becomes solid.
- **Increase Contrast:** `--label-2` becomes `--label`, separators darken.
- **Contrast:** body text ≥ 4.5:1 (`--label`, `--label-2` on white and `#F2F2F7`). `--label-3` never carries essential text.
- **Focus:** visible 3px blue ring on every interactive element; never remove outlines without a replacement.
- **Semantics:** segmented controls are `radiogroup`/`radio`, checkboxes have `aria-checked`, sheets are `dialog` with `aria-modal`, Escape closes them.
- **Colour is never the only signal:** charts have a legend and labels; selected states also change weight or show a check;
  mood icons have text names (`aria-label`).

---

## 10. Voice (UI copy)

- Plain, warm, second person: "Log today's check-in", not "Submit daily entry".
- Short. Buttons are verbs: "Save check-in", "Withdraw and delete".
- Never shame. "Your social media dropped from 4h to 2.5h" over "You spent too long on your phone".
- Pulse is "an AI study mentor", never a counsellor or therapist.

---

## 11. Test it in 60 seconds

Before shipping any UI change, on a real phone:

| Do this | You should see |
|---|---|
| Press and hold a button | It shrinks the moment you touch it, before you let go |
| Open the check-in sheet, close it halfway | It turns around from where it is. No jump, no restart |
| Flick the sheet down | It keeps your speed and settles |
| Drag the sheet up past the top | It stretches, resists, then springs back |
| Turn on Reduce Motion | Slides become quick fades |
| Look at the biggest headline | Letters sit tighter than the body text |

---

## 12. Don't

- ✗ Any colour other than black, white, grays and button blue (plus red for errors and delete only)
- ✗ Gradients, colourful icons or emoji in the UI
- ✗ Blue on anything that isn't tappable
- ✗ Dark backgrounds or dark sections (this app is light only)
- ✗ Glass on glass, or glass with no content scrolling behind it
- ✗ CSS `ease-in-out` or fixed durations for movement
- ✗ Animating `width`, `height`, `top`, `left`, `box-shadow` or `filter`
- ✗ Bounce on taps, toggles or page loads
- ✗ Heavy drop shadows on cards
- ✗ Apple logos, Apple product names in UI, or SF Pro font files (licence). We follow the *style*, not the brand
