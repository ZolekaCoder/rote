# Rote

**Turn the AI requests you keep repeating into tested programs that run without AI.**

Founders, creators and small marketing teams ask an assistant the same mechanical questions every week: *check this promo against our rules*, *build the UTM link*, *what's the ROAS and CAC*. Rote reads that history and finds the recurring tasks. It proposes a specification using the business rules it heard you state, and quotes the chats it came from. After a person approves each rule, it compiles the spec into a deterministic, tested, exportable tool.

There are three ways in, all sharing one core (`src/core`) and one data folder:

- **The app**, for people: `rote serve`.
- **The command line**, for scripts: `rote …`.
- **A Claude Code skill**, so Claude Code can do the grouping and drafting itself, with no API key.

And one way out. Tools you add to your **library** are served by a single personal **MCP connector**, so Claude and other AI apps can call them. Connect once, and new tools appear as you add them.

## Install

Rote is not published to npm yet. You need Node 20 or later.

```sh
git clone https://github.com/ZolekaCoder/rote.git rote && cd rote
npm install
npm run build
npm link                 # puts `rote` on your PATH
rote skill install       # optional: copies the skill to ~/.claude/skills/rote (--project for ./.claude/skills)
rote serve               # the app, on http://127.0.0.1:8787
```

`npm pack` makes a tarball that installs the same way (`npm install -g rote-0.1.0.tgz`).

Data lives in `~/.rote` (set `ROTE_HOME` to move it). It holds two workspaces: **mine**, for your chats, and **example**, which holds 312 made-up chats from "Kettle & Crumb", a fictional sourdough-kit shop. The example never mixes with your data. Switch between them in the app's sidebar, or with `rote workspace use <name>`.

## Use it

```sh
rote import ~/Downloads/conversations.json   # ChatGPT or Claude export, or pasted chats
rote suggest                                 # repeated jobs, most frequent first
rote draft OPP-0043                          # propose a spec (Claude, offline template, or --spec file)
rote rules OPP-0043                          # each rule, its formula and the quote it came from
rote approve OPP-0043 R1 R2 R4               # a person's decision (rote reject works the same)
rote build OPP-0043                          # compile and test
rote run ad-performance '{"ad_spend":913,"revenue":3878,"new_customers":34,"gross_margin_percent":64}'
rote export ad-performance ./ad-performance  # tool.mjs, tests, server, OpenAPI, README, provenance
```

Add `--json` for machine-readable output, or `-w example` to use the example workspace. `rote run` exits with 2 on invalid input and 3 when a check fails.

## Use your tools in Claude and other AI apps

Add a built tool to your library, in the app (open the tool, then **Use it elsewhere** → **Add to my library**) or from the terminal:

```sh
rote library add ad-performance     # --as <name> to call it something else; -w example for the example workspace
rote library                         # what's in it
rote mcp config                      # your connector address, token and the setup below, filled in
```

`rote serve` serves the app, the REST API and the connector on one port. The connector is built with [FastMCP](https://github.com/punkpeye/fastmcp).

| Client | How to connect |
|---|---|
| Claude Code | `claude mcp add --transport http rote http://localhost:8787/mcp --header "Authorization: Bearer <token>"` |
| Claude Desktop | in `claude_desktop_config.json`: `{"mcpServers": {"rote": {"command": "rote", "args": ["mcp"]}}}`. Desktop starts Rote over stdio, so no server or token is needed. |
| Any MCP client | Streamable HTTP at `http://localhost:8787/mcp`, header `Authorization: Bearer <token>` |
| claude.ai (web) | needs a public HTTPS address, because it connects from Anthropic's servers. Put Rote behind a tunnel you trust, set `ROTE_PUBLIC_URL`, and add it as a custom connector. Not tested. |
| No MCP | `GET /v1/tools` lists your library with input schemas; `POST /v1/tools/<name>` runs one. Same token. |

- **No model in the loop.** Each MCP tool is the compiled `tool.mjs`, so a call takes well under a millisecond. Every call returns the full result (`structuredContent`: values plus each rule check) and a short text summary. Invalid input comes back as `isError` with field-level messages. Tools are marked read-only and idempotent.
- **One connector, a growing library.** Adding, removing or rebuilding a tool sends `notifications/tools/list_changed` to connected sessions, including changes made by the CLI in another process. Some clients only reread their tool list in a new chat. A built-in `rote_library` tool lists what is there, so an AI can tell when a tool is missing.
- **Always the newest tested version.** A rebuild replaces the tool for connected clients. The library stores names, not code.
- **Authentication.** `rote mcp token` shows your token and `--rotate` replaces it. It is 192 random bits, stored in `~/.rote/secret.json` (mode 600), and compared in constant time. It covers `/mcp` and `/v1`. The `/t/<slug>` addresses stay token-free for local programs unless `ROTE_TOKEN` is set. The connector still answers only on localhost and refuses other Hosts and web origins.
- **Tested with a real client.** `tests/mcp.test.ts` drives the server with the official MCP SDK client. It covers auth, listing, change notices, calls, errors, rebuilds, REST and token rotation. Claude Code (`claude -p --mcp-config`) has also called a library tool through the connector and reported its exact numbers.

**Who does the thinking.** Discovery and drafting are the only steps that need a model:

| | Grouping chats | Drafting specs |
|---|---|---|
| Offline (default) | finds repeats worded alike (TF-IDF), plus 5 known marketing jobs | only those 5 jobs |
| `ANTHROPIC_API_KEY` set | Claude (`claude-opus-5-5`) groups everything | Claude drafts any job, repairing formula errors |
| Claude Code + the skill | `rote digest` → the agent groups → `rote group` | `rote brief` → the agent writes the spec → `rote draft --spec` |

Whichever path drafts the spec, Rote checks it the same way. A quote, past input or past answer that does not appear word for word in the cited chat is dropped, and Rote tells you which. Formulas are type-checked, and nothing is built until every rule has a person's decision. **Built tools never need a key or a network.**

## How it works

Source diagram: [`docs/architecture.drawio`](docs/architecture.drawio) (open in draw.io / diagrams.net).

```
export ──parse──▶ conversations ──discover──▶ suggestions (with quotes)
                                          │  offline, Claude, or an agent via the skill
                                          ▼
                     spec draft: inputs · params (your numbers) · rules · outputs · past cases
                                          │  grounding: quotes and cases must appear in the chats
                                          │  formulas type-checked against 41 operations
                                          ▼
                          a person keeps or rejects every rule
                                          ▼
          compiler ──▶ tool.mjs (only the ops used, validation, rules, outputs; no imports)
                                          ▼
     tests: past answers · limits · bad values · 250 seeded random inputs (vs a reference interpreter)
                                          ▼
                 app · POST /t/<slug> · rote run · export folder with PROV-O provenance
```

- **AI only at design time.** Compiling, testing and running are deterministic code (`src/engine`).
- **Real generation, not a menu.** Specs use a small formula language (`round(revenue / ad_spend, 2)`, `when channel == "email": len(headline) <= email_headline_max`). It is parsed, type-checked and compiled to JavaScript from 41 operations, and only the ones a tool uses are copied in.
- **Two independent paths.** A reference interpreter evaluates the same spec, and every test asserts that the compiled code agrees with it.
- **History is an oracle, not gospel.** Past answers become tests. When the tool disagrees with what your AI said, Rote shows it as a past answer that differs; it neither fails the build nor copies the mistake.
- **Tools never read the clock.** Dates are inputs, so every run is reproducible. Each tool version records the hash of its source.

## Security and privacy

- **Generated code can't be steered by your chats.** Text from chats and specs only reaches generated code as JSON data, or as comments stripped of every line terminator (`tests/security.test.ts` tries each one). Rule ids are restricted. A tool can only call Rote's operations: no imports, network, files or clock.
- **Patterns can't freeze the server.** `matches()` takes a literal pattern under 200 characters, rejects nested repetition, and checks at most 1,000 characters of text.
- **Prompt injection.** Chats sent to Claude are wrapped in `<history>` / `<conversation>` tags (any copies of those tags inside the chats are neutralised). The model is told the contents are data, and grounding discards anything it cites that is not really in the chats. The skill tells agents the same, and leaves `approve`, `build` and `import` off its pre-approved tools.
- **Local by default.** The server binds `127.0.0.1` and rejects requests whose Host header is not localhost, which blocks DNS rebinding. The MCP connector and `/v1` need your personal token, described above. Writes must be JSON, so a plain cross-site form post is refused. Bodies are size-limited. To expose it, set `ROTE_HOST` and also `ROTE_TOKEN`, which turns on bearer-token auth for the API.
- **What leaves your machine.** Nothing, unless a key is set; then only the chats being grouped or drafted go to Anthropic.
- **Provenance without content.** Each tool's `provenance.jsonld` (W3C PROV-O, JSON-LD) traces it from import → suggestion → draft (and by which agent) → each rule decision → build → test report, all by id. It never includes chat text, so a tool can be shared without its history. It needs no dependency: the records are plain JSON appended to the workspace.

## Benchmarks

`npm run bench` scores discovery, correctness, test strength and latency on a seeded held-out corpus of 116 chats. Results, method and caveats are in [`bench/README.md`](bench/README.md). In short: offline mode found 7 of 16 jobs and built none. Claude Code using the skill found 15 of 16 (grouping F1 99% on the second run). It built all 10 tools, each matching an independent reference on 100% of new inputs. Rote calling Claude directly found all 16 jobs and built all 10 tools, also 100% correct, using 11 calls and about 71,000 tokens (roughly $0.53). Its tests from past answers were weaker, though: they caught 53% of deliberately injected faults, against 80% for the agent runs. The corpus was written by Rote's author, so treat this as a regression benchmark.

## Layout

| Path | What |
|---|---|
| `src/core/` | workspaces, storage, provenance, export: shared by the app, CLI and skill |
| `src/engine/` | formula parser, operations, type checker, compiler, interpreter, test generator |
| `src/discovery/` | export parsers, grounding, offline discovery and drafting, Claude discovery and drafting |
| `src/server/` | HTTP API, `/t/:slug` tool endpoints, `/v1` library REST API |
| `src/mcp/` | the personal MCP connector (FastMCP; HTTP at `/mcp`, stdio via `rote mcp`) |
| `src/cli/` | the `rote` command |
| `src/web/` | React app (rubber-stamp design: see `DESIGN.md`) |
| `skills/rote/` | the Claude Code skill (`SKILL.md`, spec reference) |
| `site/` | landing page (static; its demo runs a real exported tool) |
| `bench/` | corpus generator, benchmark runner, results |
| `data/sample/` | the synthetic example history (`npm run sample` regenerates it) |

Development: `npm run dev` (API on :8787 with `ROTE_HOME=./data`, app on http://localhost:5173), `npm test`, `npm run build`.

## Honest limits

- Offline drafting only knows five marketing jobs. Anything else needs Claude or an agent.
- Storage is one JSON file per workspace, rewritten atomically on each change, and conversations are stored separately. That suits one person with tens of thousands of chats; it is not a multi-user server.
- Real ChatGPT and Claude exports were not available during development. The parsers follow the published formats and their known quirks, checked against hand-built fixtures. `bench/real.ts` reports, locally and as counts only, whether your export was read in full.
- The connector is personal and local. claude.ai's web connectors need a public HTTPS address, which Rote does not provide; that path is untested. There is one token, not per-app tokens or OAuth.
- The sample history and benchmark corpus are synthetic. No customer data, savings or adoption figures are claimed.
