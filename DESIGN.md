---
name: Rote
description: Your repeated AI chores, cut into rubber stamps that make the same right mark every time.
colors:
  blotter: "#ece6d6"
  blotter-2: "#e2dbc8"
  card: "#f7f3ea"
  sheet: "#ffffff"
  line: "#cdc4ab"
  ink: "#232136"
  ink-2: "#4a4660"
  ink-3: "#67627a"
  pad: "#2c2a4a"
  pad-text: "#ece9f7"
  pad-muted: "#b9b3d6"
  violet: "#5a46a8"
  violet-deep: "#3f3082"
  violet-lift: "#6450b6"
  violet-wash: "rgba(90, 70, 168, 0.09)"
  focus-halo: "rgba(90, 70, 168, 0.22)"
  green: "#2f7a4b"
  green-wash: "#e7f1e9"
  ochre: "#94590a"
  ochre-wash: "#f7ecd6"
  red: "#c8372d"
  red-wash: "#faeae6"
  wood: "#d9b36a"
  wood-deep: "#b48a45"
  wood-light: "#e8cd95"
  pad-clear: "#3f9a62"
  pad-warn: "#c98a1f"
  pad-problem: "#d4574c"
  pad-clear-ink: "#9fd7b0"
  pad-warn-ink: "#f0c46c"
  pad-problem-ink: "#f3a39b"
  press-travel: "rgba(35, 33, 54, 0.16)"
  danger-travel: "rgba(200, 55, 45, 0.2)"
  scrim: "rgba(44, 42, 74, 0.35)"
typography:
  hero:
    fontFamily: "Anybody, Public Sans, sans-serif"
    fontSize: "78px"
    fontWeight: 900
    lineHeight: 0.94
    letterSpacing: "-0.015em"
    fontVariation: "'wdth' 60"
  hero-mobile:
    fontFamily: "Anybody, Public Sans, sans-serif"
    fontSize: "48px"
    fontWeight: 900
    lineHeight: 0.94
    fontVariation: "'wdth' 60"
  tool-title:
    fontFamily: "Anybody, Public Sans, sans-serif"
    fontSize: "52px"
    fontWeight: 800
    lineHeight: 1.02
    letterSpacing: "-0.01em"
    fontVariation: "'wdth' 72"
  headline:
    fontFamily: "Anybody, Public Sans, sans-serif"
    fontSize: "44px"
    fontWeight: 800
    lineHeight: 1.02
    letterSpacing: "-0.01em"
    fontVariation: "'wdth' 72"
  headline-mobile:
    fontFamily: "Anybody, Public Sans, sans-serif"
    fontSize: "36px"
    fontWeight: 800
    lineHeight: 1.02
    fontVariation: "'wdth' 72"
  name:
    fontFamily: "Anybody, Public Sans, sans-serif"
    fontSize: "26px"
    fontWeight: 800
    lineHeight: 1.05
    fontVariation: "'wdth' 75"
  section:
    fontFamily: "Anybody, Public Sans, sans-serif"
    fontSize: "23px"
    fontWeight: 750
    lineHeight: 1.15
    letterSpacing: "-0.005em"
    fontVariation: "'wdth' 82"
  stamp:
    fontFamily: "Anybody, Public Sans, sans-serif"
    fontSize: "23px"
    fontWeight: 900
    lineHeight: 1
    letterSpacing: "0.03em"
    fontVariation: "'wdth' 68"
  mark:
    fontFamily: "Anybody, Public Sans, sans-serif"
    fontSize: "14px"
    fontWeight: 850
    lineHeight: 1
    letterSpacing: "0.04em"
    fontVariation: "'wdth' 70"
  lede:
    fontFamily: "Public Sans, ui-sans-serif, system-ui, sans-serif"
    fontSize: "19px"
    fontWeight: 400
    lineHeight: 1.5
  title:
    fontFamily: "Public Sans, ui-sans-serif, system-ui, sans-serif"
    fontSize: "16px"
    fontWeight: 650
    lineHeight: 1.35
  body:
    fontFamily: "Public Sans, ui-sans-serif, system-ui, sans-serif"
    fontSize: "15px"
    fontWeight: 400
    lineHeight: 1.55
    fontFeature: "'tnum'"
  label:
    fontFamily: "Public Sans, ui-sans-serif, system-ui, sans-serif"
    fontSize: "13px"
    fontWeight: 600
    lineHeight: 1.4
  rule-name:
    fontFamily: "Public Sans, ui-sans-serif, system-ui, sans-serif"
    fontSize: "17px"
    fontWeight: 650
    lineHeight: 1.35
  micro:
    fontFamily: "Public Sans, ui-sans-serif, system-ui, sans-serif"
    fontSize: "12px"
    fontWeight: 400
    lineHeight: 1.4
  value:
    fontFamily: "JetBrains Mono, ui-monospace, Menlo, monospace"
    fontSize: "clamp(22px, 2.3vw, 32px)"
    fontWeight: 600
    lineHeight: 1.15
    letterSpacing: "-0.02em"
  mono:
    fontFamily: "JetBrains Mono, ui-monospace, Menlo, monospace"
    fontSize: "13px"
    fontWeight: 500
    lineHeight: 1.55
  stamp-date:
    fontFamily: "JetBrains Mono, ui-monospace, Menlo, monospace"
    fontSize: "10px"
    fontWeight: 700
    lineHeight: 1
    letterSpacing: "0.14em"
rounded:
  swatch: "2px"
  control: "3px"
  sheet: "4px"
  die-large: "6px"
  ring: "12px"
spacing:
  hair: "4px"
  xs: "8px"
  sm: "12px"
  md: "18px"
  sheet: "22px"
  lg: "26px"
  xl: "34px"
  gutter: "56px"
components:
  button:
    backgroundColor: "{colors.sheet}"
    textColor: "{colors.ink}"
    typography: "{typography.label}"
    rounded: "{rounded.control}"
    padding: "0 18px"
    height: "44px"
  button-hover:
    backgroundColor: "{colors.card}"
  button-primary:
    backgroundColor: "{colors.violet}"
    textColor: "{colors.sheet}"
    rounded: "{rounded.control}"
    padding: "0 18px"
    height: "44px"
  button-primary-hover:
    backgroundColor: "{colors.violet-lift}"
  button-quiet:
    backgroundColor: "transparent"
    textColor: "{colors.violet}"
    rounded: "{rounded.control}"
    height: "44px"
  button-danger:
    backgroundColor: "{colors.sheet}"
    textColor: "{colors.red}"
    rounded: "{rounded.control}"
    height: "44px"
  input:
    backgroundColor: "{colors.sheet}"
    textColor: "{colors.violet}"
    typography: "{typography.mono}"
    rounded: "{rounded.control}"
    padding: "9px 12px"
    height: "46px"
  chip:
    backgroundColor: "transparent"
    textColor: "{colors.violet}"
    rounded: "{rounded.control}"
    padding: "5px 11px"
    height: "34px"
  chip-pressed:
    backgroundColor: "{colors.violet}"
    textColor: "{colors.sheet}"
  nav-item:
    backgroundColor: "{colors.pad}"
    textColor: "{colors.pad-text}"
    rounded: "{rounded.control}"
    padding: "9px 12px"
    height: "44px"
  die:
    backgroundColor: "{colors.wood}"
    textColor: "{colors.blotter}"
    rounded: "{rounded.sheet}"
    padding: "6px"
  use-form:
    backgroundColor: "{colors.card}"
    rounded: "{rounded.sheet}"
    padding: "22px"
  result-sheet:
    backgroundColor: "{colors.sheet}"
    textColor: "{colors.ink}"
    rounded: "{rounded.sheet}"
  verdict-stamp:
    textColor: "{colors.green}"
    typography: "{typography.stamp}"
    rounded: "{rounded.die-large}"
    padding: "7px 13px 6px"
  peek:
    backgroundColor: "{colors.pad}"
    textColor: "{colors.pad-text}"
    rounded: "{rounded.sheet}"
    padding: "10px 14px"
    height: "52px"
  toast:
    backgroundColor: "{colors.pad}"
    textColor: "{colors.pad-text}"
    rounded: "{rounded.control}"
    padding: "12px 16px"
---

# Design System: Rote

## Overview

**Creative North Star: "Rubber Stamps"**

A tool in Rote is a rubber stamp cut from the user's own repeated asks: cut once, it makes the same right mark every time. The interface is a desk. The rail is the ink pad (deep violet), the ground is a desk blotter, forms sit on card stock, and every answer comes back on a white sheet with its verdict pressed into the corner. Each repeated job is shown as a row of impressions, one per real time it was asked, so thirty-one asks is visibly longer than seven. Each tool carries a boxwood die with a 12×12 pixel pictogram cut into its face.

This is an Operate surface. The world lends type, palette, density and exactly one signature motion (the verdict press); buttons, fields, tabs and lists stay standard and predictable because the app is used several times a day. Lineage worth naming: Susan Kare's pixel signs (drawn on one grid, at 0, 45 and 90 degrees only, a sign you are told once and remember); FiftyThree (tools are objects, chrome recedes); Not Boring (repeated feedback varies slightly each time, and sound is the user's to switch on); Swiss typography (flush-left, asymmetric, hierarchy by size and weight, not by colour or boxes). It refuses the grey SaaS dashboard (white cards, one blue, badges) and the developer console.

**Key Characteristics:**
- Ink-pad violet rail, blotter ground, card stock under input, white sheet under results.
- Condensed variable display (Anybody, width 60 to 82%) for titles and stamp lettering; Public Sans for everything you read; JetBrains Mono for every typed or returned value.
- Hard 1.5px ink rules and nearly square corners (3px controls, 4px sheets).
- Pixel marks only: 12×12 pictograms on dies, 8×8 bitmap state icons, both crisp at whole-pixel multiples.
- One signature motion: the verdict stamp presses when, and only when, the verdict changes.
- Colour means something: violet is action and typed values, green passed, ochre warning, red problems only.

## Colors

A warm paper desk under a violet ink pad, with four inks that each carry exactly one meaning.

### Primary
- **Ink-pad Violet** (#2c2a4a): the rail, the die face, toasts, the mobile verdict strip, the browser theme colour. The shell is the ink pad.
- **Action Violet** (#5a46a8): the primary button, links, focus rings, caret, typed values in fields, kept-rule marks, impressions, the active tab underline. 7.3:1 on white.
- **Violet Deep** (#3f3082) and **Violet Lift** (#6450b6): the primary button's pressed edge and its hover fill.

### Verdict inks
- **Passed Green** (#2f7a4b): All clear, passed checks, completed steps, privacy reassurance. 5.24:1 on white.
- **Warning Ochre** (#94590a): OK with warnings, "Changed, not live yet", checks that disagree. Darkened from the contract's #A8690F so it reads at 5.69:1 on white and 4.56:1 on the blotter.
- **Problem Red** (#c8372d): problems, invalid values, failed checks, destructive buttons. 5.2:1 on white.
- Each has a wash (#e7f1e9, #f7ecd6, #faeae6) used only as the fill of a notice, an invalid field or a flagged table row of the same verdict.
- **On the ink pad** the inks change: legend swatches #3f9a62 / #c98a1f / #d4574c, and verdict text in the mobile strip #9fd7b0 / #f0c46c / #f3a39b (all at least 6.8:1 on the pad).

### Neutral
- **Desk Blotter** (#ece6d6): the page ground and sticky action bar; **Blotter 2** (#e2dbc8) for skeletons, disabled controls and the pressed "Leave out" state.
- **Card Stock** (#f7f3ea): under forms and rules awaiting a decision; hover fill for plain buttons.
- **White Sheet** (#ffffff): results, lifted rows, inputs, decided rules.
- **Ink** (#232136), **Ink 2** (#4a4660), **Ink 3** (#67627a): text, secondary text, muted labels (Ink 3 is 4.68:1 on the blotter).
- **Rule Line** (#cdc4ab): hairline dividers between rows.
- **Boxwood** (#d9b36a, deep #b48a45, light #e8cd95): stamp dies, the wordmark's full stop, the favicon, text selection, the sound switch when on.

### Named Rules
**The Red Means Problem Rule.** Red marks problems, invalid values and destructive actions, nothing else. The wordmark's dot is boxwood, never red.

**The One Ink Per Mark Rule.** Colour is reserved for verdicts and action. A surface that is not stating a verdict or inviting a press stays in ink on paper.

**The Pad Legend Rule.** The three verdict inks are shown as swatches on the ink pad, labelled All clear / Warning / Problem, so the colour code is learnt once and never decoded.

## Typography

**Display Font:** Anybody (variable, width 50 to 150, self-hosted, preloaded), fallback Public Sans. Always set condensed (60 to 82% width) at 750 to 900 weight: it is the lettering cut into stamps.
**Body Font:** Public Sans (self-hosted, preloaded), fallback ui-sans-serif, system-ui. Tabular figures throughout.
**Mono Font:** JetBrains Mono, fallback ui-monospace, Menlo. For values a person types or a tool returns, dates in lists and code.

### Hierarchy
- **Hero** (900, 78px, 0.94, 60% width; 48px under 860px): the Welcome headline only.
- **Tool title** (800, 52px, 72% width): a tool's page, beside its large die.
- **Headline** (800, 44px, 1.02, 72% width; 36px under 860px): page h1.
- **Name** (800, 26px, 1.05, 75% width): tool names in the list, suggestion names, the result title.
- **Section** (750, 23px, 1.15, 82% width): h2.
- **Stamp** (900, 23px, 68% width, uppercase, 0.03em; 26px on the result sheet) and **Mark** (850, 14px, 70% width, uppercase): verdict stamps and Kept / Left out marks.
- **Lede** (400, 19px, 1.5, 58ch): Welcome introduction only.
- **Title** (650, 16px, 1.35): h3. **Rule name** (650, 17px): the rule being decided in Setup.
- **Body** (400, 15px, 1.55, measure 62 to 64ch on page intros).
- **Label** (600 to 650, 13 to 14px): field labels, meta, counts. Sentence case.
- **Micro** (12px): the ink-pad legend and the "+N" overflow on impressions; nothing smaller except the stamp's date line.
- **Value** (JetBrains Mono 600, clamp 22 to 32px, -0.02em): returned outputs on the result sheet. Long text outputs drop to 14px violet.

### Named Rules
**The Stamp Lettering Rule.** Uppercase and letter-spacing belong only to ink pressed by a stamp (verdict stamps, decision marks, the stamp's date line). Every UI label, heading and button stays in sentence case.

**The Typed Value Rule.** Anything the person typed or the tool computed is mono; anything Rote says is Public Sans.

## Layout

Flush-left and asymmetric. The shell is a 232px ink-pad rail and a main column (34px top, 56px sides) with pages capped at 1180px and intros at 820px (text at 64ch). The use screen is a 5fr / 7fr grid with a 40px gap: the form on card stock left, the result sheet right and sticky 24px from the top. Welcome uses 7fr / 4fr for its two choices and the specimen. Lists are ledgers: a 1.5px ink rule on top, 1px line rules between rows, no boxes.

Spacing rhythm: 4, 8, 12, 18, 22 (sheet padding), 26 (page section gap), 34, 56 (gutter). Hit targets are at least 44px for buttons and nav (36px for small buttons, 34px chips).

Breakpoints: at 1100px the use grid and Welcome collapse to one column and the result announces itself through the fixed `.peek` verdict strip at the bottom of the screen; at 860px the rail becomes a sticky top bar (rail foot hidden), headlines shrink, rows restack; at 420px nav counts hide.

**The Danger Distance Rule.** Destructive actions are isolated by empty space, never placed beside the next step (the action bar keeps 40px between "start over" and continue; the chats delete lives in a dashed-ruled danger zone).

## Elevation & Depth

Flat paper, with one lift. Everything lies on the desk except the piece in work: the result sheet, the Welcome choice, a just-created suggestion row, a hovered tool row, toasts and the mobile verdict strip. Pressable controls have travel (an inset bottom edge that collapses on press).

**Shadow Vocabulary:**
- **Lift** (`0 1px 0 rgba(35,33,54,0.06), 0 18px 30px -20px rgba(44,42,74,0.5)`): the sheet in work, lifted rows, toasts, peek.
- **Travel** (`inset 0 -2.5px 0 rgba(35,33,54,0.16)`; primary `inset 0 -3.5px 0 #3f3082`; collapsing to -1px with a 1.5px drop on `:active`): buttons only.
- **Focus halo** (`0 0 0 3px rgba(90,70,168,0.22)` with a violet border): fields on focus. Everything else gets a 2.5px violet outline offset 2px.

**The Piece In Work Lifts Rule.** Only the sheet that holds the current answer, or the thing just made, gets the lift. Forms sit flat on card stock.

## Shapes

Nearly square. Controls, notices, chips, steps, code blocks and messages: 3px. Sheets, cards, dies (small and medium), the peek strip and decision marks: 4px. Large dies and verdict stamps: 6px. The fresh-die ring: 12px. Legend swatches: 2px.

Borders are ink, not grey: 1.5px solid ink on controls, sheets and section tops; 1px Rule Line between rows; dashed 1.5px for things not yet real (blank dies, the drop zone, the quieter Welcome choice, example-case chips).

**The Dies Are Flat Rule.** A die is a flat boxwood tile with a 1.5px ink rule (2px on the large die) and a violet face; no bevels, gradients or highlights. Fake physicality was removed; the object reads by shape and pictogram alone.

## Components

**The Die (signature).** A stamp seen from above: boxwood tile, ink rule, ink-pad face with a 12×12 pictogram in blotter colour. Sizes s / m / l at 2, 3 and 6px per cell. A suggestion not yet made into a tool shows a blank die (dashed outline, faded pictogram). Pictograms (bars, tag, link, ticket, split, stamp) are chosen from the job's name and drawn cell by cell with `crispEdges`.

**Impressions.** One 12px pictogram impression per real ask, oldest left, newest right, in violet with a noise mask so each reads as uneven ink, tilted deterministically (up to ±4.5°) so the same row looks the same on every visit. Capped at 48 with a "+N" count; the whole row has an accessible label ("Asked 31 times, from March to October 2026").

**Verdict Stamp (signature move).** Uppercase condensed lettering inside a 3px rounded border, rotated -4° to -7°, masked with ink noise, dated underneath in mono. Words: All clear / OK · N warnings / Problem or N problems / Check values / Error. It presses (380ms: drops in from 1.55× scale, overshoots to 0.93, settles) only when the verdict changes, never per keystroke, and is hidden while inputs are incomplete. The visible stamp is aria-hidden; the result heading carries the same verdict in words ("All clear", "OK, with N warnings", "N problems found", "Some values need fixing") for screen readers inside a polite live region.

**Decision Mark.** A small pressed mark on a rule once decided: Kept in violet, Left out in Ink 3 (with the rule name struck through). Presses once in 300ms.

**Buttons.** 44px, 3px corners, 1.5px ink border, white with travel. Primary is filled violet (one per work area); quiet is violet text on transparent; danger is red text and border; disabled drops to Blotter 2 with no travel.

**Inputs.** 46px, white, 1.5px ink border, values in violet mono. Focus swaps the border to violet with a 3px halo. Invalid fields go red border on red wash with a 13px bold red message.

**Chips (example cases).** Dashed violet border, violet text; pressed becomes solid violet fill with white text.

**Keep / Leave out toggle.** A two-segment control with a shared ink border; Keep pressed is violet, Leave out pressed is Blotter 2. State icons sit at 35% until pressed.

**Result Sheet.** White, ink-ruled, lifted; verdict stamp top-right; outputs in a two-column grid of large mono values; checks listed with 8×8 state icons (check, alert, x) and screen-reader prefixes ("Passed:", "Warning:", "Problem:"). Dims to 45% while updating.

**Navigation rail.** Ink-pad violet; wordmark "Rote." in condensed 900 with a boxwood dot; items 44px with a 1.5px pad-text border on the current page; counts in mono; foot holds Activity, the stamp sound switch and the three-swatch ink-pad legend.

**Peek (mobile).** Under 1100px a fixed ink-pad strip at the bottom shows the current verdict in its on-pad ink, the first output in mono and "See result".

**Icons.** 8×8 bitmaps on the same pixel grid and 0/45/90° rule as the pictograms. Used for state (check, alert, x), direction (back, arrow, chev), and controls without text (close, sound). No decorative icons beside labels.

**Sound.** Optional and off by default, one switch in the rail ("Stamp sounds on/off", stored locally). Synthesised WebAudio thuds (no audio files): a tap for decisions, a press for a clear verdict, a lower press for others, one big thud when a tool is created. Every press varies ±12% in pitch so repetition never sounds like a recording; a 4 to 12ms vibration accompanies it where supported.

## Do's and Don'ts

### Do:
- **Do** keep the rail Ink-pad Violet (#2c2a4a) and the ground Desk Blotter (#ece6d6); forms on Card Stock (#f7f3ea), results on the White Sheet (#ffffff) with the lift.
- **Do** use Warning Ochre at #94590a, never lighter, so warnings stay at 4.5:1 or better on every paper.
- **Do** state every result as a verdict in words: All clear, OK with N warnings, N problems found, Check values; and show "Changed, not live yet" until a tool is updated.
- **Do** draw every mark on a pixel grid at 0, 45 or 90 degrees: 12×12 pictograms for tools, 8×8 bitmaps for UI, rendered at whole-pixel multiples.
- **Do** show repeat counts as exact rows of impressions, one per real ask.
- **Do** press the verdict stamp only when the verdict changes, and vary any repeated feedback slightly.
- **Do** keep sound off until the person turns it on, and keep the visual press carrying the moment without it.
- **Do** collapse all animation and transition to 1ms under prefers-reduced-motion.
- **Do** keep controls standard: 44px targets, visible 2.5px violet focus outlines, a skip link, labelled live regions for results, progress and copy feedback.
- **Do** isolate destructive actions with space and red only.

### Don't:
- **Don't** use red for anything that is not a problem, invalid value or destructive action, including the wordmark.
- **Don't** animate the stamp, impressions or values on every keystroke; the press is the one signature motion.
- **Don't** add bevels, gradients, highlights or drop shadows to dies or controls; physicality comes from shape, ink rules and travel.
- **Don't** set UI labels, headings or buttons uppercase or letter-spaced; that lettering belongs to stamps.
- **Don't** place icons beside labels for decoration; icons carry state or stand in for missing text.
- **Don't** use gradients, rounded cards (beyond 4px), sparkle icons, badges or floating stat tiles.
- **Don't** introduce a fourth typeface; Anybody, Public Sans and JetBrains Mono carry everything.
