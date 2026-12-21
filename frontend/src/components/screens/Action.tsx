import React, { useRef, useEffect, useState } from "react";
import { motion, useSpring } from "motion/react";
import { useReducedMotion } from "../../hooks/useReducedMotion";
import { LoaderCircle } from "lucide-react";

export function Action({ run, kind = "", children, disabled }: React.PropsWithChildren<{
  run: () => void; kind?: string; disabled?: boolean;
}>) {
  const reduced = useReducedMotion();
  const [busy, setBusy] = useState(false);
  const timer = useRef<number | undefined>(undefined);
  const spring = { stiffness: 260, damping: 23 };
  const x = useSpring(0, spring), y = useSpring(0, spring);
  const rotateX = useSpring(0, spring), rotateY = useSpring(0, spring);
  const clear = () => { x.set(0); y.set(0); rotateX.set(0); rotateY.set(0); };
  useEffect(() => () => window.clearTimeout(timer.current), []);
  return <motion.button type="button" className={"ec-action " + kind}
    style={{ x, y, rotateX, rotateY, transformPerspective: 780 }}
    whileHover={reduced ? undefined : { scale: 1.018 }}
    whileTap={reduced ? undefined : { scale: 0.965 }}
    transition={{ type: "spring", ...spring }}
    onPointerMove={e => {
      if (reduced || e.pointerType !== "mouse") return;
      const rect = e.currentTarget.getBoundingClientRect();
      const dx = (e.clientX - rect.left) / rect.width - 0.5;
      const dy = (e.clientY - rect.top) / rect.height - 0.5;
      x.set(dx * 6); y.set(dy * 5 - 2);
      rotateX.set(-dy * 7); rotateY.set(dx * 7);
    }}
    onPointerLeave={clear} onBlur={clear}
    aria-busy={busy} disabled={disabled}
    onClick={e => {
      if (busy) return;
      clear();
      if (reduced || !e.detail) { run(); return; }
      const r = e.currentTarget.getBoundingClientRect();
      const ripple = e.currentTarget.querySelector<HTMLElement>(".ec-ripple")!;
      ripple.style.background = `radial-gradient(circle at ${e.clientX-r.left}px ${e.clientY-r.top}px, #ffffff85, transparent 65%)`;
      ripple.animate([{ opacity: 0.9, scale: "0.65" }, { opacity: 0, scale: "1.5" }], 390);
      setBusy(true);
      timer.current = window.setTimeout(() => { setBusy(false); run(); }, 180);
    }}>
    <span className="ec-ripple" aria-hidden />
    {busy && <LoaderCircle className="ec-spinner" aria-hidden />}
    {children}
  </motion.button>;
}
