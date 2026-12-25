import { useEffect, useRef, useState } from "react";
import { press } from "./sound";

/*
 * Rote's mark-making. Every tool is a rubber stamp: a boxwood die with a 12×12 pictogram cut into it.
 * Pictograms are drawn on one pixel grid at 0, 45 and 90 degrees only, after Susan Kare's rule that an icon
 * should be a sign you are told once and remember.
 */

const PICTOS = {
  bars: [
    "............",
    ".........##.",
    ".........##.",
    "......##.##.",
    "......##.##.",
    "...##.##.##.",
    "...##.##.##.",
    "##.##.##.##.",
    "##.##.##.##.",
    "##.##.##.##.",
    "############",
    "............",
  ],
  tag: [
    "............",
    "....########",
    "...#.......#",
    "..#..##....#",
    ".#...##....#",
    "#..........#",
    "#..........#",
    ".#.........#",
    "..#........#",
    "...#.......#",
    "....########",
    "............",
  ],
  link: [
    "............",
    ".######.....",
    ".#....#.....",
    ".#....#.....",
    ".#..######..",
    ".#..#.#..#..",
    ".######..#..",
    "....#....#..",
    "....#....#..",
    "....######..",
    "............",
    "............",
  ],
  ticket: [
    "............",
    "############",
    "#....#.....#",
    "#..........#",
    ".#...#....#.",
    ".#........#.",
    "#....#.....#",
    "#..........#",
    "############",
    "............",
    "............",
    "............",
  ],
  split: [
    "#..........#",
    "##........##",
    ".##......##.",
    "..##....##..",
    "...##..##...",
    "....####....",
    ".....##.....",
    ".....##.....",
    ".....##.....",
    ".....##.....",
    "....####....",
    "............",
  ],
  stamp: [
    "....####....",
    "....####....",
    "....####....",
    ".....##.....",
    ".....##.....",
    "############",
    "############",
    "#..........#",
    "############",
    "............",
    ".##########.",
    "............",
  ],
} as const;
export type PictoKind = keyof typeof PICTOS;

/** Which pictogram a job gets, from the words in its name. */
export function pictoFor(...words: (string | null | undefined)[]): PictoKind {
  const t = words.filter(Boolean).join(" ").toLowerCase();
  if (/utm|tracking link|link builder|\blinks?\b/.test(t)) return "link";
  if (/discount code|coupon|\bcode\b/.test(t)) return "ticket";
  if (/a\/b|\bab\b|significan|split test|variant/.test(t)) return "split";
  if (/roas|cac|ad perf|\bads?\b|metric|calculat|break-even|margin/.test(t)) return "bars";
  if (/promo|campaign|headline|copy check/.test(t)) return "tag";
  return "stamp";
}

/** A pictogram drawn cell by cell; `px` is the size of one cell, so it stays crisp at every size. */
export function Picto({ kind, px = 2, title }: { kind: PictoKind; px?: number; title?: string }) {
  const rows = PICTOS[kind];
  const cells: React.ReactElement[] = [];
  rows.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) if (row[x] === "#") cells.push(<rect key={`${x}-${y}`} x={x} y={y} width={1} height={1} />);
  });
  return (
    <svg className="picto" width={12 * px} height={12 * px} viewBox="0 0 12 12" shapeRendering="crispEdges" fill="currentColor" role={title ? "img" : undefined} aria-hidden={title ? undefined : true}>
      {title ? <title>{title}</title> : null}
      {cells}
    </svg>
  );
}

/** The stamp itself, seen from above: a boxwood die with the pictogram cut into rubber. Uninked until it is a tool. */
export function Die({ kind, size = "m", inked = true }: { kind: PictoKind; size?: "s" | "m" | "l"; inked?: boolean }) {
  const px = size === "l" ? 6 : size === "m" ? 3 : 2;
  return (
    <span className={`die die-${size} ${inked ? "inked" : "blank"}`} aria-hidden="true">
      <span className="die-face"><Picto kind={kind} px={px} /></span>
    </span>
  );
}

/** Deterministic tilt and ink weight per impression, so a row reads as stamped by hand, the same way on every visit. */
function jitter(i: number) {
  const a = Math.sin(i * 12.9898) * 43758.5453;
  const r = a - Math.floor(a);
  return { rot: (r - 0.5) * 9, ink: 0.72 + r * 0.28 };
}

/**
 * How often someone asked, drawn at its true count: one impression per chat, oldest left, newest right.
 * The quantity is the length of the row, so 31 times is visibly longer than 7.
 */
export function Impressions({ kind, dates, max = 48 }: { kind: PictoKind; dates: string[]; max?: number }) {
  const shown = dates.slice(-max);
  const hidden = dates.length - shown.length;
  const first = dates[0] ? new Date(dates[0]) : null;
  const last = dates[dates.length - 1] ? new Date(dates[dates.length - 1]) : null;
  const fmt = (d: Date) => d.toLocaleDateString(undefined, { month: "long", year: "numeric" });
  const label = `Asked ${dates.length} ${dates.length === 1 ? "time" : "times"}${first && last ? `, ${fmt(first) === fmt(last) ? `in ${fmt(first)}` : `from ${fmt(first)} to ${fmt(last)}`}` : ""}`;
  return (
    <span className="impressions" role="img" aria-label={label}>
      {hidden > 0 ? <span className="imp-more">+{hidden}</span> : null}
      {shown.map((d, i) => {
        const j = jitter(i + dates.length);
        return (
          <span key={i} className="imp" style={{ transform: `rotate(${j.rot}deg)`, opacity: j.ink }} title={new Date(d).toLocaleDateString()}>
            <Picto kind={kind} px={1} />
          </span>
        );
      })}
    </span>
  );
}

const STAMP_WORDS: Record<string, string> = {
  clear: "All clear",
  invalid: "Check values",
  error: "Error",
};

/**
 * The verdict, pressed onto the result. It presses again only when the verdict changes,
 * never on every keystroke, so a tool used many times a day stays quiet.
 */
export function VerdictStamp({ kind, count }: { kind: string; count?: number }) {
  const prev = useRef<string | null>(null);
  const [pressing, setPressing] = useState(false);
  useEffect(() => {
    if (prev.current !== null && prev.current !== kind && kind !== "incomplete") {
      setPressing(true);
      press(kind === "clear" ? "press" : "press-low");
      const t = setTimeout(() => setPressing(false), 420);
      prev.current = kind;
      return () => clearTimeout(t);
    }
    prev.current = kind;
  }, [kind]);
  if (kind === "incomplete") return <span className="stamp-slot" aria-hidden="true" />;
  const n = count && count > 1 ? count : 1;
  const text = kind === "warn" ? `OK · ${n === 1 ? "1 warning" : `${n} warnings`}` : kind === "problem" ? (n === 1 ? "Problem" : `${n} problems`) : STAMP_WORDS[kind] ?? kind;
  return (
    <span className={`stamp stamp-${kind} ${pressing ? "pressing" : ""}`} aria-hidden="true" key={kind}>
      <span className="stamp-ink">
        {text}
        <small className="stamp-date">{new Date().toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}</small>
      </span>
    </span>
  );
}

/** The small mark a rule gets once decided: Kept in violet, Left out in grey. */
export function DecisionMark({ status }: { status?: string }) {
  if (status !== "approved" && status !== "rejected") return null;
  return <span className={`mark mark-${status}`} aria-hidden="true">{status === "approved" ? "Kept" : "Left out"}</span>;
}
