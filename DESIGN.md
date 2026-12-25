---
name: Rote
description: Your AI chat habit, filed as a numbered carbon form that always produces the same copy.
colors:
  stock: "#fbfaf5"
  stock-rail: "#efede4"
  stock-edge: "#e6e3d6"
  sheet-white: "#ffffff"
  form-rule: "#b8352b"
  form-rule-hair: "rgba(184, 53, 43, 0.38)"
  form-rule-faint: "rgba(184, 53, 43, 0.16)"
  error-tint: "#fff7f6"
  carbon: "#2e3a8c"
  carbon-deep: "#232d73"
  carbon-wash: "rgba(46, 58, 140, 0.07)"
  canary: "#f3dd6a"
  canary-soft: "#faefb6"
  pink: "#f2b9c4"
  pink-soft: "#fbe4e9"
  ink: "#1e1f24"
  ink-2: "#4f5058"
  ink-3: "#66676e"
typography:
  wordmark:
    fontFamily: "Archivo, ui-sans-serif, system-ui, sans-serif"
    fontSize: "20px"
    fontWeight: 700
    letterSpacing: "-0.02em"
  headline:
    fontFamily: "Archivo, ui-sans-serif, system-ui, sans-serif"
    fontSize: "24px"
    fontWeight: 600
    lineHeight: 1.2
    letterSpacing: "-0.01em"
  title:
    fontFamily: "Archivo, ui-sans-serif, system-ui, sans-serif"
    fontSize: "18px"
    fontWeight: 600
    lineHeight: 1.25
    letterSpacing: "-0.01em"
  body:
    fontFamily: "Archivo, ui-sans-serif, system-ui, sans-serif"
    fontSize: "14px"
    fontWeight: 400
    lineHeight: 1.45
    fontFeature: "tnum"
  box-label:
    fontFamily: "Archivo, ui-sans-serif, system-ui, sans-serif"
    fontSize: "10.5px"
    fontWeight: 600
    letterSpacing: "0.06em"
  field-label:
    fontFamily: "Archivo, ui-sans-serif, system-ui, sans-serif"
    fontSize: "11px"
    fontWeight: 500
    letterSpacing: "0.01em"
  value:
    fontFamily: "JetBrains Mono, ui-monospace, SFMono-Regular, Menlo, monospace"
    fontSize: "13.5px"
    fontWeight: 400
  serial:
    fontFamily: "JetBrains Mono, ui-monospace, SFMono-Regular, Menlo, monospace"
    fontSize: "12px"
    fontWeight: 400
    letterSpacing: "0.02em"
  readout:
    fontFamily: "JetBrains Mono, ui-monospace, SFMono-Regular, Menlo, monospace"
    fontSize: "18px"
    fontWeight: 400
rounded:
  none: "0px"
spacing:
  hair: "4px"
  cell: "12px"
  block: "22px"
  gutter: "32px"
components:
  button:
    backgroundColor: "{colors.stock}"
    textColor: "{colors.ink}"
    rounded: "{rounded.none}"
    padding: "0 16px"
    height: "40px"
  button-hover:
    backgroundColor: "{colors.stock-rail}"
  button-primary:
    backgroundColor: "{colors.carbon}"
    textColor: "{colors.sheet-white}"
    rounded: "{rounded.none}"
    padding: "0 16px"
    height: "40px"
  button-primary-hover:
    backgroundColor: "{colors.carbon-deep}"
  button-quiet:
    backgroundColor: "transparent"
    textColor: "{colors.carbon}"
  button-small:
    padding: "0 10px"
    height: "32px"
  field:
    backgroundColor: "{colors.sheet-white}"
    textColor: "{colors.carbon}"
    typography: "{typography.value}"
    rounded: "{rounded.none}"
    padding: "6px 8px 8px"
  field-invalid:
    backgroundColor: "{colors.error-tint}"
  tag-awaiting:
    backgroundColor: "{colors.canary}"
    textColor: "{colors.ink}"
    height: "20px"
    padding: "0 6px"
  tag-compiled:
    backgroundColor: "{colors.pink}"
    textColor: "{colors.ink}"
    height: "20px"
    padding: "0 6px"
  nav-item:
    textColor: "{colors.ink}"
    padding: "8px"
    height: "40px"
  nav-item-current:
    backgroundColor: "{colors.stock}"
  ledger-row:
    padding: "12px"
  ledger-row-current:
    backgroundColor: "{colors.sheet-white}"
---

# Design System: Rote

## Overview

**Creative North Star: "The Carbon Order Book"**

Rote is an NCR triplicate order book. The page is copy stock; carmine form-rule ink prints the labels, hairlines and serial numbers that never change; carbon blue is what the user (or the compiler) fills in. Every repeated AI chore becomes a numbered form, and every lifecycle step is a coloured copy pressed behind the white top sheet: canary while it awaits a human, pink once it has been compiled and run.

The interface is ruled, not carded. Information sits in 1px boxes with labels top-left, rows update in place in fixed columns, and one work area dominates each screen. It refuses the grey AI dashboard: no sparkle-and-gradient chrome, no chat bubbles as the main idiom, no stat tiles floating on shadows.

**Key Characteristics:**
- Copy stock ground (#fbfaf5), white sheets for anything the user reads or fills.
- Two inks with fixed jobs: carmine prints the form, carbon blue is the filled value and the only action fill.
- Canary and pink are lifecycle copies, never decoration.
- Square corners and 1px rules everywhere; depth only from the offset copy layer.
- JetBrains Mono for serials, formulas, values and code; Archivo for everything spoken.

## Colors

A printed business form: off-white stock, red ruling, blue carbon, and two coloured copies that mean a state.

### Primary
- **Carbon Blue** (#2e3a8c): filled values in fields, mono readouts, counts, links, focus rings, checked boxes, and the fill of the single primary action. Hover deepens to Carbon Deep (#232d73); quiet hovers wash with Carbon Wash (7% carbon).

### Secondary
- **Form-Rule Carmine** (#b8352b): field labels, box labels, column heads, serial numbers, the page-head rule, current-row and sheet borders, and error text. Hairlines use Rule Hair (38% alpha); the scrollbar and faint dividers use Rule Faint (16%).

### Tertiary (lifecycle copies)
- **Canary Copy** (#f3dd6a / soft #faefb6): awaiting human approval. The copy layer behind a pending spec, the current lifecycle cell, warnings, active progress step, text selection.
- **Pink Copy** (#f2b9c4 / soft #fbe4e9): compiled or run. The receipt's copy layer, the current cell once compiled, the arrival flash on new rows.

### Neutral
- **Copy Stock** (#fbfaf5): page and drawer ground.
- **Rail Stock** (#efede4): side rail, hover fill, disabled fill. **Stock Edge** (#e6e3d6) is the disabled border and skeleton highlight.
- **Sheet White** (#ffffff): fields, rule sheets, evidence, receipts, tables of record.
- **Ink** (#1e1f24), **Ink 2** (#4f5058) secondary text, **Ink 3** (#66676e) muted and pending text.
- **Error Tint** (#fff7f6): failed field, failed check, failed test row.

### Named Rules
**The Two Inks Rule.** Carmine prints what the form asks; carbon blue is what was answered. A label is never blue and a filled value is never red, except an error message.

**The Copies Mean State Rule.** Canary and pink appear only to mark lifecycle state (awaiting approval, compiled/run). If removing the colour loses no state information, it was decoration and does not belong.

**The One Fill Rule.** Carbon blue is the only filled action colour; secondary buttons are ink-outlined on stock.

## Typography

**UI Font:** Archivo (self-hosted variable, 100 to 900), fallback ui-sans-serif, system-ui. Plain, slightly condensed grotesque that reads like form printing.
**Mono Font:** JetBrains Mono (self-hosted, 100 to 800), fallback ui-monospace, Menlo. The carbon impression: serials, formulas, entered values, outputs, code.

Body numerals are tabular everywhere (`font-variant-numeric: tabular-nums`) so columns and counts stay fixed as rows update.

### Hierarchy
- **Wordmark** (700, 20px, -0.02em): "Rote" in the rail, with the carmine accent letter.
- **Headline** (600, 24px, 1.2, -0.01em): page head, one per screen.
- **Title** (600, 18px, 1.25): sheet and drawer heads. H3 is 600 at 15px.
- **Body** (400, 14px, 1.45): running text; meta lines drop to 12.5px in Ink 2.
- **Box Label** (600, 10.5px, 0.06em, uppercase, carmine): the printed caption on a box, column head or section of the form.
- **Field Label** (500, 11px, 0.01em, sentence case, carmine): label top-left inside a field box.
- **Value** (mono 13.5px, carbon): what is typed into a field. Code and formulas run at 12 to 12.5px.
- **Serial** (mono 12px, 0.02em, carmine): "No. 0042" style identifiers, never wrapped.
- **Readout** (mono 18px, carbon; 20px in tallies): computed outputs on receipts and test tallies.

## Layout

App shell: fixed 208px rail plus fluid main (padding 28px 32px 48px). The opportunity workspace splits ledger and sheet at minmax(380px, 0.9fr) / minmax(0, 1.25fr) with a 32px gutter; Import splits 1.15fr / 1fr at 28px. Field grids are auto-fill minmax(190px, 1fr) with zero gap and -1px overlapping borders so boxes share rules, like a printed form.

Spacing rhythm is small and ruled: 4px inside label/value pairs, 10 to 12px cell padding, 14 to 22px between sections, 32px between work areas. Controls are at least 40px tall (32px small, 36px mobile nav).

Breakpoints: at 1180px the two-column workspaces stack; at 860px the rail becomes a sticky top bar (icons, sub-lines and rail foot hidden), main padding drops to 20px 16px, tallies go 2-up, and the lifecycle strip scrolls horizontally at 72px minimum cells.

The lifecycle strip is one fixed five-cell scale used everywhere; the current cell fills with its copy colour.

## Elevation & Depth

Flat. Hierarchy comes from stock versus white sheet and from rules, not shadows. The one depth device is the **copy layer**: a solid canary or pink sheet offset 6px down-right behind the white top sheet (or a 4px solid offset on the current ledger row), standing in for the coloured carbonless copy beneath the original.

**Shadow Vocabulary:**
- `4px 4px 0 var(--canary)` / `4px 4px 0 var(--pink)`: current ledger row, by lifecycle state.
- `::before` translate(6px, 6px) solid canary or pink: rule sheet and receipt copy layer.
- `0 0 0 1px var(--carbon)`: focused field, doubling its border.
- `0 -10px 18px -12px rgba(30, 31, 36, 0.18)`: sticky action dock only, to separate it from scrolled content.

**The Copy Layer Rule.** An offset is always a coloured copy carrying lifecycle state, never a grey or ink drop shadow, and never on a surface with no state.

## Shapes

Square corners, no exceptions (0px radius). Boxes are 1px: Rule Hair for ordinary containment, full carmine for the sheet of record, current row and page-head rule, ink for buttons and segmented controls. Dashed carmine marks a drop target or empty slot. Icons are 1.7px stroked line icons with square caps and mitred joins, 16px default. Status dots are square (7px).

## Components

**Buttons.** Printed and plain. Ink-outlined on stock, 600 weight, 40px tall, 16px side padding; hover to Rail Stock; press nudges down 1px. **Primary** fills carbon blue with white text, hover Carbon Deep. **Quiet** is borderless carbon text with a Carbon Wash hover. **Danger** is carmine text and border. **Small** is 32px tall at 13px. Disabled is Rail Stock with Stock Edge border and Ink 3 text. Transitions 150ms on the house ease.

**Segmented control.** Joined ink-outlined buttons, 34px tall; pressed fills ink with stock text.

**Fields.** A white box with a Rule Hair border, carmine label top-left, carbon mono value beneath, borderless input. Focus turns the border carbon and doubles it with a 1px ring. Invalid turns the border carmine on Error Tint with a 12px carmine message. Help text 11.5px Ink 3.

**Tags.** 20px, uppercase 10.5px 600, 1px currentColor border. Canary and pink variants fill solid with ink text for lifecycle; carbon, carmine and plain variants are outline only.

**Navigation rail.** Rail Stock column, carmine hairline right edge. Items are 40px rows of icon, label and mono carbon count; current item gets a carmine 1px border on stock.

**Ledger.** The opportunity list as a ruled register: 82px serial column, flexible task column, 72px right-aligned mono figure column. Rows are separated by Rule Hair; hover fills Rail Stock; the current row becomes a white sheet with carmine border and its copy-colour offset.

**Rule sheet (signature).** The spec's business rules on a white sheet with carmine border over a canary copy layer (pink once compiled, cleared when decided). Each row: checkbox, serial, description with carbon mono formula, evidence line, actions. Rejected rules strike through in Ink 3. Checkbox is a 20px square with 1.5px carbon border, filled carbon when checked.

**Lifecycle strip.** Five equal cells in a Rule Hair box; carmine 11px key over a 13px 600 value; the current cell fills canary or pink; future cells drop to Ink 3.

**Receipt.** White sheet, carmine border, pink copy layer. Outputs in an auto-fill 150px grid of ruled cells, each with an 18px carbon mono readout; checks listed beneath with fail and warn tints.

**Progress.** Named stages in a ruled list; active stage on Canary Soft at weight 500, a pulsing 8px square carbon dot; pending stages Ink 3.

**Notices and toast.** Notice is a ruled white box with an 18px icon column; warn uses Canary Soft with canary border, error uses a carmine border. Toast is an ink slab with stock text, bottom right.

**Drawer.** Right-hand dialog, max 560px, on stock with a carmine left rule; slides in 24px over 220ms. Messages are ruled white boxes; the user's turns are set in carbon.

## Do's and Don'ts

### Do:
- **Do** put every label in carmine top-left inside its box, and every entered or computed value in carbon blue mono.
- **Do** use canary (#f3dd6a) only for awaiting-approval state and pink (#f2b9c4) only for compiled or run state.
- **Do** keep corners square and borders 1px; share borders between adjacent fields with -1px margins.
- **Do** number things with mono serials (12px carmine) and keep figures tabular.
- **Do** keep carbon blue as the only filled button colour; one primary action per work area.
- **Do** run motion on cubic-bezier(0.16, 1, 0.3, 1) at 150 to 250ms and honour reduced motion.

### Don't:
- **Don't** round a corner or add a grey, blurred or ink drop shadow to a card; depth is the coloured copy layer only.
- **Don't** use canary or pink as accent, highlight or brand decoration where no lifecycle state is being shown.
- **Don't** use sparkle icons, gradients, chat-bubble layouts or floating stat tiles to signal AI.
- **Don't** set labels in carbon blue or values in carmine; error messages are the only carmine content text.
- **Don't** introduce a third ink or a display face; Archivo and JetBrains Mono carry everything.
