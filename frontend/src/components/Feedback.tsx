import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { useSurfaceHover } from "../hooks/useSurfaceHover";
import { useReducedMotion } from "../hooks/useReducedMotion";

export function notify(text:string){
  window.dispatchEvent(new CustomEvent("echo-toast",{detail:text}));
}

export function Feedback(){
  useSurfaceHover();
  const reduced = useReducedMotion();
  const [message,setMessage]=useState("");
  // Native scrolling avoids independent animation loops on hidden panels.
  useEffect(()=>{
    let timer=0;
    function show(e:Event){
      setMessage((e as CustomEvent<string>).detail);
      clearTimeout(timer);
      timer=window.setTimeout(()=>setMessage(""),2200);
    }
    window.addEventListener("echo-toast",show);
    return ()=>{clearTimeout(timer);window.removeEventListener("echo-toast",show)};
  },[]);
  useEffect(()=>{
    const controls='button:enabled,a[href],input:enabled,select:enabled,textarea:enabled,[tabindex="0"]';
    const active=()=>Array.from(document.querySelectorAll<HTMLElement>('[role="dialog"]')).pop();
    let dialog:HTMLElement|undefined;
    let previous:HTMLElement|null=null;
    function items(){
      return Array.from(dialog?.querySelectorAll<HTMLElement>(controls)??[]).filter(el=>el.getClientRects().length);
    }
    function sync(){
      const next=active();
      if(next===dialog)return;
      if(!dialog)previous=document.activeElement as HTMLElement;
      dialog=next;
      if(!dialog){previous?.focus({preventScroll:true});previous=null;return}
      if(!dialog.contains(document.activeElement))items()[0]?.focus({preventScroll:true});
    }
    function trap(e:KeyboardEvent){
      if(e.key!=="Tab"||!dialog)return;
      const list=items(), edge=e.shiftKey?0:list.length-1;
      if(!dialog.contains(document.activeElement)||document.activeElement===list[edge]){
        e.preventDefault();list[e.shiftKey?list.length-1:0]?.focus();
      }
    }
    const observer=new MutationObserver(records=>{
      if(records.some(record=>Array.from(record.addedNodes).concat(Array.from(record.removedNodes)).some(
        node=>node instanceof HTMLElement&&(node.matches('[role="dialog"]')||node.querySelector('[role="dialog"]'))
      )))sync();
    });
    observer.observe(document.body,{childList:true,subtree:true});
    document.addEventListener("keydown",trap,true);
    return ()=>{observer.disconnect();document.removeEventListener("keydown",trap,true)};
  },[]);
  return (
    <div role="status" aria-live="polite" className="echo-toast">
      <AnimatePresence mode="wait">
        {message && (
          <motion.button
            key={message}
            type="button"
            onClick={() => setMessage("")}
            initial={reduced ? { opacity: 1 } : { opacity: 0, y: 14, scale: 0.94 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={reduced ? { opacity: 0 } : { opacity: 0, y: 10, scale: 0.95 }}
            transition={reduced ? { duration: 0 } : { type: "spring", stiffness: 420, damping: 30 }}
          >
            {message} ×
          </motion.button>
        )}
      </AnimatePresence>
    </div>
  );
}
