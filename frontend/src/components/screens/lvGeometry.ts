import type { StudyResult } from "../../lib/api";

type Contours = NonNullable<StudyResult["lvContours"]>;
type Point = [number, number];
const samples = 64;
const cache = new WeakMap<Contours, (Point[] | null)[]>();

// Reparameterize the closed model polygon at equal arc lengths. Use a stable
// winding and a weighted top-center anchor instead of whichever vertex OpenCV
// happened to return first.
function resample(points: Point[] | null): Point[] | null {
  if (!points || points.length < 3 || !points.every(p => p.length === 2 &&
    p.every(n => Number.isFinite(n) && n >= 0 && n <= 112))) return null;
  const n = points.length;
  let area = 0;
  for (let i = 0; i < n; i++) {
    const [x, y] = points[i], [u, v] = points[(i + 1) % n];
    area += x * v - y * u;
  }
  if (Math.abs(area) < 1) return null;
  const ring = area < 0 ? [...points].reverse() : points;
  const lengths = [0];
  ring.forEach(([x,y], i) => {
    const [u,v] = ring[(i + 1) % n];
    lengths.push(lengths[i] + Math.hypot(x - u, y - v));
  });
  const step = lengths[n] / samples;
  let j = 0;
  function pointAt(distance: number): Point {
    while (j < n - 1 && lengths[j + 1] <= distance) j++;
    const [x,y] = ring[j], [u,v] = ring[(j + 1) % n];
    const t = (distance - lengths[j]) / (lengths[j + 1] - lengths[j]);
    return [x + (u - x) * t, y + (v - y) * t];
  }
  const raw = Array.from({length:samples}, (_,i) => pointAt(i * step));
  const top = raw.reduce((best, p, i) => p[1] < raw[best][1] ? i : best, 0);
  let sum = 0, weight = 0;
  for (let k = -6; k <= 6; k++) {
    const w = Math.exp((raw[top][1] - raw[(top + k + samples) % samples][1]) / 1.8);
    sum += k * w;
    weight += w;
  }
  return raw.map((_, i) => {
    j = 0;
    return pointAt(((top + sum / weight + i + samples) % samples) * step);
  });
}

// A centered filter avoids a one-frame lag. Limit movement to one source
// pixel per axis, and never synthesize a contour for a missing prediction.
export function lvFrame(contours: Contours | undefined, index: number) {
  if (!contours?.[index]) return null;
  let frames = cache.get(contours);
  if (!frames) {
    const rings = contours.map(resample);
    frames = rings.map((ring, i) => {
      if (!ring) return null;
      const prev = rings[(i + rings.length - 1) % rings.length] ?? ring;
      const next = rings[(i + 1) % rings.length] ?? ring;
      return ring.map((p, k): Point => {
        const smooth = (axis: number) => p[axis] + Math.max(-1, Math.min(1,
          .2 * (prev[k][axis] + next[k][axis] - 2 * p[axis])));
        return [smooth(0), smooth(1)];
      });
    });
    cache.set(contours, frames);
  }
  return frames[index];
}

export function lvPath(points: Point[]) {
  const last = points[points.length - 1];
  let d = "M" + (last[0] + points[0][0]) / 2 + "," + (last[1] + points[0][1]) / 2;
  points.forEach(([x,y], i) => {
    const [u,v] = points[(i + 1) % points.length];
    d += "Q" + x + "," + y + " " + (x + u) / 2 + "," + (y + v) / 2;
  });
  return d + "Z";
}
