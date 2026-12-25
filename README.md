# Rote

**Turn the AI requests you keep repeating into tested APIs that run without AI.**

Founders, creators and small marketing teams ask an assistant the same mechanical questions every week: *check this promo against our rules*, *build the UTM link*, *what's the ROAS and CAC*. Rote reads that history, finds the recurring tasks, proposes a specification with the business rules it heard you state, and after you approve each rule, compiles it into a deterministic, tested, exportable API.

Adobe GenStudio generates content. BuildShip builds the workflow you ask for. Rote starts from what you already do: it **discovers** automation opportunities in your own behaviour, and every proposal cites the chats it came from.

## Run it

```sh
npm install
npm run dev          # API on :8787, app on http://localhost:5173
npm test             # engine + pipeline tests
```

Open the app, choose **Use the sample history** (312 synthetic conversations for “Kettle & Crumb”, a fictional sourdough-kit brand), then:

1. **Opportunities:** 5 automatable tasks, 2 that need judgment (captions, copywriting), each with evidence and an estimated AI-calls-per-month.
2. Open *Check promo copy against campaign rules* → **Draft a spec**. The values (40% cap, 21-day limit, 60/40 character headlines, approved domain) are lifted from your own sentences and quoted.
3. Approve, edit or leave out each rule. Edit a formula and its approval resets; a typo is caught by the type checker before anything compiles.
4. **Approve & compile:** you get real code plus a test report (past answers, boundaries, bad input, 250 never-seen inputs).
5. **Run** it by form, call `POST /t/<slug>` over HTTP, or **Download package**: a zero-dependency `tool.mjs`, `server.mjs`, `node --test` suite, JSON Schemas and OpenAPI 3.1.

Set `ANTHROPIC_API_KEY` to use Claude (`claude-opus-5-5`) for discovery and spec drafting. Without a working key, Rote says so and runs discovery offline. **Generated tools never need a key.**

## How it works

```
history ──parse──▶ conversations ──discover──▶ opportunities (with evidence)
                                          │  Claude, or offline TF-IDF + task vocabulary
                                          ▼
                     spec draft: inputs · params (your numbers) · rules · outputs · past examples
                                          │  formulas type-checked against the op library;
                                          │  Claude gets the checker's errors back to repair
                                          ▼
                          human approval of every business rule
                                          ▼
          compiler ──▶ tool.mjs (only the ops used, validation, rules, outputs; no imports)
                                          ▼
     tests: history · boundary · invalid · 250 seeded unseen inputs (differential vs reference)
                                          ▼
                     run in app · POST /t/<slug> · export zip
```

- **AI only at design time.** Discovery and spec synthesis use the model; compilation, testing and execution are deterministic code (`src/engine`).
- **Real generation, not a menu of hardcoded functions.** Specs are written in a small formula language (`round(revenue / ad_spend, 2)`, `when channel == "email": len(headline) <= email_headline_max`). It is parsed, type-checked and compiled into JavaScript built from 39 reusable operations (`src/engine/ops.ts`). The compiler copies in only the operations a tool uses.
- **Two independent paths.** A reference interpreter evaluates the same spec, and every test (and each of 250 generated inputs) asserts that the compiled code returns exactly what the interpreter returns, twice, without throwing.
- **History as an oracle, not gospel.** Inputs and the assistant's past answers become tests. When the tool disagrees (the sample includes AI arithmetic slips), Rote flags it as *Past AI differs* rather than failing the build or copying the mistake.
- **Meaningful errors.** `VALIDATION_ERROR` with per-field messages, `RULE_VIOLATION` naming the rule, `DIVISION_BY_ZERO` and `INVALID_URL` with where they happened. Never a stack trace.
- **Tools never read the clock.** Dates are inputs, so every run is reproducible.

## Layout

| Path | What |
|---|---|
| `src/engine/` | formula parser, op library, type checker, compiler, interpreter, test generator |
| `src/discovery/` | ChatGPT / Claude / paste parsers, offline discovery + synthesis, Claude discovery + synthesis |
| `src/server/` | HTTP API, job progress, tool runtime, `/t/:slug` endpoints, export |
| `src/web/` | React app (Carbon-form design: see `DESIGN.md`) |
| `data/sample/` | synthetic sample history (`npm run sample` regenerates it) |
| `data/generated/` | compiled tool versions (created at runtime) |

## Honest limits

- Offline discovery recognises five marketing task shapes and clusters other repeats by wording. Judging and specifying anything else needs Claude.
- The sample history is synthetic. No customer data, savings or adoption figures are claimed. “AI calls / month” is computed from the imported history.
