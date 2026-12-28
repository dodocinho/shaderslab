import { DoubleSide, VideoTexture } from "three";
import { useFrame, useThree } from "@react-three/fiber";
import { useLayoutEffect, useRef, useState } from "react";
import { FilterMaterialVideoChroma } from "../../materials/FilterMaterialVideoChroma";
import { FilterMaterialVideoEdge } from "../../materials/FilterMaterialVideoEdge";
import { FlowSettings, isFlowMode } from "../../materials/flowSettings";
import { FilterMaterialVideoFlow } from "../../materials/FilterMaterialVideoFlow";
import { FilterMaterialVideoTrail } from "../../materials/FilterMaterialVideoTrail";

export const VideoPlane = ({
  texture,
  shader,
  mirrorHorizontal,
  flowSettings,
  onPipelineReport,onPipelineError,light,
}: {
  texture: VideoTexture;
  shader?: string;
  mirrorHorizontal: boolean;
  flowSettings: FlowSettings;
  onPipelineReport:(info:string)=>void; onPipelineError:(error:Error)=>void; light:boolean;
}) => {
  // O vídeo decodificado já leva em conta a orientação da câmera.

  const video: HTMLVideoElement = texture.image;
  const [resolution, setResolution] = useState<[number, number]>();
  useLayoutEffect(() => {
    const update = () => setResolution([video.videoWidth, video.videoHeight]);
    update();
    const events=["resize","loadedmetadata","loadeddata","playing"];
    events.forEach(e=>video.addEventListener(e,update));
    return () => events.forEach(e=>video.removeEventListener(e,update));
  }, [video]);

  const lastUpload=useRef(-1);
  // Explicitly mark the decoded video dirty even when a browser advertises
  // requestVideoFrameCallback but stalls it on MediaStream video elements.
  useFrame(()=>{
    if(video.readyState>=2&&video.currentTime!==lastUpload.current){
      lastUpload.current=video.currentTime;texture.needsUpdate=true;
    }
  },-2);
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

      {shader === "camera" && <meshBasicMaterial map={texture} side={DoubleSide} toneMapped={false}/>}
      {shader === "chroma" && <FilterMaterialVideoChroma texture={texture} />}
      {shader === "edge" && (
        <FilterMaterialVideoEdge texture={texture} resolution={resolution} />
      )}
      {shader === "trail" && <FilterMaterialVideoTrail texture={texture} />}
      {isFlowMode(shader) && <FilterMaterialVideoFlow key={shader} texture={texture} resolution={resolution} mode={shader} mirrorHorizontal={mirrorHorizontal} settings={flowSettings} onPipelineReport={onPipelineReport} onPipelineError={onPipelineError} light={light}/>}
    </mesh>
  );
};

