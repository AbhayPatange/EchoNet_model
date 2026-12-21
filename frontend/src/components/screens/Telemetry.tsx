import { lazy, Suspense, useEffect, useRef, useState, useMemo } from "react";
import { Activity, MapPin, RotateCcw, X } from "lucide-react";
import { useReducedMotion } from "../../hooks/useReducedMotion";
import { landmarks, type Inspection } from "../3d/landmarks";
import { notify } from "../Feedback";
import { Action } from "./Action";

const Scene=lazy(()=>import("../3d/HeroScene").then(m=>({default:m.HeroScene})));
function trace(t:number){
  const x=t%1;
  const peak=(c:number,w:number)=>Math.exp(-(((x-c)/w)**2));
  return 33-4*peak(.055,.026)+6*peak(.13,.014)-28*peak(.155,.012)+11*peak(.18,.017)-8*peak(.42,.074);
}
const path=Array.from({length:481},(_,i)=>(i?"L":"M")+i/2+" "+trace(i/120).toFixed(2)).join("");
function Waveform({beat}:{beat:()=>number}) {
  const marker=useRef<SVGCircleElement>(null);
  const reduced=useReducedMotion();
  useEffect(()=>{
    let id=0;
    function draw(){
      const t=reduced ? 1.155 : beat()%4;
      marker.current?.setAttribute("cx",String(t*60));
      marker.current?.setAttribute("cy",String(trace(t)));
      if(!reduced)id=requestAnimationFrame(draw);
    }
    draw();
    return ()=>cancelAnimationFrame(id);
  },[beat,reduced]);
  return <svg className="ec-wave" viewBox="0 0 240 52" aria-hidden>
    <path d={path} fill="none" stroke="#b1ceee" strokeWidth="1.8"/>
    <circle r="4" fill="#ff4d6d" ref={marker}/>
  </svg>;
}

interface Props { introActive:boolean; pipeline:()=>void; validation:()=>void; offscreen?:boolean }
export function Telemetry({introActive,pipeline,validation,offscreen}:Props){
  const [mode,setMode]=useState<Inspection["mode"]>("Tissue");
  const [ef,setEf]=useState(58), [cut,setCut]=useState(0);
  const [pins,setPins]=useState(false),[focus,setFocus]=useState(-1),[home,setHome]=useState(0);
  const pulse=useRef(-5000);
  const bpm=Math.round(72+(58-ef)*2/3);
  const color=ef>=50?"#3ddc97":ef>=41?"#e8b84a":"#ff4d6d";
  const clock=useRef({start:performance.now(),offset:0,bpm});
  const beat=useMemo(()=>()=>{const c=clock.current;return c.offset+(performance.now()-c.start)*c.bpm/60000},[]);
  useEffect(()=>{clock.current={offset:beat(),start:performance.now(),bpm}},[bpm,beat]);
  function inspect(id:number){setFocus(id);setHome(h=>h+1)}
  function reset(){inspect(-1);setPins(false);setCut(0);notify("3D camera reset")}
  function fire(){pulse.current=performance.now();clock.current={offset:.11,start:performance.now(),bpm}}
  useEffect(()=>{if(introActive){setMode("Tissue");setFocus(-1);setPins(false);setCut(0);setEf(58)}},[introActive]);
  const mark=landmarks[focus];
  return <div className="ec-visual" data-no-swipe="true" style={{"--mint":color} as React.CSSProperties}>
    <div className="ec-model" onClick={fire}>
      <div className="ec-depth">
        <Suspense fallback={<div className="heart-loader"><img alt="Loading heart" src="/models/heart-preview.webp"/></div>}>
          <Scene offscreen={offscreen} introActive={introActive} settings={{mode,ef,bpm,color,cut,pins,focus,home,inspect,beat,pulse}}/>
        </Suspense>
      </div>
    </div>
    <div className="ec-panels" aria-label="Simulated telemetry">
      <div className="ec-panel"><Action run={validation} kind="ec-glass">
        <span className="ec-label">Demo LVEF <i/></span>
        <span className="ec-reading"><strong><b data-count={ef}>{ef}</b>%</strong></span>
        <span className="ec-track"><span style={{width:ef+"%"}}/></span>
        <span className="ec-normal">{ef>=50?"Preserved":ef>=41?"Mildly reduced":"Reduced"}</span>
      </Action></div>
      <div className="ec-panel"><Action run={pipeline} kind="ec-glass">
        <span className="ec-label">Demo confidence</span>
        <span className="ec-confidence"><strong><b data-count="94.2">94.2</b>%</strong></span>
        <span>R3D-18</span>
      </Action></div>
      <div className="ec-panel"><div className="ec-glass ec-monitor">
        <span className="ec-label">Lead II · Demo</span>
        <strong>{bpm} BPM</strong><Waveform beat={beat}/>
      </div></div>
      <div className="ec-panel"><Action run={pipeline} kind="ec-glass">
        <span className="ec-label">Demo motion</span>
        <strong>{(9.5*(1-.68*(58-ef)/30)).toFixed(1)}%</strong>
        <span>Axial shortening</span>
      </Action></div>
    </div>
    {mark && <aside className="landmark" role="status"><button aria-label="Close landmark" onClick={()=>inspect(-1)}><X size={16}/></button>
      <b>{focus+1} · {mark.name}</b><p>{mark.note}</p><small>Illustrative location</small></aside>}
    {cut>0 && <span className="cut-note">Illustrative LV cavity · {cut}% cut</span>}
    <div className="heart-dock" aria-label="Heart simulation">
      <div>{(["Tissue","Neural","Crystal","Flow"] as const).map(m=>
        <button key={m} aria-pressed={mode===m} onClick={()=>setMode(m)}>{m}</button>)}
        <button title="Anatomical landmarks" aria-label="Anatomical landmarks" aria-pressed={pins}
          onClick={()=>{setPins(!pins);inspect(-1);setCut(0)}}><MapPin size={16}/></button>
        <button title="Systolic pulse" aria-label="Systolic pulse" onClick={fire}><Activity size={17}/></button>
        <button title="Reset orbit" aria-label="Reset orbit" onClick={reset}><RotateCcw size={16}/></button>
      </div>
      <div>
        <label>Simulate EF <output aria-hidden="true">{ef}%</output><input aria-label="Simulate EF" type="range" min="28" max="58" value={ef} onChange={e=>setEf(+e.target.value)}/></label>
        <label>Cut <output aria-hidden="true">{cut}%</output><input aria-label="Cross-section cut" type="range" value={cut} onChange={e=>{setCut(+e.target.value);if(pins){setPins(false);inspect(-1)}}}/></label>
      </div>
    </div>
  </div>;
}
