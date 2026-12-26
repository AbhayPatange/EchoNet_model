import { useEffect, useRef } from "react";
import { useReducedMotion } from "../../hooks/useReducedMotion";

export function Atmosphere() {
  const ref = useRef<HTMLCanvasElement>(null);
  const reduced = useReducedMotion();
  useEffect(() => {
    const canvas = ref.current!;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const glow = canvas.nextElementSibling as HTMLElement;
    let w = 0, h = 0, frame = 0, x = 0, y = 0, tx = 0, ty = 0;
    const pointer = (e: PointerEvent) => {
      tx = e.clientX / window.innerWidth - 0.5;
      ty = e.clientY / window.innerHeight - 0.5;
    };
    const dots = Array.from({ length: 1050 }, (_, i) => ({
      u: Math.random(), v: Math.random(), z: 1 + i % 3,
      phase: Math.random() * 6.28, side: i % 2,
    }));
    let last = -Infinity;
    function draw(ms: number) {
      if (!reduced) frame = requestAnimationFrame(draw);
      // Ambient motion is slow. Reserve the display refresh budget for the cine and controls.
      if (ms - last < 32) return;
      last = ms;
      const t = ms / 1000;
      x += (tx - x) * 0.045;
      y += (ty - y) * 0.045;
      glow.style.transform = `translate3d(${x * 95}%,${y * 95}%,0)`;
      ctx!.clearRect(0, 0, w, h);
      ctx!.fillStyle = "#a2dfff";
      for (const dot of dots) {
        const { u, v, z, phase, side } = dot;
        const a = u * 8 + t * 0.12 + phase * 0.08;
        const px = u * w + z * (x * 14 + 6 * Math.sin(t * 0.19 + phase));
        const py = h * (side + (side ? -1 : 1) * (0.10 + 0.09 * Math.sin(a) + (v - 0.5) * 0.29))
          + z * (y * 12 + Math.cos(t * 0.25 + phase) * 6);
        ctx!.globalAlpha = (0.1 + 0.04 * z) * (0.7 + Math.sin(phase + t * 0.5) * 0.3) * Math.min(1, u * 2);
        const radius = 0.45 + z * 0.45;
        ctx!.fillRect(px, py, radius, radius);
      }
    }
    const observer = new ResizeObserver(() => {
      w = canvas.width = canvas.clientWidth;
      h = canvas.height = canvas.clientHeight;
      cancelAnimationFrame(frame);
      last = -Infinity;
      draw(performance.now());
    });
    observer.observe(canvas);
    if (!reduced) window.addEventListener("pointermove", pointer);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
      window.removeEventListener("pointermove", pointer);
    };
  }, [reduced]);
  return <div className="ec-atmosphere" aria-hidden>
    <div className="ec-light" /><canvas ref={ref} /><div className="ec-glow" />
  </div>;
}
