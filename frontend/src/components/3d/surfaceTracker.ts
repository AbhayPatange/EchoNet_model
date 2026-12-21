import * as THREE from "three";

// Intersect projected triangles with three horizontal lines. Merge their spans
// so the marker cannot drift into an empty gap between overlapping vessels.
export function createSurfaceTracker(geometry: THREE.BufferGeometry) {
  const index = geometry.index!.array;
  const count = geometry.getAttribute("position").count;
  const xs = new Float32Array(count), ys = new Float32Array(count);
  const projection = new THREE.Matrix4();
  const point = new THREE.Vector3();
  const bands = [29, 55, 74].map(y => ({ y, x: 0, spans: [] as number[] }));

  function edge(a: number, b: number, y: number) {
    return xs[a] + (xs[b] - xs[a]) * (y - ys[a]) / (ys[b] - ys[a]);
  }

  return (model: THREE.Mesh, camera: THREE.Camera, dt: number) => {
    projection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
      .multiply(model.matrixWorld);
    for (let i = 0; i < count; i++) {
      model.getVertexPosition(i, point).applyMatrix4(projection);
      xs[i] = (1 + point.x) * 50;
      ys[i] = (1 - point.y) * 50;
    }

    for (const band of bands) {
      const { spans, y } = band;
      spans.length = 0;
      for (let i = 0; i < index.length; i += 3) {
        const a = index[i], b = index[i+1], c = index[i+2];
        const above = ys[a] < y, middle = ys[b] < y, last = ys[c] < y;
        if (above === middle && middle === last) continue;
        let left = above !== middle ? edge(a, b, y) : edge(a, c, y);
        let right = middle !== last ? edge(b, c, y) : edge(a, c, y);
        if (left > right) [left, right] = [right, left];
        for (let j = spans.length - 2; j >= 0; j -= 2) {
          if (spans[j] > right + 0.001 || spans[j+1] < left - 0.001) continue;
          left = Math.min(left, spans[j]);
          right = Math.max(right, spans[j+1]);
          spans[j] = spans[spans.length-2];
          spans[j+1] = spans[spans.length-1];
          spans.length -= 2;
        }
        spans.push(left, right);
      }
      let best = -Infinity, selected = -1;
      for (let i = 0; i < spans.length; i += 2) {
        const width = spans[i+1] - spans[i];
        const score = spans[i+1] + Math.min(width, 16);
        if (score > best) { best = score; selected = i; }
      }
      if (selected >= 0) {
        const left = spans[selected], right = spans[selected+1];
        const pad = Math.min(3, (right - left) / 2);
        const target = Math.max((left + right) / 2, right - 6);
        band.x = THREE.MathUtils.clamp(THREE.MathUtils.damp(band.x || target, target, 24, dt), left + pad, right - pad);
      }
    }
    return bands;
  };
}
