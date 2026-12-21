import React, { useCallback, useLayoutEffect, useRef } from "react";
import gsap from "gsap";
import { FastForward } from "lucide-react";
import { useReducedMotion } from "../hooks/useReducedMotion";
import { Action } from "./screens/Action";

interface IntroOverlayProps {
  onComplete: () => void;
  onProgressUpdate: (progress: number) => void;
  forceShow?: boolean;
}

export const IntroOverlay: React.FC<IntroOverlayProps> = ({
  onComplete, onProgressUpdate, forceShow,
}) => {
  const reduced = useReducedMotion();
  const steps=useRef<HTMLDivElement>(null);
  const finished = useRef(false);
  const finish = useCallback(() => {
    if (finished.current) return;
    finished.current = true;
    sessionStorage.setItem("echonet_intro_seen", "true");
    onProgressUpdate(1);
    onComplete();
  }, [onComplete, onProgressUpdate]);

  useLayoutEffect(() => {
    finished.current = false;
    if (reduced || (!forceShow && sessionStorage.getItem("echonet_intro_seen"))) {
      finish();
      return;
    }
    // Replay from the command palette can arrive during the previous screen's exit.
    let frame = 0;
    let ctx: gsap.Context | undefined;
    let counts: HTMLElement[] = [];
    const start = () => {
      const root = document.querySelector<HTMLElement>(".echo-start");
      if (!root) { frame = requestAnimationFrame(start); return; }
      counts = Array.from(root.querySelectorAll<HTMLElement>("[data-count]"));
      ctx = gsap.context(() => {
        const tl = gsap.timeline({ defaults: { ease: "power3.out" }, onComplete: finish, onUpdate:()=>{
          const stage=Math.min(4,Math.floor(tl.progress()*5));
          Array.from(steps.current?.children??[]).forEach((el,i)=>el.toggleAttribute("data-active",i===stage));
        }});
        tl.from(".ec-atmosphere canvas", { opacity: 0, duration: 1.2 }, 0)
          .from(".ec-light", { opacity: 0, duration: 1.7 }, 0.2)
          .from(".ec-depth", { opacity: .18, scale: 0.82, y: 20, duration: 1.15 }, 0)
          .from(".ec-kicker", { autoAlpha: 0, x: -14, duration: 0.6 }, 1.1)
          .from("h1 span", { autoAlpha: 0, y: 25, rotationX: -40, stagger: 0.065, duration: 0.75 }, 1.25)
          .from("h2 span", { autoAlpha: 0, y: 10, stagger: 0.055, duration: 0.5 }, 1.95)
          .from(".ec-description", { autoAlpha: 0, duration: 0.4 }, 2.3)
          .from(".ec-description span", { autoAlpha: 0, y: 6, stagger: 0.029, duration: 0.4 }, 2.35)
          .from(".ec-metrics > div", { autoAlpha: 0, y: 16, stagger: 0.12, duration: 0.65 }, 3.18)
          .from(".heart-dock",{autoAlpha:0,y:12,duration:.55},4.8)
          .from(".ec-panel", { autoAlpha: 0, x: 18, stagger: 0.18, duration: 0.6 }, 4.05)
          .from(".ec-track span", { scaleX: 0, duration: 1.1 }, 4.36)
          .from(".ec-normal", { autoAlpha: 0, duration: 0.24 }, 5.52)
          .from(".ec-primary, .ec-links", { autoAlpha: 0, y: 14, stagger: 0.18, duration: 0.6 }, 5)
          .from(".ec-disclaimer span", { autoAlpha: 0, y: 5, duration: 0.4, stagger: 0.03 }, 5.32);
        counts.forEach((el, i) => {
          const value = i===0?58:Number(el.dataset.count);
          const counter = { n: 0 };
          el.textContent = "0";
          tl.to(counter, { n: value, duration: 1.18, onUpdate: () => {
            el.textContent = counter.n.toFixed(Number.isInteger(value) ? 0 : 1);
          } }, 4.16 + i * 0.18);
        });
      }, root);
    };
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") finish();
    };
    start();
    window.addEventListener("keydown", key);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("keydown", key);
      ctx?.revert();
      counts.forEach(el => { el.textContent = el.dataset.count!; });
    };
  }, [finish, forceShow, reduced]);

  return <div className="intro-veil" onPointerDown={e=>{
    const ring=document.createElement("span");
    ring.className="intro-wave";
    ring.style.left=e.clientX+"px";ring.style.top=e.clientY+"px";
    e.currentTarget.append(ring);
    ring.animate([{transform:"scale(.05)",opacity:1},{transform:"scale(1)",opacity:0}],680).onfinish=()=>ring.remove();
  }}>
    <div className="intro-steps" ref={steps}>
      {["Singularity","Dispersal","Attention","Vessel mesh","Systole"].map((name,i)=><span key={name}>0{i+1} {name}</span>)}
    </div>
    <div className="ec-skip">
    <Action run={finish}>Skip Intro <FastForward /></Action>
    </div>
  </div>;
};
