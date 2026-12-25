import { useLayoutEffect, useState } from "react";

// PNG alpha is floor(255 * sqrt(clip-normalized Grad-CAM)). Decode once per
// study. Never normalize by frame or by the current, moving mask.
const cache = new WeakMap<string[], Promise<Float32Array[]>>();
const size = 112;
export function prepareHeat(frames: string[]) {
  const cached = cache.get(frames);
  if (cached) return cached;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext("2d", {willReadFrequently: true})!;
  const job = Promise.all(frames.map(async src => {
    const img = new Image();
    img.src = src;
    await img.decode();
    ctx.clearRect(0, 0, size, size);
    ctx.drawImage(img, 0, 0, size, size);
    const pixels = ctx.getImageData(0, 0, size, size).data;
    const values = new Float32Array(size * size);
    for (let i = 0; i < values.length; i++) values[i] = (pixels[4*i+3] / 255) ** 2;
    return values;
  }));
  cache.set(frames, job);
  job.catch(() => cache.delete(frames));
  return job;
}

export function useHeat(frames?: string[]) {
  const [data, set] = useState<{key: string[], maps: Float32Array[]}>();
  useLayoutEffect(() => {
    if (!frames) return;
    let live = true;
    prepareHeat(frames).then(maps => { if (live) set({key: frames, maps}); }, () => {});
    return () => { live = false; };
  }, [frames]);
  return data && data.key === frames ? data.maps : undefined;
}

// Nonlinear display ramp opens up low values while reserving red for high
// activation. The threshold always applies to the original linear signal.
const stops = [[26,48,249],[0,149,255],[0,240,255],[90,253,130],
  [255,236,42],[255,129,15],[255,44,21],[204,0,25]];
const last = 4095;
const ramp = new Uint8ClampedArray((last+1)*4);
for (let i = 0; i <= last; i++) {
  const v = i/last;
  const x = Math.pow(v, .46) * (stops.length-1);
  const k = Math.min(Math.floor(x), stops.length-2);
  for (let c=0; c<3; c++) ramp[4*i+c] = stops[k][c] + (stops[k+1][c]-stops[k][c])*(x-k);
  ramp[4*i+3] = 255 * (1 - Math.exp(-11*Math.sqrt(v)));
}

export function heatPainter(canvas: HTMLCanvasElement, target: Float32Array, threshold: number) {
  const ctx = canvas.getContext("2d")!;
  const image = ctx.createImageData(size, size);
  const out = image.data;
  return (from: Float32Array | undefined, t: number) => {
    for (let i=0; i<target.length; i++) {
      const v = from ? from[i]*(1-t) + target[i]*t : target[i];
      const j = v < threshold ? 0 : Math.round(v*last)*4;
      out[i*4] = ramp[j];
      out[i*4+1] = ramp[j+1];
      out[i*4+2] = ramp[j+2];
      out[i*4+3] = ramp[j+3];
    }
    ctx.putImageData(image, 0, 0);
  };
}
