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

type Props = { texture: THREE.VideoTexture; resolution: [number, number]; mode: FlowMode; mirrorHorizontal:boolean; settings: FlowSettings; light:boolean; onPipelineReport:(info:string)=>void; onPipelineError:(error:Error)=>void };

function makePipeline(width: number, height: number, texture: THREE.VideoTexture, mode: FlowMode) {
  const target = () => new THREE.WebGLRenderTarget(width, height, {
    minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter,
    depthBuffer: false, stencilBuffer: false, generateMipmaps: false,
  });
  const frames = [target(), target()];
  const flow = target();
  // Only the velocity preview is enlarged. Keep simulation and packed heat point-sampled.
  if (mode === "flow") {
    flow.texture.minFilter = THREE.LinearFilter;
    flow.texture.magFilter = THREE.LinearFilter;
  }
  const heat = [target(), target()];
  const texel = new THREE.Vector2(1/width, 1/height);
  const pass = (fragmentShader: string, values: Record<string, unknown>) =>
    new THREE.ShaderMaterial({
      vertexShader, fragmentShader, depthTest: false, depthWrite: false,
      toneMapped: false, uniforms: Object.fromEntries(Object.entries(values).map(([k,v]) => [k,{value:v}])),
    });
  const capture = pass(captureShader,{cameraMap:texture,testPattern:0,offsetPixels:0,texel,useEdges:0,edgeGain:1.5});
  const optical = pass(flowShader,{currentFrame:frames[0].texture,previousFrame:frames[1].texture,texel,sensitivity:1.5,noiseFloor:0.006,valid:0});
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
  return {frames,flow,heat,capture,optical,temperature,draw,frameIndex:0,heatIndex:0,hasFrame:false,test:false,sequence:-1,capturedAt:-Infinity,lastFrameAt:-Infinity,frameInterval:1/30,
    input:undefined as FlowInput|undefined,edgeGain:-1,
    dispose:()=>{geometry.dispose();capture.dispose();optical.dispose();temperature.dispose();[...frames,flow,...heat].forEach(f=>f.dispose());}};
}

export function FilterMaterialVideoFlow({texture,resolution,mode,mirrorHorizontal,settings,light,onPipelineReport,onPipelineError}:Props){
  const {gl}=useThree();
  const display=useRef<THREE.ShaderMaterial>(null);
  const pipeline=useRef<ReturnType<typeof makePipeline>>();
  const reset=useRef(true);
  const lastReset=useRef(settings.resetRevision);
  const videoStamp=useRef<{sequence:number,at:number}|null>(null);
  const failed=useRef(false);
  const lastSimulation=useRef(-1);
  const stats=useRef({captures:0,comparisons:0,lastReport:0});
  const heatMode=mode!=="flow";
  // Uniform identity remains stable when Leva changes or the camera resizes.
  const displayUniforms=useMemo(()=>({flowTexel:{value:new THREE.Vector2()},map:{value:null as THREE.Texture|null},heatMode:{value:heatMode?1:0},debugView:{value:0},flowActive:{value:0},mirrorHorizontal:{value:0}}),[heatMode]);
  const bound=light?192:mode==="viscosity"?256:480;
  const factor=Math.min(1,bound/Math.max(...resolution));
  const width=Math.max(2,Math.round(resolution[0]*factor));
  const height=Math.max(2,Math.round(resolution[1]*factor));
  useEffect(()=>{
    const p=makePipeline(width,height,texture,mode);
    pipeline.current=p;
    reset.current=true;failed.current=false;lastSimulation.current=-1;
    stats.current={captures:0,comparisons:0,lastReport:0};
    const video=texture.image as HTMLVideoElement;
    videoStamp.current=null;
    let handle:number|undefined;
    let disposed=false;
    if(typeof video.requestVideoFrameCallback==="function"){
      const decoded:VideoFrameRequestCallback=()=>{
        if(disposed)return;
        videoStamp.current={sequence:(videoStamp.current?.sequence??0)+1,at:performance.now()};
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
    if(!p||!material||failed.current||gl.getContext().isContextLost()) return;
    const video=texture.image as HTMLVideoElement;
    const oldTarget=gl.getRenderTarget();
    const now=state.clock.elapsedTime;
    const stamp=videoStamp.current;
    // Camera timestamps may repeat. Count decoded frames and use a single
    // monotonic clock for intervals, even when callbacks stop and resume.
    const test=mode==="flow"&&!!settings.flowTest;
    const decoded=!test&&stamp&&performance.now()-stamp.at<250?stamp:null;
    const elapsed=now-p.capturedAt;
    const fresh=decoded?decoded.sequence!==p.sequence:elapsed>=1/30-0.001;
    const previousTick=lastSimulation.current;
    if(mode==="viscosity"||light){
      if(previousTick>=0&&now-previousTick<1/30-0.001)return;
    }
    lastSimulation.current=now;
    const flowInput=settings.flowInput??"luminance";
    const edgeGain=settings.edgeGain??1.5;
    const sourceChanged=p.test!==test||p.input!==flowInput||(flowInput==="edges"&&p.edgeGain!==edgeGain);
    const dt=Math.min(previousTick<0?delta:now-previousTick,0.05);
    if(lastReset.current!==settings.resetRevision){reset.current=true;lastReset.current=settings.resetRevision;}
    try {
      if((test||(video.readyState>=2&&!video.paused)) && (fresh||sourceChanged)){
        p.capture.uniforms.testPattern.value=test?1:0;
        p.capture.uniforms.offsetPixels.value=test?p.capture.uniforms.offsetPixels.value+1:0;
        // Never compare different preprocessing settings, or frames separated by a long stall.
        const valid=p.hasFrame&&!sourceChanged&&elapsed>0&&elapsed<0.35;
        const next=1-p.frameIndex;
        p.capture.uniforms.useEdges.value=flowInput==="edges"?1:0;
        p.capture.uniforms.edgeGain.value=edgeGain;
        if(!test)texture.needsUpdate=true;
        p.draw(gl,p.capture,p.frames[next]);
        stats.current.captures++;if(valid)stats.current.comparisons++;
        const u=p.optical.uniforms;
        u.currentFrame.value=p.frames[next].texture;
        u.previousFrame.value=valid?p.frames[p.frameIndex].texture:p.frames[next].texture;
        u.valid.value=valid?1:0;
        u.sensitivity.value=settings.sensitivity??1.5;u.noiseFloor.value=settings.noiseFloor??0.006;
        p.draw(gl,p.optical,p.flow);
        if(valid)p.frameInterval=THREE.MathUtils.clamp(elapsed,1/120,0.15);
        p.frameIndex=next;p.hasFrame=true;p.capturedAt=now;p.test=test;p.sequence=decoded?.sequence??-1;p.lastFrameAt=valid?now:-Infinity;
        p.input=flowInput;p.edgeGain=edgeGain;
      }
      const active=p.hasFrame&&now-p.lastFrameAt<0.25?1:0;
      if(heatMode){
        const u=p.temperature.uniforms;
        u.oldHeat.value=p.heat[p.heatIndex].texture;
        u.dt.value=dt;u.heating.value=settings.heating??2;
        u.cooling.value=settings.cooling??0.65;u.diffusion.value=settings.diffusion??3;
        u.activeFlow.value=active;
        u.advectionStrength.value=mode==="advection"||mode==="viscosity"?(settings.advectionStrength??2):0;
        if(mode==="viscosity"){
          // Avoid spreading an invalid Leva interval during a mode transition.
          const range=settings.meltRange;
          const a=Array.isArray(range)&&Number.isFinite(range[0])?range[0]:0.25;
          const b=Array.isArray(range)&&Number.isFinite(range[1])?range[1]:0.75;
          u.meltRange.value.set(a,b);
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
      }else{
        const view=Number(settings.flowView)||0;
        material.uniforms.debugView.value=view;
        material.uniforms.map.value=p.hasFrame?(view===1?p.frames[p.frameIndex]:p.flow).texture:null;
      }
      material.uniforms.flowTexel.value.set(1/width,1/height);
      material.uniforms.heatMode.value=heatMode?1:0;
      material.uniforms.flowActive.value=active;
      material.uniforms.mirrorHorizontal.value=mirrorHorizontal?1:0;
      if(now-stats.current.lastReport>=1){
        stats.current.lastReport=now;
        let sample="";
        if(settings.diagnostics&&p.hasFrame){
          // Only sample the flow buffer, once per second while diagnostics are open.
          const row=new Uint8Array(width*4);
          gl.readRenderTargetPixels(p.flow,0,Math.floor(height/2),width,1,row);
          let diff=0,mag=0;
          for(let i=0;i<row.length;i+=4){
            diff=Math.max(diff,row[i+3]);mag=Math.max(mag,row[i+2]);
          }
          sample=` · picos na linha central (0–255) Δ ${diff} · magnitude ${mag}`;
        }
        onPipelineReport(`${test?"Teste":decoded?"Câmera (callback)":"Câmera (temporizador)"} · ${width}×${height} · ${stats.current.captures} frames capturados · ${stats.current.comparisons} pares válidos · fluxo ${active?"ativo":"inativo"}${sample}`);
      }
    } catch(err) {
      failed.current=true;
      onPipelineError(err instanceof Error?err:new Error(String(err)));
    } finally {gl.setRenderTarget(oldTarget);}
  });
  return <shaderMaterial ref={display} vertexShader={`varying vec2 vUv; void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}`} fragmentShader={displayShader}
    uniforms={displayUniforms} side={THREE.DoubleSide} toneMapped={false}/>;
}
