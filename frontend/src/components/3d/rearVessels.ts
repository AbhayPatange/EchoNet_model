import * as THREE from "three";

// Elliptical sections in the centered, two-unit-tall GLB coordinate system.
// The profile runs from the existing vessel wall over the lip and into the lumen.
export function rearVessels() {
  const geometry = new THREE.BufferGeometry();
  const positions: number[] = [], colors: number[] = [], indices: number[] = [];
  const sections = [
    [-0.296, 0.214, -0.537, 0.073, 0.073, -0.12],
    [0.288, 0.318, -0.537, 0.049, 0.041, 0.08],
  ];
  const profile = [
    // axial distance, radial scale, tissue colour
    [-0.52, 0.93, 0x45181a], [-0.24, 1.01, 0x591d1e],
    [0.02, 0.99, 0x662023], [0.29, 0.94, 0x702427],
    [0.52, 0.93, 0x803032], [0.63, 0.94, 0x903938],
    [0.69, 0.91, 0xa64c47], [0.72, 0.85, 0xb75f54],
    [0.69, 0.78, 0xb25049], [0.60, 0.74, 0x752428],
    [0.39, 0.71, 0x451319], [0.14, 0.66, 0x26090d],
    [-0.06, 0.52, 0x160709], [-0.1, 0, 0x100406],
  ];
  const segments = 48;
  for (const [x, y, z, rx, ry, tilt] of sections) {
    const base = positions.length / 3;
    profile.forEach(([depth, radius, tint], row) => {
      for (let i = 0; i < segments; i++) {
        const a = i * Math.PI * 2 / segments;
        const r = radius * (1 + 0.035 * Math.sin(3*a) + 0.016 * Math.cos(5*a));
        const dx = rx * r * Math.cos(a), dy = ry * r * Math.sin(a);
        const length = rx * (depth * 0.68 + 0.07 * Math.sin(2*a));
        positions.push(x + dx + tilt * length, y + dy + 0.12 * length,
          z - length + tilt * dx + 0.14 * dy);
        const color = new THREE.Color(tint).multiplyScalar((rx < 0.06 ? 0.62 : 1) * (1 + 0.13 * Math.sin(9*a + depth)));
        colors.push(color.r, color.g, color.b);
        if (!row) continue;
        const j = base + row * segments + i;
        const next = base + row * segments + (i + 1) % segments;
        indices.push(j - segments, j, next - segments, next - segments, j, next);
      }
    });
  }
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}
