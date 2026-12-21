import React, { useEffect, useState } from "react";
import { Check, CircleAlert, Pause, ArrowRight } from "lucide-react";
import { runClinicalInference, type ClinicalPresetId, type StudyResult } from "../../lib/api";

interface ProcessingScreenProps {
  presetId: ClinicalPresetId;
  fileName: string;
  uploadedFile?: File | null;
  backendSampleName?: string | null;
  onInferenceFinished: (result: StudyResult) => void;
  onBack: () => void;
}

export function ProcessingScreen({ presetId, fileName, uploadedFile, backendSampleName,
  onInferenceFinished, onBack }: ProcessingScreenProps) {
  const [error, setError] = useState("");
  const [hold,setHold]=useState(false);
  const [elapsed,setElapsed]=useState(0);
  const [result,setResult]=useState<StudyResult>();
  const [sent,setSent]=useState(false);
  useEffect(()=>{
    if(!result||hold)return;
    const id=setTimeout(()=>onInferenceFinished(result),1150);
    return ()=>clearTimeout(id);
  },[result,hold,onInferenceFinished]);
  useEffect(() => {
    const start=performance.now();
    const timer=setInterval(()=>setElapsed(Math.round(performance.now()-start)),62);
    const controller = new AbortController();
    const { signal } = controller;
    // Defer dispatch until the component has survived the StrictMode mount check.
    const task = window.setTimeout(async () => {
      if (!uploadedFile && !backendSampleName) {
        setError("Select a study before starting inference.");
        return;
      }
      try {
        setSent(true);
        const result = await runClinicalInference(
          { file: uploadedFile, backendSampleName, presetId, signal }, () => {}
        );
        if (!signal.aborted) setResult(result);
      } catch (e) {
        if (!signal.aborted) setError(e instanceof Error ? e.message : "Inference failed.");
      } finally {
        clearInterval(timer);
        if(!signal.aborted)setElapsed(Math.round(performance.now()-start));
      }
    }, 0);
    return () => { clearInterval(timer); clearTimeout(task); controller.abort(); };
  }, [uploadedFile, backendSampleName, presetId, onInferenceFinished]);

  const progress=result?100:Math.floor(94*(1-Math.exp(-elapsed/1550)));
  const stage=result?4:sent?2:0;
  return <section className="inference-room">
    <div className="inference-grid">
      <div className="inference-meter">
        <svg viewBox="0 0 320 320" aria-hidden>
          <defs><linearGradient id="sweep"><stop stopColor="#4c8dff"/><stop offset=".55" stopColor="#8655ff"/><stop offset="1" stopColor="#3ddc97"/></linearGradient></defs>
          <circle cx="160" cy="160" r="149" stroke="#a2abcf77" strokeDasharray="1 5"/>
          <circle cx="160" cy="160" r="135" stroke="#ffffff14" strokeWidth="4"/>
          <circle cx="160" cy="160" r="135" transform="rotate(-90 160 160)" pathLength="100" stroke="url(#sweep)" strokeWidth="4" strokeLinecap="round" strokeDasharray={progress+" 100"}/>
          {[45,65,85,105,125,145,165].map(r=><path key={r} stroke="#7fd6ff30" d={`M${160-r*.66} ${72+r*.75}a${r} ${r} 0 0 0 ${1.32*r} 0`}/>)}
          <path className={result||error?"":"sector"} d="M160 72L160 237" stroke="#7fd6ff66"/>
        </svg>
        <div><strong>{error?"—":progress+"%"}</strong><span>{result?"Complete":error?"Stopped":"Estimated"}</span><small>{elapsed} ms</small></div>
      </div>
      <div className="inference-detail">
        <span>03 / Processing · R3D-18</span>
        <h1 aria-live="polite">{error?"Inference interrupted":result?"Report ready":"Running AI inference"}</h1>
        <p>{fileName}</p>
        {["Study selected","Request dispatched","Await model prediction","Prepare report"].map((label,i)=>
          <div className="inference-step" key={label} data-state={stage>i?"done":stage===i?"active":"pending"}>
            <i>{stage>i?<Check size={15}/>:i+1}</i>{label}
            {i===stage&&!error&&<progress aria-label="Estimated progress" value={progress} max={100}/>}
          </div>)}
        <div className="inference-log">
          <p>Input specification · [1, 3, 32, 112, 112]</p>
          {sent&&<p>00 ms · {uploadedFile?"Upload":"Reference"} request sent</p>}
          {result&&<p>{elapsed} ms · Response received · {result.device?.toUpperCase()} {result.inferenceMs!=null && "· inference "+result.inferenceMs+" ms"}</p>}
          {error&&<p role="alert"><CircleAlert size={16}/>{error}</p>}
        </div>
        {error?<button onClick={onBack}>Return to study</button>:result&&hold?
          <button onClick={()=>onInferenceFinished(result)}>Open report <ArrowRight size={16}/></button>:
          <button aria-pressed={hold} onClick={()=>setHold(!hold)}><Pause size={15}/>{hold?"Resume automatic navigation":"Hold / Inspect logs"}</button>}
      </div>
    </div>
  </section>;
}
