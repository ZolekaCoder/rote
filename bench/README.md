# Rote benchmarks

Reproducible measurements of discovery, tool correctness, test strength, latency and AI usage.
Every number on the landing page comes from the files in `results/`.

```sh
npm run bench:corpus                      # regenerate the held-out corpus (seeded, deterministic)
npm run bench                             # offline engine, no AI
npx tsx bench/run.ts --engine claude      # Rote calls Claude itself (needs a working key; costs money)
npx tsx bench/run.ts --engine external --home <ROTE_HOME> --agent "<who>" --agent-tokens <n>
                                          # score a workspace an agent prepared through the skill
npx tsx bench/real.ts <conversations.json> # counts for YOUR export, written to bench/private/ (git-ignored)
```

## The corpus

`corpus.ts` writes 116 conversations, seeded with `20261226`, as both a ChatGPT export and a Claude export. Neither format is used anywhere else in Rote's tests or sample, and none of the task wording overlaps the example workspace.

| Kind | Tasks | Chats |
|---|---|---|
| One right answer | VAT total, courier charge, bill split with tip, invoice due date, password policy, recipe grams to ounces, ROAS (reworded from the sample), newsletter UTM link, late fee, margin after discount | 60 |
| Needs judgement | product copy, customer replies, name ideas, summaries, captions, strategy | 26 |
| One-offs | assorted single questions | 30 |

Each automatable task has 2 or 3 phrasings, sometimes with typos and thousands separators. About 1 in 10 assistant answers is deliberately wrong. Each task has a **reference program**, written independently of Rote's engine, that gives the true answer for any input.

## What is measured

- **Grouping**: pairwise precision, recall and F1 over every pair of chats. A pair is right when both chats are the same task, and Rote put them in the same suggestion.
- **Task found**: a suggestion holds at least 2 of the task's chats, and at least 60% of its chats are that task.
- **Judgement**: whether a found suggestion is correctly marked tool or keep-AI. Suggestions Rote left as "unsure" are counted separately, not as right.
- **Correctness**: the built tool, against the reference program, on the task's past inputs plus 50 fresh random inputs. The tool's field names are lined up with the reference by majority agreement on past chats, never on the fresh inputs.
- **Test strength (mutation score)**: copies of each approved spec with one operator or constant changed (`+`↔`-`, `>=`→`>`, a number to another…). A mutant is "caught" if Rote's tests built from past answers fail on it. Date and URL tools produce no mutants, so they show n/a.
- **Latency**: median and 95th-percentile time for one call of the compiled module, in-process.
- **AI usage**: calls and tokens through Rote's own client (`usageMeter`). An agent's tokens are reported by its host and passed in with `--agent-tokens`.

Rules are **approved automatically** in the benchmark, which no real use does. The results files say so (`rulesApprovedBy`).

## Results (25 December 2026)

| Mode | Jobs found | Grouping F1 | Judged right | Tools built | Correct | Mutation score | AI tokens |
|---|---|---|---|---|---|---|---|
| Offline, no AI | 7 of 16 | 42% (P 100%, R 27%) | 1 of 1 decided, 6 unsure | 0 of 10 | n/a | n/a | 0 |
| Claude Code + skill, run 1 | 15 of 16 | 87% (P 100%, R 76%) | 10 of 10 decided, 5 unsure | 10 of 10 | 100% | 80% | 68,546 |
| Claude Code + skill, run 2 | 15 of 16 | 99% (P 100%, R 99%) | 14 of 14 decided, 1 unsure | 10 of 10 | 100% | 80% | 69,467 |
| Rote calling Claude directly (`claude-opus-5-5`, effort medium) | 16 of 16 | 100% (P 100%, R 100%) | 16 of 16 decided, 0 unsure | 10 of 10 | 100% | 53% (67% on the agent runs' 8 tools) | 71,140 in 11 calls |

The direct Claude run made one discovery call (6,902 input / 2,122 output tokens, 20 s) and one drafting call per tool (48,947 / 13,169 tokens in total, 109 s). That is 55,849 input and 15,291 output tokens, about **$0.53** at list price ($4 / $20 per million tokens). No formula needed a repair round.

Its mutation score is not directly comparable with the agent runs'. Claude's date and link tools (invoice due date, newsletter link) had formulas that could be mutated, and their past-answer tests caught none of those 4 mutants; the agent's versions had no mutants and are left out of their average. On the 8 tools both measured, the score is 67% against 80%. ROAS accounts for most of the gap: 0 of 3 mutants caught, against 4 of 4.

The built tools answer in about 0.1 to 1.4 µs per call (median). The parser reads the ChatGPT and Claude versions of the corpus identically.

The agent runs used a Claude Opus 5.5 subagent that was told to read only the skill, to use only `rote` commands, and not to approve or build anything. Raw results: `results/offline.json`, `results/external-run1.json`, `results/external-run2.json`, `results/claude.json`.

### What the runs found, and what changed because of them

Run 1 hit real problems, and these fixes were made before run 2. None of them is specific to a corpus task:

- `rote group` could not add chats to an existing suggestion, so it made near-duplicates. Groups now take `"extends": "OPP-…"`. That is the main reason recall rose from 76% to 99%.
- The engine had no way to round up, which the late fee ("2% for every 30 days or part of it") needs. The agent wrote a correct but fragile workaround. `round_up` and `round_down` were added. They are not called `ceil`/`floor`, because those would become reserved words and break existing specs with a param named `floor`.
- The spec reference listed a param type that params do not accept. It was corrected.
- `rote draft` said how many values it dropped but not which. It now names each one.
- Formula strings dropped every backslash, so `matches(x, "\d+")` silently meant the letter `d`. Run 2's agent noticed the escaping looked strange and avoided it. Backslashes are now kept, and there is a test.

The harness was also wrong three times, and each time it was fixed in the harness:

- Run 1 first scored the password tool at 80%. In its 3 past cases, two checks happened to agree, so field alignment picked the wrong one. The tool was right. Alignment now uses all of the task's past chats, one-to-one.
- Run 2 first scored ROAS at 0%. The agent read "Paid social: 3840 in, 2830 out" as sales in and spend out; the corpus meant the opposite. The phrase is genuinely ambiguous, and the agent flagged it. One misread past case blocked the all-or-nothing input alignment. Alignment is now by majority. The tool's formula was right, and Rote's build showed that past case as an answer that differs.

- The direct Claude run first scored the password tool at 61%. Across all six labelled chats, "has a symbol" happened to equal the tool's combined "meets policy" answer, and the scorer picked the combined answer. The tool's own symbol check was right on every input. Ties now prefer a single rule check over a computed output, chosen without looking at the fresh inputs, and every tie is listed in the results (`mappingTies`). Rescoring with no model calls changed only this tool. Both agent runs rescore unchanged. The runner also reported only the last call's tokens as the run's total; it now sums every phase, and `claude.json`'s total was recomputed from its own per-phase records.

## How much to trust this

- **The corpus author is Rote's author.** The phrasings, task choice and error rate are mine. They are varied on purpose, but they are not real people's chats. Treat this as a regression benchmark, not evidence of accuracy in the wild.
- **Auto-approval overstates the agent path slightly.** A person would see each rule and could reject a wrong one, which this does not measure.
- **Two runs of one agent and one direct API run.** There is no variance estimate. Run 2 and the API run also benefited from the fixes above.
- **The corpus has been seen in development.** The fixes above were prompted by it, so the 100% grouping of the direct run says Rote handles these phrasings, not that it would on new ones.
- **Mutation score covers 8 of 10 tools,** and only mutants of approved formulas.
- **Your own export:** run `bench/real.ts` on it to check that the parser read everything (counts only, kept local), then judge `rote suggest` by eye. Real ChatGPT and Claude exports were not available while this was written. The parser handles their known quirks (hidden system messages, tool calls, non-text content blocks), but that has only been checked against hand-built fixtures.
