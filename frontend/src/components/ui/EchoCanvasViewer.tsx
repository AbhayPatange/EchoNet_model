import { lvPath } from "../screens/lvGeometry";
import React, { useEffect, useRef } from "react";

interface EchoCanvasViewerProps {
  frameSrc?: string;
  heatmapSrc?: string;
  contour?: [number, number][] | null;
  showMask: boolean;
  showHeatmap: boolean;
  heatmapIntensity: number; // 0 - 100
  contourColor?: string;
  badgeText?: string;
  phaseLabel?: string;
}

/**
 * Hardware-accelerated HTML5 <canvas> Echocardiogram Frame & Grad-CAM Compositor.
 * Renders real ultrasound frames from FastAPI CUDA inference (or B-mode fallback),
 * composites alpha-blended 3D Grad-CAM attention heatmaps, and strokes endocardial contours.
 */
export const EchoCanvasViewer: React.FC<EchoCanvasViewerProps> = ({
  frameSrc,
  heatmapSrc,
  contour,
  showMask,
  showHeatmap,
  heatmapIntensity,
  contourColor = "#7FD6FF",
  badgeText = "LIVE",
  phaseLabel = "cycle",
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const frameImgRef = useRef<HTMLImageElement | null>(null);
  const heatImgRef = useRef<HTMLImageElement | null>(null);
  const loadedFrameSrcRef = useRef<string | undefined>(undefined);
  const loadedHeatSrcRef = useRef<string | undefined>(undefined);

  useEffect(() => {
    let cancelled = false;

    const drawCanvas = () => {
      if (cancelled) return;
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;

      // Keep the preceding composite until both images are decoded.
      if (!frameImgRef.current?.complete || (showHeatmap && heatImgRef.current && !heatImgRef.current.complete)) return;
      const W = canvas.width;
      const H = canvas.height;
      ctx.clearRect(0, 0, W, H);
      ctx.fillStyle = "#06060b";
      ctx.fillRect(0, 0, W, H);

      // 1. Draw real ultrasound pixels if loaded
      if (frameImgRef.current && frameImgRef.current.complete && frameImgRef.current.naturalWidth > 0) {
        ctx.drawImage(frameImgRef.current, 0, 0, W, H);
      } else {
        // Subtle B-mode acoustic sector background when image is loading/offline
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(W * 0.5, H * 0.08);
        ctx.lineTo(W * 0.9, H * 0.9);
        ctx.arc(W * 0.5, H * 0.1, W * 0.85, Math.PI * 0.28, Math.PI * 0.72);
        ctx.closePath();
        const sectorGrad = ctx.createRadialGradient(W * 0.5, H * 0.15, 8, W * 0.5, H * 0.55, W * 0.65);
        sectorGrad.addColorStop(0, "rgba(255,255,255,0.09)");
        sectorGrad.addColorStop(1, "rgba(18,18,30,0.22)");
        ctx.fillStyle = sectorGrad;
        ctx.fill();
        ctx.strokeStyle = "rgba(255,255,255,0.1)";
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.restore();
      }

      if (!contour) return;
      const shape = new Path2D(lvPath(contour));
      ctx.save();
      ctx.scale(W / 112, H / 112);
      const heat = heatImgRef.current;
      if (showHeatmap && heat?.complete && heat.naturalWidth > 0) {
        ctx.save();
        ctx.clip(shape);
        ctx.globalAlpha = (heatmapIntensity / 100) * 0.72;
        ctx.globalCompositeOperation = "screen";
        ctx.drawImage(heat, 0, 0, 112, 112);
        ctx.restore();
      }
      if (showMask) {
        ctx.fillStyle = "rgba(127, 214, 255, 0.14)";
        ctx.fill(shape);
        ctx.strokeStyle = contourColor;
        ctx.lineWidth = 1.1;
        ctx.stroke(shape);
        ctx.beginPath();
        ctx.arc(contour[0][0], contour[0][1], 1.5, 0, Math.PI * 2);
        ctx.fillStyle = "#3DDC97";
        ctx.fill();
      }
      ctx.restore();
    };

    const targetFrame = frameSrc || "/thumb_bmode.jpg";
    if (loadedFrameSrcRef.current !== targetFrame) {
      loadedFrameSrcRef.current = targetFrame;
      const img = new Image();
      img.onload = drawCanvas;
      img.onerror = drawCanvas;
      img.src = targetFrame;
      frameImgRef.current = img;
    }

    if (heatmapSrc && loadedHeatSrcRef.current !== heatmapSrc) {
      loadedHeatSrcRef.current = heatmapSrc;
      const hImg = new Image();
      hImg.onload = drawCanvas;
      hImg.onerror = drawCanvas;
      hImg.src = heatmapSrc;
      heatImgRef.current = hImg;
    } else if (!heatmapSrc) {
      heatImgRef.current = null;
      loadedHeatSrcRef.current = undefined;
    }

    // StrictMode remounts and overlay changes may leave a pending decode
    // with a callback from an earlier, cancelled draw.
    for(const image of [frameImgRef.current, heatImgRef.current]){
      if(image && !image.complete) image.onload=image.onerror=drawCanvas;
    }
    drawCanvas();

    return () => {
      cancelled = true;
    };
  }, [contour, contourColor, frameSrc, heatmapIntensity, heatmapSrc, showHeatmap, showMask]);

  return (
    <div className="relative h-28 w-full rounded-lg bg-[#080811] overflow-hidden border border-[rgba(255,255,255,0.06)]">
      <canvas
        ref={canvasRef}
        width={224}
        height={224}
        className="size-full object-cover"
      />
      <span className="absolute top-1 left-1.5 rounded bg-black/70 px-1 py-0.5 font-mono text-[8px] text-[#7FD6FF]">
        {badgeText}
      </span>
      <span className="absolute bottom-1 left-1.5 rounded bg-black/70 px-1 py-0.5 font-mono text-[8px] uppercase text-[#A78BFA]">
        {phaseLabel}
      </span>
    </div>
  );
};
