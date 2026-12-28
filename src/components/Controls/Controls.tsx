import { OrbitControls } from "@react-three/drei";

// Keep the camera looking at the video plane. A continuously animated lookAt
// was competing with OrbitControls and could point behind/outside the plane.
export default function Controls() {
  return <OrbitControls makeDefault target={[0,0,0]} enableRotate={false} enablePan={false} minDistance={0.1} maxDistance={10}/>;
}
