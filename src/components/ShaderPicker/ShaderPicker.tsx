import { useEffect, useRef, useState } from "react";

export const shaderOptions = {
  "Advecção":"advection", "Optical Flow":"flow", Contorno:"edge", "Mapa de calor":"heat",
  Viscosidade:"viscosity", "Fade / Trail":"trail", "Chroma Key":"chroma",
} as const;
export type ShaderId = typeof shaderOptions[keyof typeof shaderOptions];
type Entry = {id:ShaderId; label:string; icon:JSX.Element};
const primary: Entry[] = [
  {id:"advection",label:"Advecção",icon:<><path d="M3 6c4-5 9 5 13 0s4-1 5 0M3 12c5-5 8 5 13 0s4-1 5 0M3 18c6-5 9 5 13 0s4-1 5 0"/><path d="m18 9 3 3-3 3"/></>},
  {id:"flow",label:"Optical Flow",icon:<><path d="M3 6h12m-3-3 3 3-3 3M7 12h14m-3-3 3 3-3 3M3 18h12m-3-3 3 3-3 3"/></>},
  {id:"edge",label:"Contorno",icon:<><path d="M7 3H3v4m14-4h4v4M3 17v4h4m14-4v4h-4"/><path d="m6 15 4-7 4 7 4-3"/></>},
  {id:"heat",label:"Mapa de calor",icon:<><path d="M12 22c-5 0-8-4-7-8 0-3 3-5 4-8 1 2 2 3 2 5 2-2 4-5 4-9 4 4 6 8 5 13-1 4-4 7-8 7Z"/><path d="M12 22c-3-2-3-5 0-8 3 3 4 6 0 8"/></>},
];
const extra: Entry[] = [
  {id:"viscosity",label:"Viscosidade",icon:<><path d="M12 2c2 4 7 9 7 13a7 7 0 0 1-14 0c0-4 5-9 7-13Z"/><path d="M8 16c0 2 1 3 3 3m-1-7 2 2 3-3"/></>},
  {id:"trail",label:"Fade",icon:<><circle cx="7" cy="12" r="3" opacity=".35"/><circle cx="12" cy="12" r="4" opacity=".65"/><circle cx="17" cy="12" r="5"/></>},
  {id:"chroma",label:"Chroma Key",icon:<><rect x="3" y="3" width="18" height="18" rx="3"/><path d="M4 15l5-5 4 4 3-3 5 5"/><circle cx="16" cy="8" r="1"/></>},
];

export function ShaderPicker({shader,onSelect}:{shader:ShaderId;onSelect:(id:ShaderId)=>void}){
  const [open,setOpen] = useState(false);
  const picker = useRef<HTMLElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const active = extra.find(item=>item.id===shader);

  useEffect(()=>{
    if(!open) return;
    const dismiss = (event:PointerEvent)=>{
      if(!picker.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown",dismiss,true);
    return ()=>document.removeEventListener("pointerdown",dismiss,true);
  },[open]);

  function option({id,label,icon}:Entry){
    return <button key={id} type="button" title={label} aria-pressed={shader===id}
      className={shader===id?"shader-option selected":"shader-option"} onClick={()=>{
        if(extra.some(item=>item.id===id)) trigger.current?.focus({preventScroll:true});
        setOpen(false);
        onSelect(id);
      }}>
      <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round">{icon}</svg>
      <span>{label}</span>
    </button>;
  }

  return <nav ref={picker} className="shader-picker" aria-label="Shaders disponíveis"
    onBlur={event=>{if(event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) setOpen(false)}}
    onKeyDown={event=>{
      if(open && event.key==="Escape"){
        event.stopPropagation();
        setOpen(false);
        trigger.current?.focus();
      }
    }}>
    {primary.map(option)}
    <button ref={trigger} type="button" className={active?"shader-option selected":"shader-option"}
      aria-expanded={open} aria-controls="shader-extras"
      aria-label={active?"Mais efeitos, selecionado: "+active.label:"Mais efeitos"}
      onClick={()=>setOpen(value=>!value)}>
      <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
        <path d="M4 12h16"/>{!open && <path d="M12 4v16"/>}
      </svg>
      <span>Mais</span>
    </button>
    <div id="shader-extras" className="shader-extras" hidden={!open}>
      {extra.map(option)}
    </div>
  </nav>;
}
