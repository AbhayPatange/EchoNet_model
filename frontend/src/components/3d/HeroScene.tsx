import React, { Component, Suspense, useLayoutEffect, useRef, useState } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import { OrbitControls, PerformanceMonitor } from "@react-three/drei";
import type { OrbitControls as Controls } from "three-stdlib";

import WebGL from "three/examples/jsm/capabilities/WebGL.js";
import gsap from "gsap";
import { useReducedMotion } from "../../hooks/useReducedMotion";
import { landmarks, type Inspection } from "./landmarks";
import { ParticleHeart } from "./ParticleHeart";

interface HeroSceneProps {
  offscreen?: boolean;
  progress?: number;
  introActive?: boolean;
  showControls?: boolean;
  settings?: Inspection;
}

function Poster() {
  return <img className="absolute inset-0 h-full w-full object-contain" src="/models/heart-preview.webp" alt="Anatomical heart, anterior view" />;
}

class CanvasErrorBoundary extends Component<React.PropsWithChildren, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() { return this.state.failed ? <Poster /> : this.props.children; }
}

const defaults:Inspection={mode:"Tissue",cut:0,ef:58,bpm:72,color:"#3ddc97",pins:false,focus:-1,home:0,
  inspect:()=>{},beat:()=>performance.now()*.0012,pulse:{current:-5000}};
// A positive render priority skips the GPU draw while beat and rotation still advance.
function SkipOffscreenDraw() {
  useFrame(() => {}, 1);
  return null;
}

export function HeroScene({ introActive, settings=defaults, offscreen }: HeroSceneProps) {
  const [canRender] = useState(() => WebGL.isWebGL2Available());
  const reset = useRef(false);
  const controls = useRef<Controls>(null);
  const [ready, setReady] = useState(false);
  const [dpr, setDpr] = useState(Math.min(window.devicePixelRatio, window.innerWidth < 700 ? 1.25 : 1.6));

  const pause = useRef(0);
  useLayoutEffect(() => {
    if (introActive) {
      controls.current?.reset();
      pause.current = 0;
    }
  }, [introActive]);

  const reduced=useReducedMotion();
  useLayoutEffect(()=>{
    const orbit=controls.current;
    if(!orbit || !ready) return;
    const mark=landmarks[settings.focus];
    const [x,y,z]=mark?.at ?? [0,0,0];
    reset.current=true;
    pause.current=performance.now()+1600;
    const tl=gsap.timeline({defaults:{duration:reduced?0:.9,ease:"power3.inOut"}});
    tl.to(orbit.target,{x,y,z},0).to(orbit.object.position,{x,y,z:z+(mark?2.65:4.7)},0);
    return ()=>{tl.kill()};
  },[settings.home,settings.focus,ready,reduced,settings.pins]);
  if (!canRender) return <Poster />;
  return (
    <div data-no-swipe="true" className="relative h-full w-full cursor-grab active:cursor-grabbing"
      role="group" aria-label="Simulated anatomical heart. Drag to rotate, double click to reset."
      onDoubleClick={() => {
        settings.inspect(-1);
        reset.current = true;
        pause.current = performance.now() + 1600;
      }}>
      <CanvasErrorBoundary>
        {!ready && <div className="heart-loader" role="status" aria-label="Preparing 3D anatomy"><Poster />
          <svg viewBox="0 0 160 220" fill="none" aria-hidden>
            {Array.from({length:10},(_,i)=><path key={i} transform={`translate(80 0) scale(${1-i*.094} 1) translate(-80 0)`}
              d="M98 207C71 200 15 152 16 99Q17 65 48 53L43 22L55 19L66 47Q74 23 86 26L87 10H97L97 28Q125 35 122 59L150 66L146 79L125 75Q153 161 98 207Z"/>)}
          </svg></div>}
        <Canvas onCreated={({gl})=>{gl.localClippingEnabled=true}} resize={{ offsetSize: true }} camera={{ position: [0, 0, 4.7], fov: 28 }} dpr={dpr}
          gl={{ antialias: true, alpha: true, powerPreference: "high-performance" }}
          fallback={<Poster />}>
          {offscreen && <SkipOffscreenDraw />}
          <hemisphereLight args={["#fff1e9", "#978799", 1.1]} />
          <directionalLight position={[-3, 5, 4]} intensity={2.25} color="#ffede1" />
          <directionalLight position={[0, -3, 4]} intensity={1.3} color="#ffdbcd" />
          <directionalLight position={[4, 1, 2]} intensity={1.2} color="#c5dcff" />
          <directionalLight position={[3, 3, -3]} intensity={3.2} color="#a1dfff" />
          <directionalLight position={[-4, -1, -2]} intensity={2.2} color="#ffa294" />
          <Suspense fallback={null}>
            <ParticleHeart introActive={introActive} pause={pause} reset={reset} settings={settings} onReady={setReady} />
          </Suspense>
          <OrbitControls ref={controls} makeDefault enableDamping dampingFactor={0.075}
            enabled={!introActive} enablePan={false} rotateSpeed={0.55}
            enableZoom minDistance={2.5} maxDistance={5.8} minPolarAngle={1.1} maxPolarAngle={2.04}
            onStart={() => { pause.current = Infinity; }}
            onEnd={() => { pause.current = performance.now() + 1600; }} />
          <PerformanceMonitor bounds={() => [32, 55]} onDecline={() => setDpr(d => Math.max(1, d - 0.25))}
            onIncline={() => setDpr(d => Math.min(window.devicePixelRatio, 1.5, d + 0.15))} />
        </Canvas>
      </CanvasErrorBoundary>
    </div>
  );
}
