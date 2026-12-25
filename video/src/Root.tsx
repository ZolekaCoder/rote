import { Composition } from "remotion";
import { RoteDemo, total } from "./RoteDemo";
import "./theme";

export const RemotionRoot: React.FC = () => {
  return (
    <Composition id="RoteDemo" component={RoteDemo} durationInFrames={total(30)} fps={30} width={1920} height={1080} />
  );
};
