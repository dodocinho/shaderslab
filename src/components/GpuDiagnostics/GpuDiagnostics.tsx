import { useThree } from "@react-three/fiber";
import { useEffect, useState, type Dispatch, type SetStateAction } from "react";
import { WebGLRenderer } from "three";
import type { VideoReport } from "../WebCamVideoPlane/WebCamVideoPlane";

export type GpuReport = {
  status: "initializing" | "ready" | "lost" | "error";
  version?: string;
  renderer?: string;
  vendor?: string;
  shaderVersion?: string;
  maxTextureSize?: number;
  error?: string;
};
export const initialGpuReport: GpuReport = { status: "initializing" };

// Keep R3F's usual renderer options and capture the actual browser creation error.
// Do not create a second WebGL context or force driver/privacy settings.
export function createLabRenderer(canvas: HTMLCanvasElement | OffscreenCanvas) {
  let detail = "";
  const onCreationError = (event: Event) => {
    detail = (event as WebGLContextEvent).statusMessage || "";
  };
  canvas.addEventListener("webglcontextcreationerror", onCreationError);
  try {
    return new WebGLRenderer({ canvas, antialias: true, alpha: true,
      powerPreference: "high-performance", failIfMajorPerformanceCaveat: false });
  } catch (err) {
    throw new Error("Criação do contexto WebGL: " + (err instanceof Error ? err.message : String(err)) + (detail ? " · " + detail : ""));
  } finally {
    canvas.removeEventListener("webglcontextcreationerror", onCreationError);
  }
}

export function GpuMonitor({ report }: { report: Dispatch<SetStateAction<GpuReport>> }) {
  const gl = useThree(s => s.gl);
  useEffect(() => {
    const ctx = gl.getContext();
    function describe() {
      const ext = ctx.getExtension("WEBGL_debug_renderer_info");
      // Firefox privacy protection may mask the driver: never infer software rendering from an absent extension.
      report({
        status: ctx.isContextLost() ? "lost" : "ready",
        version: String(ctx.getParameter(ctx.VERSION)),
        shaderVersion: String(ctx.getParameter(ctx.SHADING_LANGUAGE_VERSION)),
        renderer: String(ctx.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : ctx.RENDERER)),
        vendor: String(ctx.getParameter(ext ? ext.UNMASKED_VENDOR_WEBGL : ctx.VENDOR)),
        maxTextureSize: Number(ctx.getParameter(ctx.MAX_TEXTURE_SIZE)),
      });
    }
    describe();
    const lost = (e: Event) => {
      e.preventDefault();
      report(old => ({ ...old, status:"lost", error:"O navegador perdeu o contexto WebGL. Aguarde a recuperação ou reinicie o render." }));
    };
    const restored = () => describe();
    const canvas = gl.domElement;
    canvas.addEventListener("webglcontextlost", lost);
    canvas.addEventListener("webglcontextrestored", restored);
    const previous = gl.debug.onShaderError;
    gl.debug.onShaderError = (context, program, vertex, fragment) => {
      const details = [context.getProgramInfoLog(program), context.getShaderInfoLog(vertex), context.getShaderInfoLog(fragment)].filter(Boolean).join("\n");
      console.error("Shaders Lab — GLSL:", details);
      report(old => ({ ...old, status:"error", error:"Compilação/link GLSL:\n" + (details || "O driver não forneceu detalhes.") }));
      previous?.(context, program, vertex, fragment);
    };
    return () => {
      canvas.removeEventListener("webglcontextlost", lost);
      canvas.removeEventListener("webglcontextrestored", restored);
      gl.debug.onShaderError = previous;
    };
  }, [gl, report]);
  return null;
}

const statusLabels = {initializing:"Inicializando",ready:"Contexto WebGL ativo",lost:"Contexto perdido",error:"Erro detectado"};
export function GpuDiagnostics({ report, shader, camera, video, pipeline, preview, setPreview, light, setLight, retry, open, setOpen }: {
  report: GpuReport; shader: string; camera: string; light: boolean; setLight:(v:boolean)=>void;
  video?:VideoReport; pipeline:string; preview:boolean; setPreview:(v:boolean)=>void;
  retry:()=>void; open:boolean; setOpen:(v:boolean)=>void;
}) {
  const [copyStatus,setCopyStatus]=useState("");
  const rows = [
    ["Estado",statusLabels[report.status]], ["Shader",preview?"Câmera sem efeito":shader], ["Câmera",camera||"Frames disponíveis"],
    ["Vídeo",video?`${video.width}×${video.height} · readyState ${video.readyState} · ${video.paused?"pausado":"reproduzindo"} · ${video.time.toFixed(1)}s · track ${video.track}`:undefined],
    ["Frames do vídeo",video?.frames?.toString()],["Pipeline",preview?undefined:pipeline],
    ["WebGL",report.version],["GLSL",report.shaderVersion],["Renderer",report.renderer],["Vendor",report.vendor],
    ["Textura máxima",report.maxTextureSize?.toString()],
    ["DPR",light?"1 (modo leve)":"Automático (até 2)"]
  ].filter((row):row is [string,string] => !!row[1]);
  async function copy() {
    const text=rows.map(([k,v])=>k+": "+v).join("\n")+(report.error?"\nErro: "+report.error:"");
    try { await navigator.clipboard.writeText(text); setCopyStatus("Copiado"); }
    catch { setCopyStatus("Selecione os dados e copie manualmente."); }
  }
  return <aside className="gpu-diagnostic">
    <button type="button" className="gpu-toggle" aria-expanded={open} onClick={()=>setOpen(!open)}>GPU</button>
    {open && <section className="gpu-panel" aria-label="Diagnóstico GPU">
      <header><strong>Diagnóstico GPU</strong><button type="button" onClick={()=>setOpen(false)} aria-label="Fechar diagnóstico">×</button></header>
      <dl>{rows.map(([key,value])=><div key={key}><dt>{key}</dt><dd>{value}</dd></div>)}</dl>
      {report.error&&<pre className="gpu-error">{report.error}</pre>}
      <label className="gpu-light"><input type="checkbox" checked={preview} onChange={e=>setPreview(e.target.checked)}/> Câmera sem efeito</label>
      <label className="gpu-light"><input type="checkbox" checked={light} onChange={e=>setLight(e.target.checked)}/> Modo leve (DPR 1 / simulação 192px)</label>
      <div className="gpu-actions"><button type="button" onClick={retry}>Reiniciar render</button><button type="button" onClick={copy}>Copiar diagnóstico</button></div>
      {copyStatus&&<small role="status">{copyStatus}</small>}
      <small>Dados locais. Um renderer mascarado não prova ausência de aceleração.</small>
    </section>}
  </aside>;
}
