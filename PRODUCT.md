# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Stack

TypeScript end to end: Node HTTP server (API + compiler + tool runtime) and a React/Vite client. Discovery and specification synthesis use the Claude API when `ANTHROPIC_API_KEY` is set, with a deterministic offline discoverer as fallback. Generated tools are standalone JavaScript modules with JSON Schema, OpenAPI, tests and a live HTTP endpoint, and export as a self-contained package. Generated tools never require model credentials.

## Users

Founders, independent creators and small marketing teams (1–10 people) who repeatedly ask an AI assistant to do the same mechanical jobs: check a promo or campaign brief against rules, compute marketing metrics (ROAS, CAC, CTR, conversion, LTV:CAC), build UTM tracking links, and similar. They are not programmers. They arrive with months of chat history and a suspicion that they keep paying, waiting and re-checking for answers a calculator could give.

## Product Purpose

Import past AI conversations, discover the tasks the user keeps repeating, judge which are deterministic enough to automate, propose a specification (inputs, outputs, business rules, examples) for the user to approve, then compile it into a working, tested API. The user then runs the tool in the app, calls it over HTTP, or exports it, with no repeated inference. Success: a recurring AI chore becomes an approved tool that gives the same right answer every time, passes tests on inputs it has never seen, and runs with no model.

## Positioning

Adobe GenStudio generates content; BuildShip builds the workflow you explicitly ask for. This product starts from what the user already does: it mines their own AI history for automation opportunities they never named, and shows the evidence (which conversations, how often, what varied) behind every proposal.

## Operating Context

Users bring ChatGPT `conversations.json` exports, Claude.ai `conversations.json` exports, or pasted transcripts. A bundled sample history (labelled synthetic) from a small DTC brand demonstrates the flow. Core demo domains: campaign validation and marketing analytics.

## Capabilities and Constraints

- AI is used only for discovery and spec synthesis; compilation, testing and execution are deterministic.
- Tools are compiled from a library of reusable, typed operations (arithmetic, comparisons, string/date/URL operations, rule checks) into real code, not selected from hardcoded functions.
- Every business rule (thresholds, allowed values, required fields) is shown to the user and requires explicit approval before compilation; the user can edit rules.
- Tests include examples mined from history plus generated unseen inputs (boundaries, invalid types, missing fields); failures are shown, not hidden.
- Errors are meaningful: field-level validation messages, rule violations with reasons, never stack traces.
- Terminology: "history", "recurring task", "opportunity", "spec", "business rule", "tool", "run".

## Evidence on Hand

No real customers, testimonials, usage metrics or benchmarks. The sample history is synthetic and must be labelled as such. Do not invent adoption, savings or performance claims; savings shown in-app are computed from the user's own imported history and labelled as estimates.

## Product Principles

1. Evidence before proposal: every opportunity cites the conversations it came from.
2. The human owns the rules: nothing compiles until the user has read and approved its business rules.
3. Deterministic means provable: a tool is only "ready" when its tests pass, including unseen inputs.
4. No code required, code available: non-programmers run tools by form; programmers get the endpoint, schema and source.
5. Never fake generation: what the app says it built is what runs.

## Accessibility & Inclusion

WCAG 2.2 AA: keyboard-complete flows, visible focus, sufficient contrast, reduced-motion respect.
