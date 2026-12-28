import { useEffect, useState } from "react";
import { VideoTexture, SRGBColorSpace } from "three";
import { FlowSettings } from "../../materials/flowSettings";
import { VideoPlane } from "../VideoPlane/VideoPlane";

export type VideoReport = { width:number; height:number; readyState:number; time:number; paused:boolean; track:string; frames?:number };

export const WebCamVideoPlane = ({ shader,mirrorHorizontal,onStatus,flowSettings,onVideoReport,onPipelineReport,onPipelineError,light }: {
  shader:string; mirrorHorizontal:boolean; onStatus:(status:string)=>void; flowSettings:FlowSettings;
  onVideoReport:(info:VideoReport)=>void; onPipelineReport:(info:string)=>void; onPipelineError:(error:Error)=>void; light:boolean;
}) => {
  const [texture,setTexture]=useState<VideoTexture>();
  useEffect(()=>{
    let cancelled=false;
    let stream:MediaStream|undefined;
    let nextTexture:VideoTexture|undefined;
    let timer:number|undefined;
    let started=false;
    const video=document.createElement("video");
    // Set playback flags before attaching the stream. Keep the element rendered,
    // not display:none, so browsers may continue presenting camera frames.
    video.muted=true;video.defaultMuted=true;video.autoplay=true;video.playsInline=true;
    video.setAttribute("playsinline","");
    video.setAttribute("aria-hidden","true");
    Object.assign(video.style,{position:"fixed",bottom:"0",left:"0",width:"2px",height:"2px",opacity:"0.01",pointerEvents:"none",zIndex:"0"});
    document.body.appendChild(video);
    function update(){
      if(cancelled)return;
      const track=stream?.getVideoTracks()[0];
      const quality=video.getVideoPlaybackQuality?.();
      onVideoReport({width:video.videoWidth,height:video.videoHeight,readyState:video.readyState,time:video.currentTime,paused:video.paused,track:track?(track.muted?"muted":track.readyState):"—",frames:quality?.totalVideoFrames});
      if(video.readyState>=2&&video.videoWidth>0&&video.videoHeight>0&&!video.paused){
        if(!started){started=true;onStatus("");if(nextTexture)nextTexture.needsUpdate=true;}
      }
    }
    const onVideoError=()=>{if(!cancelled)onStatus("Erro de reprodução da câmera: "+(video.error?.message||video.error?.code||"desconhecido"));};
    const events=["loadedmetadata","loadeddata","canplay","playing","resize"];
    events.forEach(e=>video.addEventListener(e,update));
    video.addEventListener("error",onVideoError);
    if(!navigator.mediaDevices?.getUserMedia){
      onStatus("Câmera indisponível neste navegador. Abra o site em uma aba HTTPS.");
    }else navigator.mediaDevices.getUserMedia({video:true,audio:false}).then(active=>{
      if(cancelled){active.getTracks().forEach(t=>t.stop());return;}
      stream=active;
      onStatus("Aguardando frames da câmera…");
      video.srcObject=active;
      nextTexture=new VideoTexture(video);
      nextTexture.colorSpace=SRGBColorSpace;
      setTexture(nextTexture);
      video.play().catch(err=>{if(!cancelled)onStatus("Reprodução da câmera bloqueada: "+(err?.name||err));});
      const start=performance.now();
      timer=window.setInterval(()=>{
        update();
        if(!started&&performance.now()-start>6000)onStatus("Câmera autorizada, mas nenhum frame disponível. Tente reiniciar.");
      },1000);
      update();
    }).catch(err=>{
      if(!cancelled)onStatus(err.name==="NotAllowedError"?"Permita o acesso à câmera nas configurações do navegador.":"Não foi possível abrir a câmera: "+err.name);
    });
    return ()=>{
      cancelled=true;
      if(timer!==undefined)window.clearInterval(timer);
      events.forEach(e=>video.removeEventListener(e,update));
      video.removeEventListener("error",onVideoError);
      video.pause();video.srcObject=null;video.remove();
      stream?.getTracks().forEach(t=>t.stop());
      nextTexture?.dispose();
    };
  },[onStatus,onVideoReport]);
  if(!texture)return null;
  return <VideoPlane texture={texture} shader={shader} mirrorHorizontal={mirrorHorizontal} flowSettings={flowSettings} onPipelineReport={onPipelineReport} onPipelineError={onPipelineError} light={light}/>;
};
