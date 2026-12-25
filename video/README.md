# Rote demo video

A 54-second, 1080p video made with [Remotion](https://www.remotion.dev). Remotion is free for individuals and teams of up to 3; see its licence before using it in a larger company.

The middle scene is a real recording of the app, not a mock-up. `scripts/record.mjs` drives `rote serve` on a fresh data folder with Playwright: example chats → suggestion → rules → try it → create tool → use it elsewhere. It saves `recordings/app-journey.webm` along with the second at which each step happened, and the captions are placed on those marks. The other scenes use the example chats and the numbers from `../bench/results`.

```sh
npm install
# 1. record (in another terminal: ROTE_HOME=$(mktemp -d) rote serve --port 8795)
BASE=http://127.0.0.1:8795/ npm run record && cp recordings/app-journey.webm public/
# 2. preview, then render
npm run dev
npm run render          # → out/rote-demo.mp4
```

If rendering hangs at "Waiting for root component", Remotion's downloaded headless Chrome may not be starting. Point it at another Chrome with `REMOTION_CHROME=/path/to/chrome`. On the machine this was made on, Playwright's Chrome for Testing worked.

The official Remotion agent skill is in `.claude/skills/remotion-best-practices`, copied from github.com/remotion-dev/skills at the commit named in `.claude/skills/SOURCE.txt`.
