// Demo only. One shared 72 BPM timebase for the SVG and the GLB.
export function cardiacPhase(ms: number, cycles = 1) {
  return (ms * 0.0012) % cycles;
}
