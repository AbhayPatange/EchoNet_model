import { useLayoutEffect, useState } from "react";

// PNG alpha is floor(255 * sqrt(clip-normalized Grad-CAM)). Decode once per
// study. Never normalize by frame or by the current, moving mask.
type HeatFrame = { raw: Float32Array; smooth: Float32Array };
const cache = new WeakMap<string[], Promise<HeatFrame[]>>();
const size = 112;

// The 7x7 grid spans 16 pixels per cell. Three separable box passes
// approximate a Gaussian (sigma ~3.5 px), softening the interpolation
// corners before color mapping. Clamp at the image edge, never wrap rows.
function smoothField(raw: Float32Array) {
  const radius = 3;
  const width = 2 * radius + 1;
  const work = new Float32Array(raw.length);
  const result = new Float32Array(raw.length);
  function blurAndTranspose(input: Float32Array, output: Float32Array) {
    for (let y = 0; y < size; y++) {
      const row = y * size;
      let sum = input[row] * (radius + 1);
      for (let i = 1; i <= radius; i++) sum += input[row + i];
      for (let x = 0; x < size; x++) {
        output[x * size + y] = Math.max(0, sum / width);
        sum += input[row + Math.min(size - 1, x + radius + 1)]
             - input[row + Math.max(0, x - radius)];
      }
    }
  }
  for (let pass = 0; pass < 3; pass++) {
    blurAndTranspose(pass ? result : raw, work);
    blurAndTranspose(work, result);
  }
  return result;
}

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
    return { raw: values, smooth: smoothField(values) };
  }));
  cache.set(frames, job);
  job.catch(() => cache.delete(frames));
  return job;
}

export function useHeat(frames?: string[]) {
  const [data, set] = useState<{key: string[], maps: HeatFrame[]}>();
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
  // Fade gently near zero instead of outlining the first nonzero grid cell.
  ramp[4*i+3] = 255 * (1.025 * v / (v + .025));
}

export function paintHeat(canvas: HTMLCanvasElement, target: HeatFrame, threshold: number) {
  const ctx = canvas.getContext("2d")!;
  const image = ctx.createImageData(size, size);
  const out = image.data;
  for (let i = 0; i < target.smooth.length; i++) {
    const j = target.raw[i] < threshold ? 0 : Math.round(target.smooth[i] * last) * 4;
    out[i*4] = ramp[j];
    out[i*4+1] = ramp[j+1];
    out[i*4+2] = ramp[j+2];
    out[i*4+3] = ramp[j+3];
  }
  ctx.putImageData(image, 0, 0);
}
