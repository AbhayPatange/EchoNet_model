import { useSyncExternalStore } from "react";

// Listen across both React roots (DOM and Three) while the app is open.
const preference=window.matchMedia("(prefers-reduced-motion: reduce)");
function subscribe(update:()=>void){
  preference.addEventListener("change",update);
  return ()=>preference.removeEventListener("change",update);
}
export function useReducedMotion(){
  return useSyncExternalStore(subscribe,()=>preference.matches);
}
