import { useVideoTexture } from "@react-three/drei";
import { useThree } from "@react-three/fiber";
import { useLayoutEffect, useRef, useState } from "react";
import { FilterMaterialVideoChroma } from "../../materials/FilterMaterialVideoChroma";
import { FilterMaterialVideoEdge } from "../../materials/FilterMaterialVideoEdge";
import { FlowSettings, isFlowMode } from "../../materials/flowSettings";
import { FilterMaterialVideoFlow } from "../../materials/FilterMaterialVideoFlow";
import { FilterMaterialVideoTrail } from "../../materials/FilterMaterialVideoTrail";

export const VideoPlane = ({
  userMedia,
  shader,
  mirrorHorizontal,
  flowSettings,
}: {
  userMedia: MediaStream;
  shader?: string;
  mirrorHorizontal: boolean;
  flowSettings: FlowSettings;
}) => {
  // O vídeo decodificado já leva em conta a orientação da câmera.
  const texture = useVideoTexture(userMedia);
  const video: HTMLVideoElement = texture.image;
  const [resolution, setResolution] = useState<[number, number]>();
  useLayoutEffect(() => {
    const update = () => setResolution([video.videoWidth, video.videoHeight]);
    update();
    video.addEventListener("resize", update);
    return () => video.removeEventListener("resize", update);
  }, [video]);

  const viewport = useThree((state) => state.viewport);
  const initialDistance = useRef(viewport.distance);
  if (!resolution || !resolution[0] || !resolution[1]) return null;

  // Preenche o quadro na distância inicial, preservando o zoom manual no resize.
  const [width, height] = resolution;
  const scale = Math.max(viewport.width / width, viewport.height / height)
    * initialDistance.current / viewport.distance;

  return (
    <mesh scale={[(mirrorHorizontal ? -1 : 1) * width * scale, height * scale, 1]} position={[0, 0, 0]}>
      <planeGeometry />

      {shader === "chroma" && <FilterMaterialVideoChroma texture={texture} />}
      {shader === "edge" && (
        <FilterMaterialVideoEdge texture={texture} resolution={resolution} />
      )}
      {shader === "trail" && <FilterMaterialVideoTrail texture={texture} />}
      {isFlowMode(shader) && <FilterMaterialVideoFlow key={shader} texture={texture} resolution={resolution} mode={shader} mirrorHorizontal={mirrorHorizontal} settings={flowSettings}/>}
    </mesh>
  );
};

