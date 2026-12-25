import { Video } from "@remotion/media";
import { AbsoluteFill, Easing, interpolate, Sequence, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { Stamp } from "./Stamp";
import { C, F } from "./theme";

const fadeUp = (frame: number, start: number, dur = 14) => ({
  opacity: interpolate(frame, [start, start + dur], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }),
  translate: `0 ${interpolate(frame, [start, start + dur], [24, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: Easing.bezier(0.16, 1, 0.3, 1) })}px`,
});

const Wordmark: React.FC<{ size: number; color?: string }> = ({ size, color = C.ink }) => (
  <span style={{ fontFamily: F.display, fontWeight: 900, fontStretch: "66%", fontSize: size, lineHeight: 1, color }}>
    Ro<span style={{ color: C.wood }}>t</span>e
  </span>
);

/* 1 ─ Title */
export const Title: React.FC = () => {
  const frame = useCurrentFrame();
  return (
    <AbsoluteFill style={{ background: C.blotter, padding: "150px 160px", justifyContent: "center" }}>
      <div style={{ ...fadeUp(frame, 0), marginBottom: 36 }}>
        <Wordmark size={64} />
      </div>
      <div style={{ fontFamily: F.display, fontWeight: 850, fontStretch: "62%", fontSize: 190, lineHeight: 0.88, color: C.ink, ...fadeUp(frame, 6, 18) }}>
        Ask once.
        <br />
        Then stop asking.
      </div>
      <div style={{ position: "absolute", right: 180, bottom: 170 }}>
        <Stamp text="Tested" at={1.6} size={80} rotate={-7} />
      </div>
    </AbsoluteFill>
  );
};

/* 2 ─ The problem: real chats from the example workspace */
const CHATS = [
  { id: "kc-0011", q: "spend 880, revenue 3,064, 64 new customers… What's the ROAS, CAC and break-even ROAS?", a: "ROAS: 3.48", wrong: false },
  { id: "kc-0019", q: "spend 1,683, revenue 7,084, 41 new customers… What's the ROAS, CAC and break-even ROAS?", a: "ROAS: 4.21", wrong: false },
  { id: "kc-0109", q: "spend 913, revenue 3,878, 34 new customers… What's the ROAS, CAC and break-even ROAS?", a: "ROAS: 4.56", wrong: true },
];
export const Problem: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  return (
    <AbsoluteFill style={{ background: C.blotter, padding: "110px 160px", flexDirection: "row", gap: 90 }}>
      <div style={{ width: 700, flexShrink: 0, paddingTop: 40 }}>
        <div style={{ fontFamily: F.display, fontWeight: 820, fontStretch: "66%", fontSize: 104, lineHeight: 0.95, color: C.ink, ...fadeUp(frame, 0) }}>
          The same question, 18 times.
        </div>
        <div style={{ marginTop: 34, fontFamily: F.ui, fontSize: 40, lineHeight: 1.35, color: C.ink2, ...fadeUp(frame, 10) }}>
          Each one is a model call, a wait, and an answer you have to re-check.
        </div>
      </div>
      <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: 26 }}>
        {CHATS.map((c, i) => (
          <div key={c.id} style={{ background: C.card, border: `2px solid ${C.line}`, borderRadius: 3, padding: "24px 30px", rotate: `${[0.8, -0.6, 1.1][i]}deg`, ...fadeUp(frame, 12 + i * 12) }}>
            <div style={{ fontFamily: F.mono, fontSize: 22, color: C.ink3 }}>{c.id}</div>
            <div style={{ fontFamily: F.ui, fontSize: 30, color: C.ink, marginTop: 6 }}>{c.q}</div>
            <div style={{ fontFamily: F.mono, fontSize: 32, fontWeight: 700, marginTop: 10, color: c.wrong ? C.red : C.ink2 }}>
              AI · <span style={{ textDecoration: c.wrong && frame > 3 * fps ? "line-through" : "none", textDecorationThickness: 4 }}>{c.a}</span>
              {c.wrong ? <span style={{ marginLeft: 22, color: C.green, opacity: interpolate(frame, [3 * fps, 3 * fps + 8], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }) }}>3,878 ÷ 913 = 4.25</span> : null}
            </div>
          </div>
        ))}
        <div style={{ fontFamily: F.ui, fontSize: 24, color: C.ink3, ...fadeUp(frame, 40) }}>Made-up example chats that ship with Rote.</div>
      </div>
    </AbsoluteFill>
  );
};

/* 3 ─ The real app, recorded with Playwright, with captions placed at the recorder's marks */
export const SPEED = 1.25;
const CAPTIONS: [number, string][] = [
  [0.6, "Open Rote and load the example chats."],
  [3.3, "It found the jobs asked again and again, each with a quote."],
  [7.8, "It drafts the rules from what was actually said. You keep or reject each one."],
  [17.5, "Try it before it exists: results follow every keystroke."],
  [25.1, "A past chat where the AI's arithmetic was wrong. The tool isn't."],
  [29.3, "Create tool: compiled, then tested on past answers, limits and 250 random inputs."],
  [34.0, "Every check it runs, in plain words."],
  [39.8, "Call it from anywhere, or export it. No AI needed."],
];
export const JOURNEY_SECONDS = 42.7;
export const Journey: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const sec = (frame / fps) * SPEED;
  const current = [...CAPTIONS].reverse().find(([at]) => sec >= at) ?? CAPTIONS[0];
  const since = (sec - current[0]) / SPEED;
  return (
    <AbsoluteFill style={{ background: C.pad }}>
      <div style={{ position: "absolute", left: 240, top: 56, width: 1440, height: 900, borderRadius: 6, overflow: "hidden", border: `3px solid ${C.ink}`, boxShadow: "0 30px 60px -30px rgba(0,0,0,.6)" }}>
        <Video src={staticFile("app-journey.webm")} playbackRate={SPEED} muted style={{ width: 1440, height: 900 }} />
      </div>
      <div style={{ position: "absolute", left: 240, right: 240, top: 976, display: "flex", alignItems: "center", gap: 26 }}>
        <Wordmark size={46} color="#fff" />
        <div style={{ fontFamily: F.ui, fontWeight: 600, fontSize: 38, color: C.padText, opacity: interpolate(since, [0, 0.25], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }) }}>{current[1]}</div>
      </div>
    </AbsoluteFill>
  );
};

/* 4 ─ Proof: numbers from the build above and from bench/results */
const Row: React.FC<{ k: string; v: string; start: number }> = ({ k, v, start }) => {
  const frame = useCurrentFrame();
  return (
    <div style={{ display: "flex", alignItems: "baseline", gap: 28, padding: "18px 0", borderBottom: `2px solid ${C.line}`, ...fadeUp(frame, start) }}>
      <div style={{ fontFamily: F.mono, fontWeight: 700, fontSize: 46, color: C.ink, width: 300, flexShrink: 0, whiteSpace: "nowrap" }}>{v}</div>
      <div style={{ fontFamily: F.ui, fontSize: 34, color: C.ink2 }}>{k}</div>
    </div>
  );
};
export const Proof: React.FC = () => {
  const frame = useCurrentFrame();
  return (
    <AbsoluteFill style={{ background: C.blotter, padding: "110px 160px" }}>
      <div style={{ fontFamily: F.display, fontWeight: 820, fontStretch: "66%", fontSize: 104, lineHeight: 0.95, color: C.ink, ...fadeUp(frame, 0) }}>Measured, not promised.</div>
      <div style={{ display: "flex", gap: 100, marginTop: 50 }}>
        <div style={{ flex: 1 }}>
          <div style={{ fontFamily: F.ui, fontWeight: 650, fontSize: 28, color: C.ink3, marginBottom: 6, ...fadeUp(frame, 6) }}>This tool's build</div>
          <Row v="6 of 8" k="past answers matched; 2 were the AI's slips" start={10} />
          <Row v="250" k="random inputs, 0 mismatches" start={16} />
          <Row v="0 calls" k="to a model, every time you use it" start={22} />
        </div>
        <div style={{ flex: 1 }}>
          <div style={{ fontFamily: F.ui, fontWeight: 650, fontSize: 28, color: C.ink3, marginBottom: 6, ...fadeUp(frame, 30) }}>116 chats Rote had never seen</div>
          <Row v="15 of 16" k="jobs found by Claude Code with the skill" start={34} />
          <Row v="10 of 10" k="tools built, 100% right on new inputs" start={40} />
          <Row v="0 of 10" k="built offline, with no AI at all" start={46} />
        </div>
      </div>
      <div style={{ marginTop: 34, fontFamily: F.ui, fontSize: 24, color: C.ink3, ...fadeUp(frame, 52) }}>
        Synthetic benchmark written by Rote's author; rules auto-approved. Method and raw results in bench/.
      </div>
    </AbsoluteFill>
  );
};

/* 5 ─ Install */
export const Install: React.FC = () => {
  const frame = useCurrentFrame();
  return (
    <AbsoluteFill style={{ background: C.pad, padding: "150px 160px", justifyContent: "center" }}>
      <div style={fadeUp(frame, 0)}>
        <Wordmark size={150} color="#fff" />
      </div>
      <div style={{ marginTop: 50, display: "flex", flexDirection: "column", gap: 18 }}>
        {["npm link", "rote skill install", "rote serve"].map((cmd, i) => (
          <div key={cmd} style={{ fontFamily: F.mono, fontSize: 52, color: "#fff", ...fadeUp(frame, 10 + i * 8) }}>
            <span style={{ color: C.wood }}>$ </span>
            {cmd}
          </div>
        ))}
      </div>
      <div style={{ marginTop: 50, fontFamily: F.ui, fontSize: 36, color: C.padMuted, ...fadeUp(frame, 36) }}>
        Free, local, and your chats stay on your computer.
      </div>
      <Sequence from={0} layout="none">
        <div style={{ position: "absolute", right: 200, top: 190 }}>
          <Stamp text="All clear" at={1.4} size={70} color={C.woodLight} rotate={-6} />
        </div>
      </Sequence>
    </AbsoluteFill>
  );
};
