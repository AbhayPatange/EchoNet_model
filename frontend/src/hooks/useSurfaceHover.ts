import { useEffect } from "react";
import "../surface-hover.css";

const surfaces = [
  "button:enabled", '[role="button"]', "a[href]:is(.rounded-xl,.rounded-full,.rounded-lg)", ".echo-header a[href]",
  ".surface", ".process-progress", ".ec-monitor", ".landmark", ".study-source", ".study-summary", ".study-cases",
  ".study-checks", ".inference-log", ".inference-meter", ".inference-step",
  "div.rounded-2xl.border:not(.pacs-scroll,.shadow-2xl)",
  "div.rounded-xl.border:not(.pacs-scroll,.size-9,.size-10)",
  ".cc-card", ".report-frames", ".heart-dock", ".study-model", ".ready-badge",
  '[data-slot="glass-card"]:not([data-interactive])',
].join(",");

// One pointer tracker for the whole app, including lazy screens and dialogs.
export function useSurfaceHover() {
  useEffect(() => {
    const media = matchMedia("(hover:hover) and (pointer:fine) and (prefers-reduced-motion:no-preference)");
    let active: HTMLElement | null = null;
    let frame = 0;
    let x = 0, y = 0;
    const fading = new Map<HTMLElement, number>();

    function clear(el: HTMLElement) {
      clearTimeout(fading.get(el));
      fading.delete(el);
      delete el.dataset.surface;
      delete el.dataset.hoverPosition;
      delete el.dataset.hoverTilt;
      delete el.dataset.hoverRim;
      el.style.removeProperty("--light-x");
      el.style.removeProperty("--light-y");
      el.style.removeProperty("--surface-tilt");
    }

    function leave() {
      cancelAnimationFrame(frame);
      frame = 0;
      if (!active) return;
      const el = active;
      active = null;
      el.dataset.surface = "out";
      el.style.removeProperty("--surface-tilt");
      fading.set(el, window.setTimeout(() => clear(el), 300));
    }

    function draw() {
      frame = 0;
      const el = active;
      if (!el?.isConnected) return;
      const box = el.getBoundingClientRect();
      if (!box.width || !box.height) return;
      const unit = (v: number) => Math.max(0, Math.min(1, v));
      const u = unit((x - box.left) / box.width);
      const v = unit((y - box.top) / box.height);
      el.style.setProperty("--light-x", (u * 100).toFixed(1) + "%");
      el.style.setProperty("--light-y", (v * 100).toFixed(1) + "%");
      if (el.dataset.hoverTilt) {
        const strength = Math.min(4, 820 / Math.max(box.width, box.height));
        const rx = ((.5 - v) * 2 * strength).toFixed(2);
        const ry = ((u - .5) * 2 * strength).toFixed(2);
        el.style.setProperty("--surface-tilt", `perspective(850px) rotateX(${rx}deg) rotateY(${ry}deg) translateZ(3px)`);
      }
    }

    function move(e: PointerEvent) {
      if (!media.matches || e.pointerType !== "mouse" || e.buttons || !(e.target instanceof Element)) return;
      const el = e.target.closest<HTMLElement>(surfaces);
      if (!el || el.closest("nav,[inert],.opening,.sending") ||
          e.target.closest("button:disabled,input,select,textarea,[role=slider]")) {
        if (active) leave();
        return;
      }
      if (el !== active) {
        leave();
        if (fading.has(el)) clear(el);
        active = el;
        const style = getComputedStyle(el);
        const positioned = style.position !== "static";
        const canTilt = style.transform === "none" &&
          !el.matches(".ec-action,.ec-monitor,.cc-card,.study-drop,.anatomy-pin,.study-source,.study-cases,.dragging");
        if (!positioned) el.dataset.hoverPosition = "relative";
        if (canTilt) el.dataset.hoverTilt = "true";
        if (el.querySelector("canvas,video,.recharts-wrapper,.cc-graph,.cc-rail")) el.dataset.hoverRim = "true";
        el.dataset.surface = "lit";
      }
      x = e.clientX;
      y = e.clientY;
      if (!frame) frame = requestAnimationFrame(draw);
    }

    function press(e: PointerEvent) {
      if (media.matches && e.target instanceof Element) {
        const btn = e.target.closest<HTMLElement>("button:enabled, [role='button']:not([aria-disabled='true'])");
        if (btn && !btn.closest(".ec-action, nav, [inert]")) {
          const box = btn.getBoundingClientRect();
          if (box.width && box.height) {
            const px = (((e.clientX || box.left + box.width / 2) - box.left) / box.width * 100).toFixed(1) + "%";
            const py = (((e.clientY || box.top + box.height / 2) - box.top) / box.height * 100).toFixed(1) + "%";
            if (getComputedStyle(btn).position === "static") {
              btn.dataset.pressPosition = "relative";
            }
            btn.style.setProperty("--press-x", px);
            btn.style.setProperty("--press-y", py);
            btn.dataset.pressed = "true";
            window.setTimeout(() => {
              delete btn.dataset.pressed;
              delete btn.dataset.pressPosition;
              btn.style.removeProperty("--press-x");
              btn.style.removeProperty("--press-y");
            }, 220);
          }
        }
      }
      leave();
    }

    document.addEventListener("pointermove", move, { passive: true });
    document.addEventListener("pointerleave", leave);
    document.addEventListener("pointercancel", leave);
    document.addEventListener("pointerdown", press, true);
    document.addEventListener("keydown", leave, true);
    document.addEventListener("scroll", leave, true);
    window.addEventListener("blur", leave);
    media.addEventListener("change", leave);
    return () => {
      document.removeEventListener("pointermove", move);
      document.removeEventListener("pointerleave", leave);
      document.removeEventListener("pointercancel", leave);
      document.removeEventListener("pointerdown", press, true);
      document.removeEventListener("keydown", leave, true);
      document.removeEventListener("scroll", leave, true);
      window.removeEventListener("blur", leave);
      media.removeEventListener("change", leave);
      leave();
      fading.forEach((_, el) => clear(el));
    };
  }, []);
}
