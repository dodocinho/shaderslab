import { extend, useFrame } from "@react-three/fiber";
import { useEffect, useRef } from "react";
import * as THREE from "three";
import { ShaderMaterialTrail } from "./ShaderMaterialTrail";

extend({ ShaderMaterialTrail });
const count=15;

export const FilterMaterialVideoTrail = ({texture}:{texture:THREE.VideoTexture})=>{
  const material=useRef<THREE.ShaderMaterial>();
  const pipeline=useRef<{
    targets:THREE.WebGLRenderTarget[]; scene:THREE.Scene;
    camera:THREE.OrthographicCamera; index:number; last:number; first:boolean;
  }>();
  useEffect(()=>{
    const video=texture.image as HTMLVideoElement;
    const scale=Math.min(1,640/Math.max(video.videoWidth,video.videoHeight,1));
    const w=Math.max(1,Math.round(video.videoWidth*scale));
    const h=Math.max(1,Math.round(video.videoHeight*scale));
    const targets=Array.from({length:count},()=>new THREE.WebGLRenderTarget(w,h,{depthBuffer:false,stencilBuffer:false}));
    const scene=new THREE.Scene();
    const camera=new THREE.OrthographicCamera(-1,1,1,-1,0,1);
    const geometry=new THREE.PlaneGeometry(2,2);
    const copy=new THREE.ShaderMaterial({
      vertexShader:"varying vec2 p; void main(){p=uv;gl_Position=vec4(position.xy,0.0,1.0);}",
      fragmentShader:"varying vec2 p;uniform sampler2D tex;void main(){gl_FragColor=texture2D(tex,p);}",
      uniforms:{tex:{value:texture}},depthTest:false,depthWrite:false,toneMapped:false,
    });
    const mesh=new THREE.Mesh(geometry,copy);mesh.frustumCulled=false;scene.add(mesh);
    pipeline.current={targets,scene,camera,index:0,last:-1,first:true};
    return ()=>{pipeline.current=undefined;targets.forEach(t=>t.dispose());geometry.dispose();copy.dispose();};
  },[texture]);
  useFrame(({gl})=>{
    const p=pipeline.current,m=material.current;
    const video=texture.image as HTMLVideoElement;
    if(!p||!m||video.readyState<2||video.currentTime===p.last)return;
    const old=gl.getRenderTarget();
    try{
      gl.setRenderTarget(p.targets[p.index]);gl.render(p.scene,p.camera);
      // On initial capture use the first valid frame for all slots.
      if(p.first){
        for(let j=1;j<count;j++){gl.setRenderTarget(p.targets[j]);gl.render(p.scene,p.camera);}
        p.first=false;
      }
    }finally{gl.setRenderTarget(old);}
    p.index=(p.index+1)%count;p.last=video.currentTime;
    m.uniforms.map.value=texture;
    m.uniforms.previousFrames.value=p.targets.map(t=>t.texture);
  });
  return <shaderMaterialTrail map={texture} previousFrames={Array.from({length:count},()=>texture)} toneMapped={false} side={THREE.DoubleSide} ref={material} transparent/>;
};
