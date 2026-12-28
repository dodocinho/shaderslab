import { Canvas } from "@react-three/fiber";
import { button, Leva, useControls } from "leva";
import { Perf } from "r3f-perf";
import { Component, useState, type ReactNode } from "react";
import "./App.css";
import Camera from "./components/Camera/Camera";
import Controls from "./components/Controls/Controls";
import { ProjectInfo } from "./components/ProjectInfo/ProjectInfo";
import { WebCamVideoPlane, type VideoReport } from "./components/WebCamVideoPlane/WebCamVideoPlane";
import { ShaderPicker, shaderOptions, ShaderId } from "./components/ShaderPicker/ShaderPicker";
import { FlowInput, FlowSettings, isFlowMode } from "./materials/flowSettings";
import { createLabRenderer, GpuDiagnostics, GpuMonitor, initialGpuReport, type GpuReport } from "./components/GpuDiagnostics/GpuDiagnostics";

class CanvasBoundary extends Component<{children:ReactNode; onError:(error:Error)=>void},{failed:boolean}> {
  state={failed:false};
  static getDerivedStateFromError(){return {failed:true};}
  componentDidCatch(error:Error){this.props.onError(error);}
  render(){
    if(this.state.failed) return <div className="camera-status" role="alert">Falha na renderização. Abra o diagnóstico GPU para ver o erro do navegador.</div>;
    return this.props.children;
  }
}
function App() {
  const [{showDebug,shaderControl,mirrorHorizontal},set] = useControls(()=>({
    shaderControl:{value:"advection" as ShaderId,options:shaderOptions,label:"Shader"},
    mirrorHorizontal:{value:true,label:"Espelhamento horizontal"},
    showDebug:false,
  }));
  // The controls are mounted outside the rendering tree, independent of shader lifetime.
  const [resetRevision,setResetRevision]=useState(0);
  const optical=useControls("Optical Flow",{
    flowInput:{value:"edges" as FlowInput,options:{Contorno:"edges",Luminosidade:"luminance"},label:"Fonte"},
    edgeGain:{value:1.5,min:0.25,max:4,step:0.05,label:"Intensidade do contorno"},
    sensitivity:{value:1.5,min:0.1,max:5,step:0.1,label:"Sensibilidade"},
    noiseFloor:{value:0.015,min:0,max:0.12,step:0.001,label:"Filtro de ruído"},
  },{render:get=>isFlowMode(get("shaderControl"))});
  const thermal=useControls("Mapa de calor",{
    heating:{value:2,min:0,max:8,step:0.1,label:"Aquecer"},
    cooling:{value:0.65,min:0.05,max:3,step:0.05,label:"Resfriar"},
    diffusion:{value:3,min:0,max:7,step:0.1,label:"Difusão"},
    clear:button(()=>setResetRevision(v=>v+1)),
  },{render:get=>get("shaderControl")==="heat"||get("shaderControl")==="advection"||get("shaderControl")==="viscosity"});
  const advective=useControls("Advecção",{
    advectionStrength:{value:2,min:0,max:8,step:0.1,label:"Transporte"},
  },{render:get=>get("shaderControl")==="advection"||get("shaderControl")==="viscosity"});
  const viscous=useControls("Viscosidade térmica",{
    meltRange:{value:[0.25,0.75] as [number,number],min:0,max:1,step:0.01,label:"Fusão (T)",hint:"Temperaturas normalizadas de início e fim da fusão."},
    coldMobility:{value:0.05,min:0,max:1,step:0.01,label:"Mob. fria",hint:"Multiplicador de velocidade abaixo da faixa de fusão. Zero bloqueia a advecção em áreas frias."},
    hotMobility:{value:1,min:0,max:2,step:0.01,label:"Mob. quente",hint:"Multiplicador de velocidade acima da faixa de fusão. Um reproduz a advecção original."},
    mobilityExponent:{value:2,min:0.25,max:8,step:0.25,label:"Curva",hint:"Expoente da transição: valores altos retardam a mobilidade durante a fusão."},
  },{render:get=>get("shaderControl")==="viscosity"});
  const flowSettings:FlowSettings={...optical,...thermal,...advective,...viscous,flowInput:optical.flowInput==="luminance"?"luminance":"edges",resetRevision};
  const [cameraState,setCameraState]=useState("Aguardando acesso à câmera…");
  const [attempt,setAttempt]=useState(0);
  const [gpuReport,setGpuReport]=useState<GpuReport>(initialGpuReport);
  const [gpuOpen,setGpuOpen]=useState(false);
  const [light,setLight]=useState(false);
  const [cameraPreview,setCameraPreview]=useState(false);
  const [videoReport,setVideoReport]=useState<VideoReport>();
  const [pipelineReport,setPipelineReport]=useState("");
  function selectShader(id:ShaderId){setCameraPreview(false);setPipelineReport("");set({shaderControl:id});}
  function setPreview(value:boolean){setPipelineReport("");setCameraPreview(value);}
  const [renderRevision,setRenderRevision]=useState(0);
  function onRenderError(error:Error){
    setGpuReport(old=>({...old,status:"error",error:error.message}));
    setGpuOpen(true);
  }
  function restartRender(){
    setGpuReport(initialGpuReport);
    setVideoReport(undefined);setPipelineReport("");
    setCameraState("Aguardando acesso à câmera…");
    setRenderRevision(v=>v+1);
  }
  return <>
    <CanvasBoundary key={renderRevision} onError={onRenderError}><Canvas gl={createLabRenderer} dpr={light?1:[1,2]}>
      <GpuMonitor report={setGpuReport}/>
      <Camera/>
      <ambientLight intensity={0.5}/>
      <WebCamVideoPlane key={attempt} shader={cameraPreview?"camera":shaderControl} mirrorHorizontal={mirrorHorizontal} onStatus={setCameraState} flowSettings={flowSettings} onVideoReport={setVideoReport} onPipelineReport={setPipelineReport} onPipelineError={onRenderError} light={light}/>
      <Controls/>
      {showDebug && <Perf position="bottom-left"/>}
    </Canvas></CanvasBoundary>
    <ShaderPicker shader={shaderControl} onSelect={selectShader}/>
    {cameraState && <div role="status" className="camera-status camera-message">
      <span>{cameraState}</span>
      {!cameraState.startsWith("Aguardando")&&<button onClick={()=>{setCameraState("Aguardando acesso à câmera…");setAttempt(v=>v+1);}}>Tentar novamente</button>}
    </div>}
    <div className="shader-config"><Leva fill collapsed hideCopyButton/></div>
    <GpuDiagnostics report={gpuReport} shader={shaderControl} camera={cameraState} video={videoReport} pipeline={pipelineReport} preview={cameraPreview} setPreview={setPreview} light={light} setLight={setLight} retry={restartRender} open={gpuOpen} setOpen={setGpuOpen}/>
    <ProjectInfo title="shaderslab" gitHubUrl="https://github.com/dodocinho/shaderslab"/>
  </>;
}
export default App;
