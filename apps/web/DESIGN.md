---
name: PickFlix
description: Pick a movie together. One cinema marquee on a red ribbed wall.
colors:
  wall: "#6e0f1a"
  wall-rib: "#5c0b15"
  ink-2: "#4c0a13"
  ink-3: "#7c1a27"
  velvet: "#3d070e"
  frame: "#171113"
  line: "#c0848a"
  line-soft: "#8c3a45"
  board: "#f4f1ea"
  rail: "#2a2426"
  ink: "#160c0e"
  cream: "#fff3ec"
  muted: "#f2d3cc"
  faint: "#e3b8b1"
  board-muted: "#5e504d"
  brass: "#f4b740"
  brass-hover: "#ffcb63"
  error: "#ffd0c8"
  success: "#c9e8b3"
typography:
  display:
    fontFamily: "Archivo Variable, Arial Narrow, Arial, sans-serif"
    fontSize: "clamp(2.1rem, 8.6cqi, 5.75rem)"
    fontWeight: 800
    lineHeight: 1
    letterSpacing: "0.03em"
    fontVariation: "\"wdth\" 72"
  headline:
    fontFamily: "Archivo Variable, Arial Narrow, Arial, sans-serif"
    fontSize: "clamp(2rem, 5.2vw, 4.75rem)"
    fontWeight: 800
    lineHeight: 1
    letterSpacing: "0.02em"
    fontVariation: "\"wdth\" 74"
  title:
    fontFamily: "Archivo Variable, Arial Narrow, Arial, sans-serif"
    fontSize: "clamp(1.45rem, 1.1rem + 1vw, 2.1rem)"
    fontWeight: 800
    lineHeight: 1.1
    fontVariation: "\"wdth\" 74"
  body:
    fontFamily: "Archivo Variable, Arial, sans-serif"
    fontSize: "1rem"
    fontWeight: 400
    lineHeight: 1.5
    fontFeature: "\"tnum\""
  label:
    fontFamily: "Archivo Variable, Arial, sans-serif"
    fontSize: "1rem"
    fontWeight: 800
    lineHeight: 1.1
    letterSpacing: "0.04em"
    fontVariation: "\"wdth\" 82"
rounded:
  sm: "6px"
  md: "8px"
  lg: "10px"
  sheet: "22px"
  pill: "999px"
spacing:
  s1: "4px"
  s2: "8px"
  s3: "12px"
  s4: "16px"
  s5: "24px"
  s6: "32px"
  s7: "48px"
  s8: "72px"
  gutter: "clamp(16px, 3vw, 48px)"
components:
  button-primary:
    backgroundColor: "{colors.brass}"
    textColor: "{colors.ink}"
    typography: "{typography.label}"
    rounded: "{rounded.sm}"
    padding: "10px 18px"
    height: "44px"
  button-primary-hover:
    backgroundColor: "{colors.brass-hover}"
  button-primary-disabled:
    backgroundColor: "transparent"
    textColor: "{colors.faint}"
  button-secondary:
    backgroundColor: "{colors.ink-3}"
    textColor: "{colors.cream}"
    rounded: "{rounded.sm}"
    padding: "10px 18px"
    height: "44px"
  button-ghost:
    backgroundColor: "transparent"
    textColor: "{colors.cream}"
    rounded: "{rounded.sm}"
    padding: "10px 18px"
  button-quiet:
    backgroundColor: "transparent"
    textColor: "{colors.muted}"
    rounded: "{rounded.sm}"
    padding: "10px 10px"
  input:
    backgroundColor: "{colors.board}"
    textColor: "{colors.ink}"
    rounded: "{rounded.sm}"
    padding: "10px 14px"
    height: "48px"
  chip:
    backgroundColor: "{colors.ink-3}"
    textColor: "{colors.cream}"
    rounded: "{rounded.sm}"
    padding: "3px 9px"
  rank-badge:
    backgroundColor: "{colors.board}"
    textColor: "{colors.ink}"
    rounded: "3px"
    padding: "4px 8px 5px"
  rank-badge-first:
    backgroundColor: "{colors.brass}"
    textColor: "{colors.ink}"
    rounded: "3px"
    padding: "4px 8px 5px"
  panel:
    backgroundColor: "{colors.ink-2}"
    textColor: "{colors.cream}"
    rounded: "{rounded.lg}"
  marquee-frame:
    backgroundColor: "{colors.frame}"
    rounded: "{rounded.md}"
    padding: "12px"
  marquee-board:
    backgroundColor: "{colors.board}"
    textColor: "{colors.ink}"
    typography: "{typography.display}"
    rounded: "2px"
  sheet:
    backgroundColor: "{colors.ink-2}"
    textColor: "{colors.cream}"
    rounded: "{rounded.sheet}"
  toast:
    backgroundColor: "{colors.cream}"
    textColor: "{colors.ink}"
    rounded: "14px"
    padding: "12px 16px"
---

# Design System: PickFlix

## Overview

**Creative North Star: "Cinema Red Marquee"**

The whole app stands in front of a cinema: a red ribbed wall, and on it one real marquee sign (a black frame ringed with warm amber bulbs around a warm-white letterboard set in black condensed caps). The sign is the brand's voice. It is the home page's headline, it shrinks to a small sign for the room code in every room, and it lights up again for the winner. Everything else (forms, steps, posters, ballots) sits quietly on the wall so the sign never has competition.

The palette is saturated but easy on the eyes: red does the atmosphere, warm white does the reading, and bulb amber appears only where something matters (the primary action, rank 1, focus). It is a website first; desktop gets the same care as a phone, with the sign scaling fluidly from 320px to wide screens. Type is one family, Archivo, used at condensed widths for anything that belongs on the sign and at normal width for everything you read or operate.

The system replaced a dim charcoal/burgundy/brass "Screening Room" that read as muted and brown. It also rejects the busy hero-plus-cards landing page: the home page is the sign, one form, and three steps.

**Key Characteristics:**
- Cinema-red ribbed wall as the page background, everywhere.
- The marquee sign (black frame, amber bulbs, white letterboard, dark rails) as the single signature component.
- Bulb amber as the only accent.
- Archivo throughout; condensed caps for display, normal width for UI and reading.
- Popcorn poll logo: a popcorn bucket whose stripes are vote bars.
- Flat, tonal red surfaces; shadow only under the sign and floating layers.

## Colors

Three families: wall reds for atmosphere, a warm-white letterboard for reading, and one bulb amber.

### Primary
- **Bulb Amber** (`brass`): filled primary buttons (with dark ink text), the rank-1 badge, switch "on", the count pill, links, text selection, popcorn kernels in the logo. **Bulb Amber Bright** (`brass-hover`) is its hover fill and the focus outline color. The token keeps the legacy name `--brass`; its value is the amber.

### Neutral
- **Cinema Red Wall** (`wall`) with **Rib Shadow** (`wall-rib`): the page background, drawn as a repeating vertical rib (22px wall, 8px rib). Also the bars inside the logo's bucket.
- **Deep Red Panel** (`ink-2`): panels, sheets, the segmented-control track.
- **Raised Red** (`ink-3`): secondary buttons, chips, hover fills, skeleton shimmer.
- **Velvet** (`velvet`): the deepest red for callouts and the curtain pelmet.
- **Sign Black** (`frame`): the marquee frame and the frame around letterboard stat tiles.
- **Letterboard White** (`board`): the sign's board, text inputs, the field-error tag, the logo bucket.
- **Rail** (`rail`): the dark rules between letterboard rows.
- **Ink** (`ink`): dark text on the board, on amber, on toasts and avatars.
- **Cream** (`cream`): primary text on red. **Blush** (`muted`) and **Faint Blush** (`faint`): secondary text and placeholders on red. **Board Grey** (`board-muted`): secondary text on the board.
- **Rose Line** (`line`) and **Soft Rose Line** (`line-soft`): button borders, dividers, the dashed tear rule, input borders on red.
- **Error Pink** (`error`) and **Success Mint** (`success`): state fills and borders, always paired with text or an icon.

Avatar and poster-fallback tints (amber, rose `#e8a79f`, paper `#f4f1ea`, peach `#f2c9a0`) are assigned by id and are decorative, never status.

### Named Rules
**The One Bulb Rule.** Amber is the only accent. It marks the one primary action per view, rank 1, and focus. Never use it for decoration, and don't add a second accent hue.

**The Disabled-Is-Empty Rule.** A disabled primary button becomes a transparent outline (soft rose border, faint text), never dimmed amber over red.

## Typography

**Display Font:** Archivo Variable (with Arial Narrow, Arial), width axis at 72-82%
**Body Font:** Archivo Variable (with Arial)

**Character:** One grotesque family stretched two ways: condensed heavy caps that read like letterboard tiles, and a plain normal-width cut for UI that stays legible at small sizes. Numerals are tabular everywhere.

### Hierarchy
- **Display** (800, `clamp(2.1rem, 8.6cqi, 5.75rem)` against the sign's width, line-height 1, width 72%, uppercase): letterboard rows on the big marquee only.
- **Headline** (800, `clamp(2rem, 5.2vw, 4.75rem)`, line-height 1, width 74%, uppercase): the winner title on the reveal sign.
- **Title** (800, fluid 1.45-2.1rem, width 74%): section titles, room names, empty-state heads; step heads at 1.3rem.
- **Body** (400, 1rem, line-height 1.5): everything you read; attribution and footers capped near 70ch.
- **Label** (800, width 82%, 0.04em tracking, uppercase): primary button text. Field labels are 600 at 0.875rem in blush; small sign labels are 700 at 0.75rem uppercase with 0.08em tracking.

### Named Rules
**The Sign Speaks In Caps Rule.** Uppercase condensed display belongs to things on a sign (marquee rows, the winner title, room codes, the wordmark, primary button labels). Body text, hints and form labels stay sentence case at normal width.

## Layout

A centered column inside a 1440px max width with a fluid gutter (16-48px). Spacing runs on a 4/8 scale (4, 8, 12, 16, 24, 32, 48, 72). Home is a single 1120px column: sign (up to 1040px), then the form (up to 760px), then three steps behind a thin rule (one column on phones, three from 760px). Room screens use a poster grid with a side rail from 1100px and Pool / Add / Settings tabs below it. Breakpoints in use: 560, 640, 760, 900, 1100, 1520px. Touch targets are 44px minimum (36px for small and segmented controls). Fluid type scales between roughly 390 and 1600px viewports.

## Elevation & Depth

Mostly flat and tonal: depth comes from stepping the reds (wall, panel, raised) and from 1px inset rose lines on panels. Real shadow is reserved for things that hang in front of the wall.

### Shadow Vocabulary
- **Lift** (`box-shadow: 0 18px 40px -16px rgb(20 2 6 / 0.7)`): the small marquee, toasts, the wake banner.
- **Big sign** (`box-shadow: 0 30px 70px -10px rgb(20 2 6 / 0.6), inset 0 0 0 1px #3a3034`): the home marquee.
- **Poster** (`box-shadow: 0 0 0 1px rgb(0 0 0 / 0.25), 0 10px 22px -12px rgb(20 2 6 / 0.7)`): poster art.
- **Board glow** (`box-shadow: inset 0 0 28px rgb(90 70 50 / 0.16)`): the slight backlit falloff on the big letterboard.

### Named Rules
**The Hung-On-The-Wall Rule.** Only the sign, posters and floating layers (toasts, banner, sheet) cast shadows. Panels and controls stay flat.

## Shapes

Gently squared: 6px on buttons, inputs, chips and badges; 8px on the sign frame; 10px on panels; 22px on the top of the bottom sheet (all corners from 760px); pills only for the avatar link, switch and count. The letterboard is nearly square (2px) and divided by thick dark rails (4-6px). Bulbs are round radial gradients. Posters are 2:3 at 6px.

## Components

### Buttons
Tactile and plain; one amber call to action per view.
- **Shape:** gently squared (6px), 44px tall (50px large, 36px small, 54px on the home form).
- **Primary:** bulb amber fill, ink text, condensed uppercase label. Hover lightens to the bright amber.
- **Secondary:** raised red fill with a rose border; hover turns the border cream.
- **Ghost:** transparent with a rose border; hover fills raised red. **Quiet:** borderless blush text; hover fills raised red.
- **Focus:** 3px bright-amber outline, 3px offset, everywhere.

### Chips
- **Style:** raised red, cream 0.75rem bold text, 6px corners. Variants: dim (blush text), mint (success fill, ink text).
- **Rank badge:** a tiny letterboard tile (board fill, ink condensed caps, 2px sign-black frame, 3px corners) for every rank; rank 1 alone gets the amber fill. Used on ranked posters, ballot rows and the reveal standings.

### Cards / Containers
- **Corner Style:** 10px.
- **Background:** deep red panel.
- **Shadow Strategy:** none; a 1px inset soft-rose line.
- **Internal Padding:** 16-24px.
- **Callout:** velvet fill, soft-rose border, 12px corners.

### Inputs / Fields
- **Style:** letterboard-white fill, ink text, 2px transparent border, 6px corners, 48px tall.
- **Focus:** border turns amber (plus the global focus outline).
- **Error:** error-pink border and ring; the message is a small white tag with dark red (`#8e1022`) bold text.
- **On-wall variant:** the room-code join field is translucent dark with a soft-rose border and cream uppercase text tracked at 0.15em.

### Navigation
A thin translucent dark band (`rgb(40 4 10 / 0.35)`) top and bottom, 64px tall: Popcorn poll mark + uppercase condensed "PICKFLIX" wordmark left, avatar pill right (raised-red hover). The footer repeats the wordmark beside TMDB / JustWatch attribution.

### The Marquee Sign (signature)
A black frame lined with warm bulbs around a white letterboard.
- **Big sign (home):** bulbs on all four sides at a fluid pitch (24-34px); each line of copy is its own letterboard row separated by dark rails. With motion allowed, alternate bulbs swap glow every 0.9s, and a visible "Pause lights" control stops them. With reduced motion the bulbs hold steady and the control hides.
- **Small sign (rooms, invite gate, crew history):** top and bottom bulb strips at 14px pitch, a short board with the room code or count in condensed caps and a one-line sub.
- **Reveal sign:** larger 20px bulbs that warm up once (1.1s, after a 450ms delay) over the winner's backdrop, carrying the winner title.
- **Stat tiles:** profile facts are tiny letterboards in an 8px black frame.

### Popcorn Poll Logo
A popcorn bucket in letterboard white with three amber kernels; its three wall-red stripes are vote bars of different heights. Used at 34px in the bar and as the favicon on a rounded wall-red square. Earlier rejected marks: film strip, ticket, projector, caption.

### Theatre Curtain
Starting a room draws the red velvet closed in 360ms. The two sides pull apart a beat apart; the pleats bunch and the hems trail as the brass-trimmed pelmet lifts. The reveal takes under 800ms and starts on the new lobby when it mounts. The curtain is skipped with reduced motion.

### Sheet, Toasts
The movie sheet rises from the bottom on phones and centers from 760px, on a deep-red panel over a dark red scrim. Toasts and the "waking up the projector" banner are cream on ink with Lift.

## Do's and Don'ts

### Do:
- **Do** put the page on the ribbed cinema-red wall; never a flat dark or neutral background.
- **Do** say the most important thing on the marquee sign, in condensed uppercase on the white board.
- **Do** keep exactly one amber primary action per view; secondary actions are raised red or ghost.
- **Do** pair dark ink (`ink`) with amber and the board, and cream with the reds.
- **Do** give every looping motion a pause or a reduced-motion fallback (bulbs, curtain, shimmer).
- **Do** design desktop and phone with equal care; the sign and form must work from 320px.
- **Do** call it a "movie session" in copy.

### Don't:
- **Don't** add a second accent color or use amber decoratively.
- **Don't** return to charcoal, burgundy-brown or brass tones; the user found them muted.
- **Don't** add hero imagery, card grids or extra marketing sections that compete with the sign on the home page.
- **Don't** use a typeface other than Archivo.
- **Don't** shadow panels or controls; only things hung in front of the wall get shadow.
- **Don't** replace the Popcorn poll logo with film-strip, ticket, projector or caption marks.
- **Don't** write "night" or "tonight" for the event.
