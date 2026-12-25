---
version: 1
slug: "src-web-app-tsx"
primary_target: "src/web/App.tsx"
related_targets: []
---

# Rote app surface

Mode: Operate. Desktop-first web app, responsive to phone (rail becomes a top bar). Used several times a day once tools exist: repeat screens stay instant and quiet; expression peaks at first import, creating a tool and a verdict changing.
Audience/job: founders, creators, small marketing teams turn repeated AI chores into approved, tested tools that need no AI.
Screens: Welcome (first run), Suggestions, Setup (Check the rules → Try it), Your tools (gallery, tool: Use / What it checks / Use it elsewhere / History), Your chats, Activity.
Proof: real parsed chats, real compiled code, real test results; example chats labelled made-up.
Constraints: keep the simplified journeys, functionality and accessibility from Revision 2 (below). Sound is optional, off by default, one toggle. No gradients, rounded cards, decorative icons or gratuitous animation (user brief, 25 Dec 2026).

## Direction contract

THESIS: A tool is a rubber stamp: cut once, it makes the same mark every time. Rote counts how often you repeated a job as stamp impressions, cuts it into a stamp, and presses every answer with its verdict. Refuses the grey SaaS dashboard (white cards, one blue, badges) and the developer console.

OWN-WORLD: Ink-pad violet rail #2C2A4A; desk-blotter ground #ECE6D6; card stock #F7F3EA under forms; white sheet under results; inks: violet #5A46A8 (action, typed values), green #2F7A4B (passed), ochre #A8690F (warning), red #C8372D (problem only); boxwood #D9B36A stamp dies. Anybody (width 50–150) for display and stamp lettering, Public Sans for UI, JetBrains Mono for values. 12×12 pixel pictograms per job, 0/45/90° only (Kare). Hard 1.5px ink rules; 3px radius on controls; dies 6px.

STORY: Bring chats → see each repeated job as a row of impressions, one per time you asked → Turn into a tool → keep or leave out each rule (each decision lands as a small stamp) → try it → Create tool: the new stamp is pressed onto Your tools → use it daily: change values, the verdict re-presses only when it changes.

FIRST VIEWPORT: Violet rail (wordmark, Your tools, Suggestions, Your chats, sound toggle, ink pads). Main, flush-left asymmetric: tool die with pictogram, condensed 48px title, impression count; tabs; form on card stock left (5 cols), result sheet right (7 cols) with the verdict stamp top-right, outputs in large mono, checks, Save to history (violet, pressable).

FORM: Rubber stamps, IMPECCABLE’S PICK (own grounded list position 1; the roll assigned position 7, sewing pattern, which the user did not choose); seed:9d3da665897210cd. Signature move: the verdict press. Raises kept: pictograms on one grid at 0/45/90 (transit), destructive actions isolated by empty space (console), the piece in work lifts while the rest lies flat (streaming wall), repeat counts drawn as exact rows of impressions (Labanotation), one ink per mark with colour reserved for verdicts and action (Ikeda).

FINISH: "unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance"

---

## Revision 2 — 25 Dec 2026: structure (kept)

Conceptual model: "Rote finds the jobs you keep asking AI to do and turns each into a small tool you own." IA: Your tools / Suggestions / Your chats, Activity in the rail footer. Setup is two steps with per-rule Keep / Don't check, no bulk approval; editing a number re-asks the rules that use it. Results are computed live for the inputs on screen and echo them; three verdicts (All clear / OK, with warnings / Problems found); "Changed, not live yet" until Update tool. No serials, codes or engineering words on primary paths; red only for problems.
