import { useEffect, useState } from "react";
import { useSurfaceHover } from "../hooks/useSurfaceHover";

export function notify(text:string){
  window.dispatchEvent(new CustomEvent("echo-toast",{detail:text}));
}

export function Feedback(){
  useSurfaceHover();
  const [message,setMessage]=useState("");
  useEffect(()=>{
    const reduced=matchMedia("(prefers-reduced-motion: reduce)");
    const instances=new Map<HTMLElement,{destroy:()=>void}>();
    let disposed=false;
    import("lenis").then(({default:Lenis})=>{
      if(disposed)return;
      function refresh(){
        instances.forEach((instance,el)=>{
          if(!el.isConnected||reduced.matches){instance.destroy();instances.delete(el)}
        });
        if(reduced.matches)return;
        document.querySelectorAll<HTMLElement>(".echo-start,.study-page,[data-workstation]").forEach(wrapper=>{
          const content=wrapper.querySelector<HTMLElement>(".ec-layout,.study-shell")??wrapper.firstElementChild;
          if(!(content instanceof HTMLElement)||instances.has(wrapper))return;
          instances.set(wrapper,new Lenis({wrapper,content,duration:1.15,syncTouch:true,autoRaf:true,
            prevent:el=>!!el.closest('canvas,input,select,.study-cases,.sample-picker,.cine-ribbon,[role="dialog"]')}));
        });
      }
      refresh();
      reduced.addEventListener("change",refresh);
      const observer=new MutationObserver(records=>{
        if(records.some(record=>Array.from(record.addedNodes).concat(Array.from(record.removedNodes)).some(
          node=>node instanceof HTMLElement && (node.matches(".echo-start,.study-page,[data-workstation]") || node.querySelector(".echo-start,.study-page,[data-workstation]"))
        )))refresh();
      });
      observer.observe(document.querySelector("main")!,{subtree:true,childList:true});
      cleanup=()=>{observer.disconnect();reduced.removeEventListener("change",refresh)};
    });
    let cleanup=()=>{};
    return ()=>{disposed=true;cleanup();instances.forEach(instance=>instance.destroy())};
  },[]);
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
  return <div role="status" aria-live="polite" className="echo-toast">{message && <button onClick={()=>setMessage("")}>{message} ×</button>}</div>;
}
