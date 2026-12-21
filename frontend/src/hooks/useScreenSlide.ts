import { useLayoutEffect, useRef, useState } from "react";
import type { ScreenId } from "../components/Navbar";

const order: ScreenId[] = ["start", "upload", "dashboard"];

function useStepHighlight(reduced: boolean) {
  const highlightRef = useRef<HTMLSpanElement>(null);
  const previousLeft = useRef<number | null>(null);
  const navMotion = useRef<Animation | null>(null);
  const pillMotion = useRef<Animation | null>(null);
  const hovered = useRef<HTMLButtonElement | null>(null);

  function align(options?: KeyframeAnimationOptions, preview = false) {
    const pill = highlightRef.current;
    const nav = pill?.parentElement;
    if (!preview) {
      hovered.current?.removeAttribute("data-preview");
      hovered.current = null;
    }
    const tab = hovered.current ?? nav?.querySelector<HTMLButtonElement>('button[aria-current="step"]');
    if (!pill || !nav || !tab) return;
    const bounds = nav.getBoundingClientRect();
    const current = pill.getBoundingClientRect();
    const next = tab.getBoundingClientRect();
    const left = bounds.left + nav.clientLeft;
    const from = { translate: `${current.left - left}px`, width: `${current.width}px` };
    const to = { translate: `${next.left - left}px`, width: `${next.width}px` };
    // Hover only moves the pill. Leave the header's page transition running.
    if (!preview) {
      const offset = parseFloat(getComputedStyle(nav).translate) || 0;
      const layoutLeft = bounds.left - offset;
      const shift = (previousLeft.current ?? layoutLeft) - layoutLeft + offset;
      previousLeft.current = layoutLeft;
      navMotion.current?.cancel();
      if (options && shift) navMotion.current = nav.animate([{ translate: `${shift}px` }, { translate: "0px" }], options);
    }
    pillMotion.current?.cancel();
    Object.assign(pill.style, to, { height: `${next.height}px` });
    if (!options || !next.width || !current.width) return;
    pillMotion.current = pill.animate([from, to], options);
  }

  useLayoutEffect(() => {
    const nav = highlightRef.current!.parentElement!;
    const preview = (tab: HTMLButtonElement | null) => {
      if (tab === hovered.current) return;
      const active = nav.querySelector("button[aria-current]");
      const sameTarget = (hovered.current ?? active) === (tab ?? active);
      hovered.current?.removeAttribute("data-preview");
      hovered.current = tab;
      tab?.setAttribute("data-preview", "");
      if (sameTarget) return;
      align(reduced ? undefined : {
        duration: 380, easing: "cubic-bezier(.22,.8,.2,1)", fill: "backwards",
      }, true);
    };
    const move = (event: PointerEvent) => {
      if (event.pointerType === "touch") return;
      const tab = (event.target as Element).closest("button");
      // Chevrons and padding are part of the same hover region.
      if (!tab) return;
      if (!reduced) {
        const rect = tab.getBoundingClientRect();
        const x = Math.round(100 * (event.clientX - rect.left) / rect.width);
        nav.style.setProperty("--tab-light", `${x}%`);
      }
      preview(tab);
    };
    const leave = () => {
      nav.style.removeProperty("--tab-light");
      preview(null);
    };
    nav.addEventListener("pointermove", move);
    nav.addEventListener("pointerleave", leave);
    nav.addEventListener("pointercancel", leave);
    const observer = new ResizeObserver(() => align(undefined, !!hovered.current));
    observer.observe(nav);
    nav.querySelectorAll("button").forEach(button => observer.observe(button));
    return () => {
      observer.disconnect();
      nav.removeEventListener("pointermove", move);
      nav.removeEventListener("pointerleave", leave);
      nav.removeEventListener("pointercancel", leave);
    };
  }, [reduced]);
  return { highlightRef, align };
}

export function useScreenSlide(screen: ScreenId, reduced: boolean) {
  const { highlightRef, align } = useStepHighlight(reduced);
  const stage = useRef<HTMLElement>(null);
  const last = useRef(screen);
  const running = useRef(new Map<HTMLElement, Animation>());
  const [heartInSlide, setHeartInSlide] = useState(false);

  useLayoutEffect(() => {
    const root = stage.current!;
    const previous = last.current;
    last.current = screen;
    const panels = Array.from(root.querySelectorAll<HTMLElement>(":scope > [data-panel]"));
    const target = panels.find(el => el.dataset.panel === screen);
    const source = panels.find(el => el.dataset.panel === previous);
    for (const el of panels) el.inert = el !== target;

    const active = running.current;
    // Measure before canceling so a reversal starts at the last painted position.
    const positions = new Map<HTMLElement, number>();
    const { left, width } = root.getBoundingClientRect();
    if (!reduced && width && source && target && source !== target) {
      for (const [el, animation] of active) {
        if (animation.playState === "finished") continue;
        const x = (el.getBoundingClientRect().left - left) / width;
        if (Math.abs(x) < 1) positions.set(el, x);
      }
      if (!positions.size) positions.set(source, 0);
    }
    for (const animation of active.values()) animation.cancel();
    active.clear();
    if (!positions.size || !target) {
      align(reduced || previous === screen ? undefined : {
        duration: 780, easing: "cubic-bezier(.65,0,.2,1)", fill: "backwards",
      });
      setHeartInSlide(false);
      return;
    }

    // A third destination enters beside the visible pair, never on top of it.
    if (!positions.has(target)) {
      const forward = order.indexOf(screen) > order.indexOf(previous);
      const edge = forward ? Math.max(...positions.values()) : Math.min(...positions.values());
      positions.set(target, edge + (forward ? 1 : -1));
    }
    const distance = positions.get(target)!;
    const interrupted = positions.size > 2 || Math.abs(distance) < .999;
    const duration = (interrupted ? 540 : 780) * Math.min(1, Math.sqrt(Math.abs(distance)));
    const options: KeyframeAnimationOptions = {
      duration, fill: "backwards",
      easing: interrupted ? "cubic-bezier(.22,.74,.25,1)" : "cubic-bezier(.65,0,.2,1)",
    };
    align(options);
    const frame = (x: number) => ({
      translate: `${x * 100}% 0`,
      visibility: "visible",
    });
    for (const [el, x] of positions) {
      active.set(el, el.animate([frame(x), frame(x - distance)], options));
    }
    setHeartInSlide(panels.some(el => el.dataset.panel === "start" && positions.has(el)));
    const arrival = active.get(target)!;
    arrival.onfinish = () => {
      if (active.get(target) !== arrival) return;
      active.clear();
      setHeartInSlide(false);
    };
  }, [screen, reduced]);

  return { stage, heartOffscreen: screen !== "start" && !heartInSlide, highlightRef };
}
