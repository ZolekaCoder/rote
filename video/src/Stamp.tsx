import { Easing, interpolate, useCurrentFrame, useVideoConfig } from "remotion";
import { C, F } from "./theme";

/** The one signature motion: a rubber stamp pressed once. */
export const Stamp: React.FC<{ text: string; at: number; color?: string; size?: number; rotate?: number }> = ({ text, at, color = C.green, size = 64, rotate = -6 }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = frame - at * fps;
  return (
    <div
      style={{
        display: "inline-block",
        color,
        border: `${size / 9}px solid ${color}`,
        borderRadius: size / 4,
        padding: `${size * 0.28}px ${size * 0.5}px ${size * 0.22}px`,
        fontFamily: F.display,
        fontWeight: 900,
        fontStretch: "68%",
        fontSize: size,
        lineHeight: 1,
        letterSpacing: "0.03em",
        textTransform: "uppercase",
        whiteSpace: "nowrap",
        opacity: interpolate(t, [0, 5], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }),
        rotate: `${interpolate(t, [0, 6], [rotate - 8, rotate], { extrapolateLeft: "clamp", extrapolateRight: "clamp" })}deg`,
        scale: interpolate(t, [0, 5, 8, 11], [1.55, 0.93, 1.03, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: Easing.bezier(0.16, 1, 0.3, 1) }),
      }}
    >
      {text}
    </div>
  );
};
