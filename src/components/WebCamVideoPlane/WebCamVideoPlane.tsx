import { Suspense, useEffect, useState } from "react";
import { FlowSettings } from "../../materials/flowSettings";
import { VideoPlane } from "../VideoPlane/VideoPlane";

export const WebCamVideoPlane = ({ shader,mirrorHorizontal,onStatus,flowSettings }: { shader: string; mirrorHorizontal:boolean; onStatus:(status:string)=>void; flowSettings:FlowSettings }) => {
  const [userMedia, setUserMedia] = useState<MediaStream>();
  useEffect(() => {
    let cancelled=false;
    let active:MediaStream|undefined;
    if(!navigator.mediaDevices?.getUserMedia){
      onStatus("Câmera indisponível neste navegador. Abra o site em uma aba HTTPS.");
      return;
    }
    navigator.mediaDevices.getUserMedia({video:true,audio:false}).then(stream=>{
      if(cancelled){stream.getTracks().forEach(t=>t.stop());return;}
      active=stream;
      setUserMedia(stream);
      onStatus("");
    }).catch(err=>{
      if(!cancelled)onStatus(err.name==="NotAllowedError"?"Permita o acesso à câmera nas configurações do navegador.":"Não foi possível abrir a câmera.");
    });
    return ()=>{cancelled=true;active?.getTracks().forEach(t=>t.stop());};
  },[onStatus]);
  if(!userMedia||!userMedia.getVideoTracks().length)return null;
  return <Suspense fallback={null}><VideoPlane userMedia={userMedia} shader={shader} mirrorHorizontal={mirrorHorizontal} flowSettings={flowSettings}/></Suspense>;
};
