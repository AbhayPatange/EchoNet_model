import { useIsPresent } from "motion/react";
import React, { useRef } from "react";
import { Layers, Crosshair, Zap, Play, ChartNoAxesColumn, RotateCcw } from "lucide-react";
import { Action } from "./Action";
import { Telemetry } from "./Telemetry";
import { Atmosphere } from "./Atmosphere";
import "./start.css";

interface StartScreenProps {
  offscreen?: boolean;
  onStartAnalysis: () => void;
  onOpenPipeline: () => void;
  onOpenValidation: () => void;
  onReplayIntro?: () => void;
  introProgress?: number;
  introActive?: boolean;
}

function Words({ text }: { text: string }) {
  return <>{text.split(" ").map((word, i) =>
    <React.Fragment key={i}><span>{word}</span>{" "}</React.Fragment>)}</>;
}

export const StartScreen: React.FC<StartScreenProps> = ({
  onStartAnalysis, onOpenPipeline, onOpenValidation, onReplayIntro, introActive = false, offscreen,
}) => {
  const present = useIsPresent();
  const root = useRef<HTMLDivElement>(null);
  return <div className={present ? "echo-start" : "echo-start screen-out"} ref={root}>
    <Atmosphere />
    <div className="ec-layout">
      <div className="ec-copy">
        <div className="ec-kicker">Deep Learning Cardiac Biomechanics · VTU</div>
        <h1 aria-label="EchoNet-AI">{Array.from("EchoNet-AI", (letter, index) =>
          <span key={index} aria-hidden>{letter}</span>)}</h1>
        <h2><Words text="Automated ejection fraction estimation" /></h2>
        <p className="ec-description"><Words text="Review a four-chamber echocardiogram and estimate left ventricular ejection fraction from 32 frames. Explore the model’s attention and compare studies." /></p>
      </div>
      <div className="ec-actions">
        <div className="ec-metrics">
          {[
            { label: "Architecture", value: "R3D-18", Icon: Layers, run: onOpenPipeline },
            { label: "Test MAE", value: "4.84%", Icon: Crosshair, run: onOpenValidation },
            { label: "PACS Latency", value: "1.15s", Icon: Zap, run: onOpenPipeline },
          ].map(({ label, value, Icon, run }) => <div key={label}>
            <Action run={run} kind="ec-glass">
              <span className="ec-label"><Icon />{label}</span>
              <strong>{value}</strong>
            </Action>
          </div>)}
        </div>
        <div className="ec-primary">
          <Action kind="ec-analyze" run={onStartAnalysis}><Play fill="currentColor" />Analyze Echocardiogram</Action>
          <Action kind="ec-spec" run={onOpenPipeline}><Layers />Explore Architecture</Action>
        </div>
        <div className="ec-links">
          <Action run={onOpenValidation}><ChartNoAxesColumn />View Benchmarks</Action>
          {onReplayIntro && <><i /><Action run={() => {
            if (root.current) root.current.scrollTop = 0;
            onReplayIntro();
          }}><RotateCcw />Replay 3D Intro</Action></>}
          <i/><Action run={()=>window.dispatchEvent(new KeyboardEvent("keydown",{key:"k",ctrlKey:true}))}>⌘K Commands</Action>
        </div>
        <p className="ec-disclaimer"><Words text="Research prototype. Not a certified medical device. Not for clinical diagnosis." /></p>
      </div>
      <div className="ec-credit">
        <a href="https://sketchfab.com/3d-models/realistic-human-heart-3f8072336ce94d18b3d0d055a1ece089" target="_blank" rel="noreferrer">Heart by neshallads</a>
        {" · "}<a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer">CC BY 4.0</a>
      </div>
      <Telemetry offscreen={offscreen} introActive={introActive} pipeline={onOpenPipeline} validation={onOpenValidation} />
    </div>
  </div>;
};
