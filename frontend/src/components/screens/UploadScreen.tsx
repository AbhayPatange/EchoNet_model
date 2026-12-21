import React, { useLayoutEffect, useEffect, useRef, useState } from "react";
import { motion } from "motion/react";
import { useReducedMotion } from "../../hooks/useReducedMotion";
import { UploadCloud, ArrowRight, CircleCheck, CircleAlert, ClipboardCheck, Cpu, FileVideo, Film, FolderOpen, Frame, HardDrive, Layers, LoaderCircle, Repeat, Info } from "lucide-react";
import { fetchBackendSamples, type ClinicalPresetId } from "../../lib/api";
import { StudyViewer, type Preview } from "./StudyViewer";
import { Action } from "./Action";
import "./study.css";

interface UploadScreenProps {
  leaving: boolean;
  onProceedToProcessing: (id: ClinicalPresetId, name: string, file: File | null, sample: string | null) => void;
}

// FileList.csv labels, rounded to the original reference precision.
const cases = [
  { id:"normal", name:"Normal Systolic Function", ef:"58.0", file:"0X58FDB3BA0B623121.avi", color:"#70edbb" },
  { id:"borderline", name:"Mildly Reduced Function", ef:"44.2", file:"0X54DB8759A3F32BB7.avi", color:"#ffce79" },
  { id:"reduced", name:"Severely Depressed Function", ef:"28.4", file:"0X75AF130134AADF00.avi", color:"#ff93ae" },
] as const;
const formats = ".mp4,.avi,.mov,.mkv,.webm,.png,.jpg,.jpeg,.bmp,.webp,.tiff,.dcm";
const bytes = (n:number) => n >= 1048576 ? (n/1048576).toFixed(2)+" MB" : (n/1024).toFixed(1)+" KB";
const unavailable = "Preview unavailable. Check the local server and dataset, then retry.";

async function samplePreview(name:string, signal:AbortSignal):Promise<Preview> {
  const res = await fetch("/api/preview?filename="+encodeURIComponent(name), {signal});
  if (!res.ok) throw new Error(unavailable);
  return res.json();
}

// Only the three fixed dataset references are shared between visits.
// Patient uploads never enter this cache. Failed requests remain retryable.
const references = new Map<string, Promise<Preview>>();
function referencePreview(name: string) {
  const existing = references.get(name);
  if (existing) return existing;
  const request = samplePreview(name, AbortSignal.timeout(30000)).catch(error => {
    references.delete(name);
    throw error;
  });
  references.set(name, request);
  return request;
}

export function warmReferenceStudies() {
  for (const item of cases) void referencePreview(item.file).catch(() => {});
}

function Signal({frames,trend=false}:{frames:string[];trend?:boolean}){
  const [values,setValues]=useState<number[]>([]);
  useEffect(()=>{
    let cancelled=false;
    const canvas=document.createElement("canvas");
    canvas.width=canvas.height=48;
    const ctx=canvas.getContext("2d",{willReadFrequently:true});
    if(!ctx)return;
    const bins=Array(24).fill(0),means:number[]=[];
    (async()=>{
      for(const src of frames){
        const img=new Image();img.src=src;
        await img.decode();
        if(cancelled)return;
        ctx.drawImage(img,0,0,48,48);
        const pixels=ctx.getImageData(0,0,48,48).data;
        let total=0;
        for(let i=0;i<pixels.length;i+=4){
          const value=pixels[i+1];total+=value;
          if(value>4)bins[Math.floor(value*24/256)]++;
        }
        means.push(total/2304);
      }
      if(!cancelled)setValues(trend?means:bins.map(n=>Math.sqrt(n)));
    })().catch(()=>{if(!cancelled)setValues([])});
    return ()=>{cancelled=true};
  },[frames,trend]);
  const min=trend?Math.min(...values):0,span=Math.max(1,Math.max(...values)-min);
  return <svg role="img" aria-label={trend?"Frame brightness over time":"Brightness distribution"} className="signal" viewBox="0 0 96 28">
    {trend?<polyline fill="none" stroke="currentColor" strokeWidth="1.6"
      points={values.map((v,i)=>[i*95/Math.max(1,values.length-1),25-(v-min)*22/span].join(",")).join(" ")}/>:
      values.map((v,i)=><rect fill="currentColor" key={i} x={4*i} width="3" y={27-v*25/span} height={v*25/span}/>)}
  </svg>;
}

// Capture exactly what is visible, including a partially completed slide when
// another case is selected quickly. Only one live viewer owns the cine clock.
function captureCine(screen:HTMLElement){
  const frame=document.createElement("canvas");
  const ratio=Math.min(window.devicePixelRatio,2);
  frame.width=Math.round(screen.clientWidth*ratio);
  frame.height=Math.round(screen.clientHeight*ratio);
  const ctx=frame.getContext("2d");
  if(!ctx || !frame.width || !frame.height)return;
  ctx.fillStyle="#040409";
  ctx.fillRect(0,0,frame.width,frame.height);
  const bounds=screen.getBoundingClientRect();
  const video=screen.querySelector("video");
  const current=video && video.readyState>=2 && video.style.opacity==="1"
    ? video : screen.querySelector("img");
  const previous=screen.querySelector("canvas");
  for(const layer of [previous,current]){
    if(!layer)continue;
    const w=layer instanceof HTMLVideoElement?layer.videoWidth:layer instanceof HTMLImageElement?layer.naturalWidth:layer.width;
    const h=layer instanceof HTMLVideoElement?layer.videoHeight:layer instanceof HTMLImageElement?layer.naturalHeight:layer.height;
    if(!w||!h)continue;
    const scale=Math.min(frame.width/w,frame.height/h);
    const x=(layer.getBoundingClientRect().left-bounds.left-screen.clientLeft)*ratio;
    ctx.drawImage(layer,x+(frame.width-w*scale)/2,(frame.height-h*scale)/2,w*scale,h*scale);
  }
  frame.className="cine-plane";
  frame.setAttribute("aria-hidden","true");
  return frame;
}

export function UploadScreen({onProceedToProcessing,leaving}:UploadScreenProps) {
  const input = useRef<HTMLInputElement>(null);
  const pending = useRef<XMLHttpRequest | null>(null);
  const [source,setSource] = useState<File|string|null>(null);
  const [browse,setBrowse]=useState(false);
  const [samples,setSamples] = useState<string[]>([]);
  const [previews,setPreviews] = useState<Record<string,Preview>>({});
  const [failed,setFailed] = useState<string[]>([]);
  const [uploaded,setUploaded] = useState<Preview>();
  const [error,setError] = useState("");
  const [progress,setProgress] = useState<number>();
  const [dragging,setDragging] = useState(false);
  const [retry,setRetry] = useState(0);
  const reduced = useReducedMotion();
  const file = typeof source === "string" ? null : source;
  const name = typeof source === "string" ? source : source?.name ?? "";
  const preset = cases.find(item => item.file === source);
  const data = source === null ? undefined : file ? uploaded : previews[name];
  const problem = error || (!file && failed.includes(name) ? unavailable : "");
  const busy = !!source && !problem && !data;
  const [shown,setShown] = useState<Preview>();
  const [slide,setSlide]=useState<{frame:HTMLCanvasElement;direction:number}>();
  const [queuedCase,setQueuedCase]=useState<string>();
  // Keep the staged study available to the right column while choosing its replacement.
  const [replacement,setReplacement] = useState<"closing"|"waiting"|null>(null);
  const closing = replacement==="closing";
  const preview = replacement==="waiting" ? undefined : data;
  const opening = !!preview && (shown !== preview || !!slide) && !reduced;
  const transitioning = opening || closing;
  const canRun = !replacement && !opening && !queuedCase;
  const ready = !!data?.eligible && data.model && !problem;
  const status = problem ? "Study unavailable" : progress != null && progress < 100 ? `Uploading ${progress}%` : "Preparing preview…";

  useEffect(() => {
    const controller = new AbortController();
    fetchBackendSamples().then(items => {if (!controller.signal.aborted) setSamples(items);});
    cases.forEach(({file}) => {
      referencePreview(file).then(result => {
        if (!controller.signal.aborted) setPreviews(prev => ({...prev,[file]:result}));
      }).catch(() => {if (!controller.signal.aborted) setFailed(prev => [...prev,file]);});
    });
    return () => controller.abort();
  },[retry]);

  useEffect(() => {
    if (typeof source !== "string" || preset) return;
    const controller = new AbortController();
    samplePreview(source,controller.signal).then(result => {
      if (!controller.signal.aborted) setPreviews(prev => ({...prev,[source]:result}));
    }).catch(() => {if (!controller.signal.aborted) setFailed(prev => [...prev,source]);});
    return () => controller.abort();
  },[source,preset,retry]);

  useEffect(() => () => pending.current?.abort(),[]);
  function runInference() {
    if (leaving || !ready || !canRun || grid.current?.closest("[inert]")) return;
    onProceedToProcessing(preset?.id ?? "normal",name,file,file ? null : name);
  }

  const select = (next:string|File) => {
    if (leaving) return;
    setQueuedCase(undefined);
    setBrowse(false);
    const from=cases.findIndex(item=>item.file===source);
    const to=cases.findIndex(item=>item.file===next);
    if(from>=0 && to>=0 && preview && !replacement && typeof next==="string"){
      if(next===source)return;
      // Keep the current loop visible if the reference is still being decoded.
      if(!previews[next]&&!failed.includes(next)){
        setQueuedCase(next);
        return;
      }
      const screen=grid.current?.querySelector<HTMLElement>(".cine-screen");
      const frame=screen && !reduced && previews[next] ? captureCine(screen) : undefined;
      setSlide(frame?{frame,direction:Math.sign(to-from)}:undefined);
    }else setSlide(undefined);
    setReplacement(null);
    pending.current?.abort();
    if (typeof next === "string" && failed.includes(next)) {
      setFailed(prev => prev.filter(item => item !== next));
      setRetry(n => n+1);
    }
    setProgress(undefined);setError("");setUploaded(undefined);setSource(next);
    if (typeof next === "string") return;
    if (!formats.split(",").some(ext => next.name.toLowerCase().endsWith(ext))) {
      setError("Unsupported type. Choose a supported video, image or .dcm file."); return;
    }
    if (!next.size || next.size > 50*1024*1024) {
      setError(next.size ? "Trim the study to 50 MB or less." : "Empty file. Choose a readable study.");return;
    }
    const request = new XMLHttpRequest();
    pending.current = request;
    request.open("POST","/api/preview");
    request.responseType="json";
    request.upload.onprogress = e => {if (e.lengthComputable) setProgress(Math.round(e.loaded/e.total*100));};
    request.onerror = () => setError("Server unreachable. Check the connection and retry.");
    request.onload = () => {
      if (request.status!==200 || !request.response?.frames?.length) {
        setError(request.response?.detail || unavailable);return;
      }
      setUploaded(request.response);
    };
    const body=new FormData();body.append("file",next);setProgress(0);request.send(body);
  };

  useEffect(()=>{
    const blocked=()=>leaving||grid.current?.closest("[inert]")||!!document.querySelector('[role="dialog"],.study-view.expanded,:fullscreen');
    function paste(e:ClipboardEvent){
      const f=e.clipboardData?.files[0];
      if(f&&f.type.startsWith("image/")&&!blocked()){e.preventDefault();select(f)}
    }
    function launch(e:KeyboardEvent){
      if(e.key==="Enter"&&!e.repeat&&ready&&canRun&&!blocked()&&e.target===document.body){e.preventDefault();runInference()}
    }
    window.addEventListener("paste",paste);window.addEventListener("keydown",launch);
    return ()=>{window.removeEventListener("paste",paste);window.removeEventListener("keydown",launch)};
  });
  const grid = useRef<HTMLDivElement>(null);

  useEffect(()=>{
    if(queuedCase && (previews[queuedCase] || failed.includes(queuedCase)))select(queuedCase);
  },[queuedCase,previews,failed]);

  const animateUpload = closing || (opening && !shown && !slide);
  const uploadVisible = !preview || animateUpload;

  useLayoutEffect(()=>{
    if(replacement==="waiting") grid.current?.querySelector<HTMLButtonElement>(".study-drop")?.focus({preventScroll:true});
  },[replacement]);

  // Keep the upload surface anchored to the bottom of its original grid area.
  // Start the cine clock only after the final thumbnail has settled.
  useLayoutEffect(()=>{
    function finish(){
      setSlide(undefined);
      setShown(closing ? undefined : preview);
      if(closing)setReplacement("waiting");
    }
    if(!preview || reduced){finish();return}
    if(!transitioning || !grid.current)return;
    const root=grid.current;
    const animations:Animation[]=[];
    const duration=animateUpload?1180:520;
    const easing="cubic-bezier(.38,0,.12,1)";
    function animate(target:string|HTMLElement,frames:Keyframe[],delay=0,length=duration,curve=easing){
      const el=typeof target==="string"?root.querySelector<HTMLElement>(target):target;
      // Mirror each start time as well as its keyframes, including the staggered tiles.
      if(el)animations.push(el.animate(frames,{
        duration:length,easing:curve,delay:closing?duration-delay-length:delay,
        direction:closing?"reverse":"normal",fill:"both"
      }));
    }
    if(slide && !closing){
      const screen=root.querySelector<HTMLElement>(".cine-screen");
      const incoming=screen?.querySelector("img");
      if(screen && incoming){
        const {frame,direction}=slide;
        screen.prepend(frame);
        const duration=740;
        const ease="cubic-bezier(.32,0,.12,1)";
        let cancelled=false;
        incoming.style.visibility="hidden";
        // Hold the outgoing frame until the incoming frame is paintable.
        incoming.decode().catch(()=>{}).then(()=>{
          if(cancelled)return;
          incoming.style.visibility="";
          animate(frame,[{translate:"0 0"},{translate:`${-100*direction}% 0`}],0,duration,ease);
          animate(incoming,[{translate:`${100*direction}% 0`},{translate:"0 0"}],0,duration,ease);
          // Slide within the clipped filmstrip so the center marker stays fixed.
          root.querySelectorAll<HTMLElement>(".cine-tile").forEach(tile=>{
            animate(tile,[
              {translate:`${direction*145}% 0`,opacity:0},
              {translate:"0 0",opacity:Number(tile.style.opacity)}
            ],50,duration-50,ease);
          });
          Promise.allSettled(animations.map(a=>a.finished)).then(()=>{if(!cancelled)finish()});
        });
        return ()=>{
          cancelled=true;
          incoming.style.visibility="";
          animations.forEach(a=>a.cancel());
          frame.remove();
        };
      }
    }
    if(animateUpload){
      const height=root.querySelector<HTMLElement>(".study-summary")!.offsetHeight;
      animate(".study-source",[
        {height:"100%",opacity:1},{height:height+"px",opacity:1,offset:.85},
        {height:height+"px",opacity:0}
      ]);
      animate(".study-drop",[
        {opacity:1,transform:"scale(1)"},
        {opacity:.85,transform:"scale(.78)",offset:.48},
        {opacity:0,transform:"scale(.52)"}
      ],0,800);
      animate(".study-file",[{opacity:1},{opacity:0}],0,260);
      animate(".sample-picker",[{opacity:1},{opacity:0}],0,330);
      animate(".study-summary",[{opacity:0},{opacity:1}],740,440);
    }
    animate(".study-view",[
      {opacity:0,clipPath:animateUpload?"inset(0 0 98% round 18px)":"inset(0 0 0 12% round 14px)"},
      {opacity:1,clipPath:"inset(0 0 0 0 round 0px)"}
    ],0,duration*.88);
    animate(".cine-screen",[
      {transform:"translateY(-14px) scale(.93)",opacity:0},
      {transform:"translateY(0) scale(1)",opacity:1}
    ],duration*.13,duration*.65);
    animate(".cine-controls",[{opacity:0,translate:"0 12px"},{opacity:1,translate:"0 0"}],duration*.6,duration*.4);
    animate(".cine-selection",[{opacity:0},{opacity:1}],duration*.76,duration*.24);
    const tiles=Array.from(root.querySelectorAll<HTMLElement>(".cine-tile"))
      .sort((a,b)=>a.getBoundingClientRect().left-b.getBoundingClientRect().left);
    tiles.forEach((tile,i)=>{
      animate(tile,[
        {translate:"115% 12%",opacity:0,scale:.82},
        {translate:"0 0",opacity:Number(tile.style.opacity),scale:1}
      ],duration*(.45+.23*i/Math.max(1,tiles.length-1)),duration*.31,"cubic-bezier(.16,1,.3,1)");
    });
    let cancelled=false;
    Promise.allSettled(animations.map(a=>a.finished)).then(()=>{
      if(!cancelled)finish();
    });
    return ()=>{cancelled=true;animations.forEach(a=>a.cancel())};
  },[preview,reduced,transitioning,closing,animateUpload,slide]);

  const controls = <>
          <button className={"study-drop"+(dragging?" dragging":"")} disabled={transitioning} onClick={()=>input.current?.click()}
            onDragOver={e=>{e.preventDefault();setDragging(true);}}
            onDragLeave={()=>setDragging(false)}
            onDrop={e=>{e.preventDefault();setDragging(false);const f=e.dataTransfer.files[0];if(f)select(f);}}>
              <span className="drop-symbol">{busy?<LoaderCircle className="motion-safe:animate-spin"/>:<UploadCloud/>}</span>
                <span className="drop-headline">{dragging?"Release to upload":busy?status:"Drop your echocardiogram here"}</span>
                <span className="drop-hint">{busy?name:"Choose a video to preview 32 frames in a continuous loop."}</span>
            <i className="reticles" aria-hidden/>
            <b><FolderOpen/>{busy?"Choose another file":"Browse files"}</b>
            <small>MP4 · AVI · MOV · MKV · WebM · Images · DCM · Up to 50 MB</small>
          </button>
          {(samples.length>0 || uploadVisible) && <div className="sample-picker" data-no-swipe="true">
            <button type="button" aria-expanded={browse} onClick={()=>setBrowse(!browse)}>Browse dataset samples <span>{browse?"−":"+"}</span></button>
            {browse&&<div role="group" aria-label="Dataset samples" onKeyDown={e=>{if(e.key==="Escape")setBrowse(false)}}>
              {[...new Set([...cases.map(c=>c.file),...samples])].map(sample=>{
                const ref=cases.find(c=>c.file===sample);
                return <button key={sample} aria-pressed={sample===source} onClick={()=>{select(sample);setBrowse(false)}}>
                  {sample} {ref&&<b>{ref.ef}%</b>}
                </button>
              })}
            </div>}
          </div>}
          {source && !data && <div className="study-file" key={name} aria-live="polite">
            <strong><FileVideo/>{name}</strong>
            {problem ? <span className="warn">{problem} <button onClick={()=>{
              if(file) select(file);else {references.clear();setFailed([]);setRetry(n=>n+1);}
            }}>Retry</button></span> : busy ? <><span>{status}</span><progress value={progress===100?undefined:progress} max="100"/></> :
            <span>{preset?"Reference study":file?"Uploaded file":"Dataset sample"} · {name.split(".").pop()?.toUpperCase()}</span>}
          </div>}
  </>;

  return <div className={"study-page pacs-scroll"+(leaving ? " sending" : "")}>
    <div className={"study-shell"+(uploadVisible?" upload-first":" has-preview")+(transitioning?" opening":"")+(replacement?" replacing":"")}>
      <div className="study-title">
        <h1>Prepare echocardiogram</h1>
        <p>Stage 02 · Apical four-chamber study</p>
      </div>
      <div className="study-cases" data-no-swipe="true" role="group" aria-label="Reference cases">
        <h2><Layers/>Reference Cases</h2>
        {cases.map(item => <motion.button type="button" key={item.id}
          aria-pressed={source===item.file} onClick={() => select(item.file)}
          whileTap={reduced ? undefined : {scale:0.975}} transition={{type:"spring",stiffness:320,damping:24}}
          onPointerMove={e => {
            if (reduced || e.pointerType !== "mouse") return;
            const r=e.currentTarget.getBoundingClientRect();
            e.currentTarget.style.rotate = "y "+((e.clientX-r.left)/r.width-0.5)*5+"deg";
          }} onPointerLeave={e => e.currentTarget.style.rotate=""}>
          {previews[item.file] ? <img alt="" src={previews[item.file].frames[9]} /> : <Film />}
          <i style={{background:item.color}}/>
          <span>{item.name}<small>Reference LVEF <b>{item.ef}%</b></small></span>
          <div className="case-spark">{previews[item.file]&&<Signal frames={previews[item.file].frames} trend/>}</div>
          {source===item.file&&<motion.div className="selection-mark" layoutId="study-selection"/>}
          <em/>
        </motion.button>)}
      </div>
      <div ref={grid} className="study-grid" data-active={busy}>
          <input ref={input} hidden type="file" accept={formats} onChange={e=>{
            const f=e.target.files?.[0];if(f) select(f);e.target.value="";
          }}/>
        {uploadVisible &&
        <section className="study-source" aria-busy={busy} data-no-swipe="true" aria-label="Upload study">
          <h2><Layers/>Upload study</h2>
          {controls}
        </section>}
        {preview && <div className="study-summary" data-no-swipe="true">
          <FileVideo/>
          <div><strong title={name}>{name}</strong><small>{file?"Uploaded study":preset?"Reference study":"Dataset sample"} · {bytes(preview.bytes)}</small></div>
          <button type="button" disabled={transitioning || leaving} onClick={()=>{setQueuedCase(undefined);setReplacement("closing")}}><FolderOpen/>Replace</button>
        </div>}
        {preview && <StudyViewer key={name + (file ? "-upload" : "-dataset")} data={preview} status={status} opening={transitioning}/>}
        <section className="study-checks">
          <h2><ClipboardCheck/>Study readiness</h2>
          <div className={"ready-badge"+(ready?" valid":"")} aria-live="polite">
            {!source?<Film/>:busy?<LoaderCircle/>:ready?<CircleCheck/>:<CircleAlert/>}
            {!source?"Awaiting study":busy?"Checking input":ready?"Input ready":"Input not ready"}
          </div>
          <dl>
            <div><dt><Film/>Frames</dt><dd>{data?.count??"—"}{data?.fps ? " · "+Number(data.fps.toFixed(1))+" FPS":""}</dd></div>
            <div><dt><Frame/>Dimensions</dt><dd>{data?`${data.width} × ${data.height}`:"—"}</dd></div>
            <div><dt><HardDrive/>File size</dt><dd>{data||file?bytes(data?.bytes??file!.size):"—"}</dd></div>
            <div><dt><Repeat/>Loop status</dt><dd>{!data?"—":data.still?"Still image":data.eligible?"Decoded":"Short loop"}</dd></div>
          </dl>
          <div className="study-model"><Cpu/>Model input <b>R3D-18</b></div>
          <p>{data ? `${data.required} frames · ${data.size} × ${data.size} pixels` : "32 frames · 112 × 112 pixels"}</p>
          {data && <ul key={name}>
            <li><CircleCheck/>Decoded <Signal frames={data.frames}/></li>
            <li>{data.eligible?<CircleCheck/>:<CircleAlert/>}{data.eligible?"32 distinct frame indices":"Choose a video with 32+ frames"}</li>
            <li>{data.model?<CircleCheck/>:<CircleAlert/>}{data.model?"Model file available":"Model file missing"}</li>
          </ul>}
          {!data && <ul className="pending-checks">
            <li><Film/>Supported video format</li>
            <li><Frame/>At least 32 frames</li>
            <li><Cpu/>Model availability</li>
          </ul>}
          <p>Technical checks only. Confirm the A4C view and image quality manually.</p>
        </section>
      </div>
      <footer>
        <small>Research prototype. Not for clinical diagnosis.</small>
        <span><Info/>{!source?"Upload a study or select a reference case.":preset?"Reference labels inform calibrated results.":ready?"Confirm A4C view and depth before inference.":"Review the input checks."}</span>
        <Action kind="study-run" disabled={!ready || leaving || !canRun} run={runInference}>
          {leaving?"Starting inference":"Run AI inference"} <kbd>Enter</kbd> <ArrowRight/>
        </Action>
      </footer>
    </div>
  </div>;
}
