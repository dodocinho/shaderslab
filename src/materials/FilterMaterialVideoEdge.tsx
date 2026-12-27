import { useEffect, useRef } from "react";
import { DoubleSide, ShaderMaterial, VideoTexture } from "three";
import { extend } from "@react-three/fiber";
import { useControls } from "leva";
import { ShaderMaterialEdge } from "./ShaderMaterialEdge";

extend({ ShaderMaterialEdge });

export const FilterMaterialVideoEdge = ({
  texture,
  resolution,
}: {
  texture: VideoTexture;
  resolution: [number, number];
}) => {
  const { distH, intensity } = useControls({
    distH: {
      value: 1.0,
      min: 0.0,
      max: 10.0,
    },
    intensity: {
      value: 5.0,
      min: 0.0,
      max: 20.0,
    },
  });

  const materialRef = useRef<ShaderMaterial>();

  useEffect(() => {
    if (materialRef.current === undefined) return;
    materialRef.current.uniforms.distH.value = distH;
  }, [distH]);
  useEffect(() => {
    if (materialRef.current === undefined) return;
    materialRef.current.uniforms.intensity.value = intensity;
  }, [intensity]);

  return (
    <shaderMaterialEdge
      map={texture}
      iResolution={resolution}
      toneMapped={false}
      side={DoubleSide}
      ref={materialRef}
      transparent
    />
  );
};
