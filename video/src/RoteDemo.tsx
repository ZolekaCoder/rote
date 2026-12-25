import { linearTiming, TransitionSeries } from "@remotion/transitions";
import { fade } from "@remotion/transitions/fade";
import { useVideoConfig } from "remotion";
import { Install, Journey, JOURNEY_SECONDS, Problem, Proof, SPEED, Title } from "./Scenes";

export const T = 12; // frames per crossfade
export const durations = (fps: number) => [Math.round(3.5 * fps), 6 * fps, Math.ceil((JOURNEY_SECONDS / SPEED) * fps), 7 * fps, 5 * fps];
export const total = (fps: number) => durations(fps).reduce((a, b) => a + b, 0) - 4 * T;

export const RoteDemo: React.FC = () => {
  const { fps } = useVideoConfig();
  const [a, b, c, d, e] = durations(fps);
  return (
    <TransitionSeries>
      <TransitionSeries.Sequence name="Title" durationInFrames={a}>
        <Title />
      </TransitionSeries.Sequence>
      <TransitionSeries.Transition presentation={fade()} timing={linearTiming({ durationInFrames: T })} />
      <TransitionSeries.Sequence name="Problem" durationInFrames={b}>
        <Problem />
      </TransitionSeries.Sequence>
      <TransitionSeries.Transition presentation={fade()} timing={linearTiming({ durationInFrames: T })} />
      <TransitionSeries.Sequence name="Journey" durationInFrames={c}>
        <Journey />
      </TransitionSeries.Sequence>
      <TransitionSeries.Transition presentation={fade()} timing={linearTiming({ durationInFrames: T })} />
      <TransitionSeries.Sequence name="Proof" durationInFrames={d}>
        <Proof />
      </TransitionSeries.Sequence>
      <TransitionSeries.Transition presentation={fade()} timing={linearTiming({ durationInFrames: T })} />
      <TransitionSeries.Sequence name="Install" durationInFrames={e}>
        <Install />
      </TransitionSeries.Sequence>
    </TransitionSeries>
  );
};
