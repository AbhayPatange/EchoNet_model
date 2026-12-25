import React, { useId, useLayoutEffect, useRef } from "react";
import type { StudyResult } from "../../lib/api";
import { lvFrame, lvPath } from "./lvGeometry";

import { useHeat, heatPainter } from "./heatDisplay";

export type MaskStyle = "Off" | "Outline" | "Filled";
type Point = [number, number];
type Props = React.PropsWithChildren<{
  contours: StudyResult["lvContours"];
  frame: number;
  frames?: string[];
  threshold?: number;
  mode?: MaskStyle;
  period?: number;
  split?: number;
  opacity?: number;
}>;

// The clip and the visible stroke reference the same animated SVG path.
// Keeping the clip mounted in Off mode prevents an unmasked flash.
export function LvMask({ contours, frame, mode = "Off", period = 0, split = 0, opacity = 1, frames, threshold = 0, children }: Props) {
  const id = "lv" + useId().replace(/:/g, "");
  const path = useRef<SVGPathElement>(null);
  const dot = useRef<SVGCircleElement>(null);
  const current = useRef<Point[] | null>(null);
  const previous = useRef(frame);
  const canvas = useRef<HTMLCanvasElement>(null);
  const maps = useHeat(frames);
  const target = lvFrame(contours, frame);
  useLayoutEffect(() => {
    const from = current.current;
    const adjacent = (previous.current + 1) % (contours?.length || 1) === frame;
    const prior = maps?.[previous.current];
    const heat = maps?.[frame];
    const draw = heat && canvas.current ? heatPainter(canvas.current, heat, threshold) : undefined;
    previous.current = frame;
    if (!target) {
      current.current = null;
      return;
    }
    function paint(points: Point[], progress = 1) {
      draw?.(prior, progress);
      current.current = points;
      path.current?.setAttribute("d", lvPath(points));
      dot.current?.setAttribute("cx", String(points[0][0]));
      dot.current?.setAttribute("cy", String(points[0][1]));
    }
    if (!period || !adjacent || !from || matchMedia("(prefers-reduced-motion: reduce)").matches) {
      paint(target);
      return;
    }
    const start = performance.now();
    const duration = Math.min(100, period * .83);
    let task = 0;
    function tick(time: number) {
      const t = Math.max(0, Math.min(1, (time - start) / duration));
      if (t === 1) return paint(target!);
      const u = t * t * (3 - 2 * t);
      paint(target!.map(([x, y], k) => [
        from![k][0] + (x - from![k][0]) * u, from![k][1] + (y - from![k][1]) * u,
      ]), u);
      task = requestAnimationFrame(tick);
    }
    task = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(task);
  }, [target, frame, contours, period, maps, threshold]);
  if (!target) return null;
  return <>
    <span className="lv-window" style={{ opacity, clipPath: "inset(0 0 0 " + split + "%)" }}>
      <span className="lv-crop" style={{ clipPath: "url(#" + id + ")" }}>
        {maps?.[frame] ? <canvas ref={canvas} width={112} height={112} aria-label="Grad-CAM"
          style={{width:"100%",height:"100%",display:"block"}} /> : children}
      </span>
    </span>
    <svg className="lv-mask" viewBox="0 0 112 112" aria-label="Estimated LV cavity" aria-hidden={mode === "Off"}>
      <defs>
        <clipPath id={id} clipPathUnits="objectBoundingBox">
          <use href={"#" + id + "curve"} transform={"scale(" + 1/112 + ")"} />
        </clipPath>
      </defs>
      <path ref={path} id={id + "curve"} stroke={mode === "Off" ? "none" : "#9ee9ff"}
        strokeWidth="1.8" vectorEffect="non-scaling-stroke" strokeLinejoin="round"
        fill={mode === "Filled" ? "#46e3dc" : "none"} fillOpacity=".23" />
      <circle ref={dot} r="1.28" fill="#36efc7" stroke="#bbfff4" strokeWidth=".22"
        visibility={mode === "Off" ? "hidden" : "visible"} />
    </svg>
  </>;
}
