import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import vertexShader from "../shaders/flow/pass.vert.glsl";
import captureShader from "../shaders/flow/capture.frag.glsl";
import flowShader from "../shaders/flow/optical.frag.glsl";
import heatShader from "../shaders/flow/temperature.frag.glsl";
import viscosityShader from "../shaders/flow/viscosity.frag.glsl";
import displayShader from "../shaders/flow/display.frag.glsl";
import { FlowInput, FlowMode, FlowSettings } from "./flowSettings";

type Props = { texture: THREE.VideoTexture; resolution: [number, number]; mode: FlowMode; mirrorHorizontal:boolean; settings: FlowSettings };

function makePipeline(width: number, height: number, texture: THREE.VideoTexture, mode: FlowMode) {
  const target = () => new THREE.WebGLRenderTarget(width, height, {
    minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter,
    depthBuffer: false, stencilBuffer: false, generateMipmaps: false,
  });
  const frames = [target(), target()];
  const flow = target();
  const heat = [target(), target()];
  const texel = new THREE.Vector2(1/width, 1/height);
  const pass = (fragmentShader: string, values: Record<string, unknown>) =>
    new THREE.ShaderMaterial({
      vertexShader, fragmentShader, depthTest: false, depthWrite: false,
      toneMapped: false, uniforms: Object.fromEntries(Object.entries(values).map(([k,v]) => [k,{value:v}])),
    });
  const capture = pass(captureShader,{cameraMap:texture,texel,useEdges:1,edgeGain:1.5});
  const optical = pass(flowShader,{currentFrame:frames[0].texture,previousFrame:frames[1].texture,texel,sensitivity:1.5,noiseFloor:0.015,valid:0});
  const temperature = pass(mode==="viscosity"?viscosityShader:heatShader,{oldHeat:heat[0].texture,flow:flow.texture,texel,dt:0,heating:2,cooling:0.65,diffusion:3,activeFlow:0,reset:1,advectionStrength:0,frameInterval:1/30,meltRange:new THREE.Vector2(0.25,0.75),coldMobility:0.05,hotMobility:1,mobilityExponent:2});
  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(-1,1,1,-1,0,1);
  const geometry = new THREE.PlaneGeometry(2,2);
  const mesh = new THREE.Mesh(geometry,capture);
  mesh.frustumCulled=false;
  scene.add(mesh);
  const draw = (renderer:THREE.WebGLRenderer, material:THREE.ShaderMaterial, dest:THREE.WebGLRenderTarget) => {
    mesh.material=material; renderer.setRenderTarget(dest); renderer.render(scene,camera);
  };
  return {frames,flow,heat,capture,optical,temperature,draw,frameIndex:0,heatIndex:0,hasFrame:false,lastTime:-1,lastFrameAt:-Infinity,frameInterval:1/30,
    input:undefined as FlowInput|undefined,edgeGain:-1,
    dispose:()=>{geometry.dispose();capture.dispose();optical.dispose();temperature.dispose();[...frames,flow,...heat].forEach(f=>f.dispose());}};
}

export function FilterMaterialVideoFlow({texture,resolution,mode,mirrorHorizontal,settings}:Props){
  const {gl}=useThree();
  const display=useRef<THREE.ShaderMaterial>(null);
  const pipeline=useRef<ReturnType<typeof makePipeline>>();
  const reset=useRef(true);
  const lastReset=useRef(settings.resetRevision);
  const videoStamp=useRef<number|null>(null);
  const heatMode=mode!=="flow";
  // Uniform identity remains stable when Leva changes or the camera resizes.
  const displayUniforms=useMemo(()=>({map:{value:null as THREE.Texture|null},heatMode:{value:heatMode?1:0},flowActive:{value:0},mirrorHorizontal:{value:0}}),[heatMode]);
  const factor=Math.min(1,480/Math.max(...resolution));
  const width=Math.max(2,Math.round(resolution[0]*factor));
  const height=Math.max(2,Math.round(resolution[1]*factor));
  useEffect(()=>{
    const p=makePipeline(width,height,texture,mode);
    pipeline.current=p;
    reset.current=true;
    const video=texture.image as HTMLVideoElement;
    videoStamp.current=null;
    let handle:number|undefined;
    let disposed=false;
    if(typeof video.requestVideoFrameCallback==="function"){
      const decoded:VideoFrameRequestCallback=(_now,metadata)=>{
        if(disposed)return;
        videoStamp.current=metadata.mediaTime;
        handle=video.requestVideoFrameCallback(decoded);
      };
      handle=video.requestVideoFrameCallback(decoded);
    }
    return ()=>{
      disposed=true;
      if(handle!==undefined)video.cancelVideoFrameCallback(handle);
      if(pipeline.current===p)pipeline.current=undefined;
      displayUniforms.map.value=null;
      p.dispose();
    };
  },[texture,width,height,displayUniforms,mode]);
  useFrame((state,delta)=>{
    const p=pipeline.current, material=display.current;
    if(!p||!material) return;
    const video=texture.image as HTMLVideoElement;
    const oldTarget=gl.getRenderTarget();
    const now=state.clock.elapsedTime;
    const frameTime=videoStamp.current??video.currentTime;
    const flowInput=settings.flowInput??"edges";
    const edgeGain=settings.edgeGain??1.5;
    const sourceChanged=p.input!==flowInput||(flowInput==="edges"&&p.edgeGain!==edgeGain);
    const dt=Math.min(delta,0.05);
    if(lastReset.current!==settings.resetRevision){reset.current=true;lastReset.current=settings.resetRevision;}
    try {
      if(video.readyState>=2 && (frameTime!==p.lastTime||sourceChanged)){
        const elapsed=frameTime-p.lastTime;
        // Never compare different preprocessing settings, or frames separated by a long stall.
        const valid=p.hasFrame&&!sourceChanged&&elapsed>0&&elapsed<0.2;
        const next=1-p.frameIndex;
        p.capture.uniforms.useEdges.value=flowInput==="edges"?1:0;
        p.capture.uniforms.edgeGain.value=edgeGain;
        p.draw(gl,p.capture,p.frames[next]);
        const u=p.optical.uniforms;
        u.currentFrame.value=p.frames[next].texture;
        u.previousFrame.value=valid?p.frames[p.frameIndex].texture:p.frames[next].texture;
        u.valid.value=valid?1:0;
        u.sensitivity.value=settings.sensitivity??1.5;u.noiseFloor.value=settings.noiseFloor??0.015;
        p.draw(gl,p.optical,p.flow);
        if(valid)p.frameInterval=THREE.MathUtils.clamp(elapsed,1/120,0.15);
        p.frameIndex=next;p.hasFrame=true;p.lastTime=frameTime;p.lastFrameAt=valid?now:-Infinity;
        p.input=flowInput;p.edgeGain=edgeGain;
      }
      const active=p.hasFrame&&now-p.lastFrameAt<0.15?1:0;
      if(heatMode){
        const u=p.temperature.uniforms;
        u.oldHeat.value=p.heat[p.heatIndex].texture;
        u.dt.value=dt;u.heating.value=settings.heating??2;
        u.cooling.value=settings.cooling??0.65;u.diffusion.value=settings.diffusion??3;
        u.activeFlow.value=active;
        u.advectionStrength.value=mode==="advection"||mode==="viscosity"?(settings.advectionStrength??2):0;
        if(mode==="viscosity"){
          u.meltRange.value.set(...(settings.meltRange??[0.25,0.75]));
          u.coldMobility.value=settings.coldMobility??0.05;
          u.hotMobility.value=settings.hotMobility??1;
          u.mobilityExponent.value=settings.mobilityExponent??2;
        }
        u.frameInterval.value=p.frameInterval;
        u.reset.value=reset.current?1:0;
        const next=1-p.heatIndex;
        p.draw(gl,p.temperature,p.heat[next]);
        p.heatIndex=next;reset.current=false;
        material.uniforms.map.value=p.heat[next].texture;
      }else material.uniforms.map.value=p.hasFrame?p.flow.texture:null;
      material.uniforms.heatMode.value=heatMode?1:0;
      material.uniforms.flowActive.value=active;
      material.uniforms.mirrorHorizontal.value=mirrorHorizontal?1:0;
    } finally {gl.setRenderTarget(oldTarget);}
  });
  return <shaderMaterial ref={display} vertexShader={`varying vec2 vUv; void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}`} fragmentShader={displayShader}
    uniforms={displayUniforms} side={THREE.DoubleSide} toneMapped={false}/>;
}
