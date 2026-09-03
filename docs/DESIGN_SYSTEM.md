# ArewaLink 2.0 — Design System Specification

## 1. Design Philosophy
The ArewaLink Design System unites Northern Nigerian cultural identity with clean, modern, international UX design principles.
- **Tone:** Premium, mature, modern, calm, professional, fast, clean, human, trustworthy.
- **Cultural Identity:** Refined Arewa Green (`#0F5A38`) and controlled Sahara Gold (`#D4AF37`) accenting high-contrast Sand and Charcoal Pine surfaces.

---

## 2. Implemented Color Tokens

### Primary — Arewa Green
| Token Name | Hex Code | Purpose |
|---|---|---|
| `color.primary.50` | `#EBF5F0` | Light tint container backgrounds |
| `color.primary.100` | `#D2E8DD` | Surface container borders |
| `color.primary.200` | `#A5D2BC` | Light mode secondary highlights |
| `color.primary.400` | `#419E70` | Focus rings & dark mode interactive highlights |
| `color.primary.500` | `#1B8A5A` | Dark mode primary interactive button |
| `color.primary.600` | `#0F5A38` | **Brand Primary Default (Light Mode Primary)** |
| `color.primary.700` | `#0B4228` | Active/pressed state |
| `color.primary.900` | `#041B10` | Deep contrast text containers |

### Accent — Sahara Gold (Strictly Controlled Accent)
| Token Name | Hex Code | Purpose |
|---|---|---|
| `color.accent.50` | `#FDFBF0` | Highlight background tint |
| `color.accent.100` | `#FAF4D8` | Chip highlight |
| `color.accent.400` | `#E5C158` | Dark mode gold highlight |
| `color.accent.500` | `#D4AF37` | **Brand Accent Default** (Badges, typing dots, icons) |
| `color.accent.600` | `#B89628` | Active accent |
| `color.accent.800` | `#645112` | Dark text on gold |

### Surfaces & Backgrounds
- **Dark Mode:**
  - Background: `#0F1411` (Deep Charcoal Pine)
  - Card & Surface: `#161E1A`
  - Border & Dividers: `#24322B`
  - Text Primary: `#F0F4F2`, Text Secondary: `#9AAFA5`, Text Muted: `#677E73`
- **Light Mode:**
  - Background: `#F8FAF9` (Crisp Sand)
  - Card & Surface: `#FFFFFF`
  - Border: `#E2E8E5`, Dividers: `#EBEFEA`
  - Text Primary: `#141D18`, Text Secondary: `#4F655A`, Text Muted: `#859C90`

---

## 3. Typography Scale
- **Display / UI Font:** `Plus Jakarta Sans`, sans-serif
- **Code / Monospace Font:** `JetBrains Mono`, monospace
- **Scale:**
  - `xs`: 12px (Line height 16px) — badges, timestamps, hints
  - `sm`: 14px (Line height 20px) — buttons, secondary text, input text
  - `base`: 16px (Line height 24px) — body reading
  - `lg`: 18px (Line height 28px) — card headers, section titles
  - `xl`: 20px (Line height 28px) — app bar titles
  - `2xl`: 24px (Line height 32px) — page headlines
  - `3xl`: 30px (Line height 36px) — hero displays

---

## 4. Spacing, Radii & Elevations
- **Base Grid:** 4px / 8px scale (`4px`, `8px`, `12px`, `16px`, `24px`, `32px`, `48px`, `64px`)
- **Radii:** `sm: 4px`, `md: 8px` (inputs/buttons), `lg: 12px` (cards), `xl: 16px` (dialogs), `full: 9999px` (pills, avatars)
- **Elevations:** Restrained subtles (`sm: 0 1px 2px`, `md: 0 4px 6px`, `lg: 0 10px 15px`).

---

## 5. Reusable Component Suite (Step 02 Implemented)
1. **Buttons:** Primary, Secondary, Tertiary/Ghost, Sahara Accent, Destructive, Outline, Icon Button, Loading Button, Disabled Button (`sm`, `md`, `lg`, `icon`).
2. **Inputs:** Text, Password (with eye toggle), Search (with clear button), Multiline Textarea, Label, Hint, Validation Error, Disabled.
3. **Avatars:** Image, Initials fallback, Group stack, Realtime Presence Dots (`xs`, `sm`, `md`, `lg`, `xl`, `2xl`).
4. **Status Indicators:** User Presence (Online, Offline, Away, Busy, Typing animated wave dots), Message Delivery (Sending, Sent, Delivered, Read, Failed).
5. **Badges & Chips:** Status pills, unread count badges, selectable filter chips.
6. **Cards & List Items:** Structured container with elevation/border variants, interactive conversation/contact rows.
7. **Dividers:** Horizontal and vertical dividers with optional centered label.
8. **Feedback & Modals:** Toast notification system (`useToast`), Dialog, ConfirmDialog, BottomSheet (mobile drawer).
9. **Loading & Skeletons:** Spinners, pulsing dots, shimmer skeleton cards & list items.
10. **Application States:** EmptyState, ErrorState with retry, OfflineBanner, PermissionDeniedState, UnavailableState.

---

## 6. Accessibility & Animation Guidelines
- **Contrast:** Strictly WCAG AA compliant (4.5:1 for body text, 3:1 for interactive controls).
- **Keyboard Navigation:** Full focus-visible rings (`focus-visible:ring-2`), Enter/Space activation on interactive list items and dialogs.
- **Escape Key:** Automatic dismissal for modal dialogs and bottom sheets with body scroll lock.
- **Animation Principles:** Purposeful, subtle 150ms transitions. Fast active click feedback (`active:scale-[0.98]`). Zero unnecessary bouncing.
