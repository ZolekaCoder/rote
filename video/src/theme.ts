import { loadFont } from "@remotion/fonts";
import { cancelRender, continueRender, delayRender, staticFile } from "remotion";

// Rote's own tokens and faces (see ../DESIGN.md): the video wears the product's identity.
export const C = {
  blotter: "#ece6d6", blotter2: "#e2dbc8", card: "#f7f3ea", sheet: "#ffffff", line: "#cdc4ab",
  ink: "#232136", ink2: "#4a4660", ink3: "#67627a",
  pad: "#2c2a4a", padText: "#ece9f7", padMuted: "#b9b3d6",
  violet: "#5a46a8", green: "#2f7a4b", ochre: "#94590a", red: "#c8372d", redWash: "#faeae6",
  wood: "#d9b36a", woodLight: "#e8cd95",
};
export const F = { display: "Anybody", ui: "Public Sans", mono: "JetBrains Mono" };

const fontHandle = delayRender("Loading Rote's fonts");
Promise.all([
  loadFont({ family: F.display, url: staticFile("fonts/anybody-latin.woff2"), weight: "100 900" }),
  loadFont({ family: F.ui, url: staticFile("fonts/public-sans-latin.woff2"), weight: "100 900" }),
  loadFont({ family: F.mono, url: staticFile("fonts/jetbrains-mono-latin.woff2"), weight: "100 800" }),
]).then(() => continueRender(fontHandle), (e) => cancelRender(e));

export const ease = [0.16, 1, 0.3, 1] as const;
