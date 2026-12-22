import { useEffect, useRef, useState } from "react";
import { animate, motion, useReducedMotion } from "framer-motion";
import { cn } from "@/lib/utils";

const spring = { type: "spring", stiffness: 520, damping: 26 };

// A number that counts to its new value
export function Count({ value }) {
  const still = useReducedMotion();
  const [shown, setShown] = useState(still ? value : 0);
  const from = useRef(still ? value : 0);
  useEffect(() => {
    if (still) { setShown(value); return; }
    const controls = animate(from.current, value, {
      duration: 0.7,
      ease: [0.22, 1, 0.36, 1],
      onUpdate: (v) => { from.current = v; setShown(Math.round(v)); },
    });
    return () => controls.stop();
  }, [value, still]);
  return <>{shown}</>;
}

// The circle that fills and draws its tick
export function Tick({ done, className }) {
  return (
    <span className={cn("relative flex h-7 w-7 flex-shrink-0 items-center justify-center rounded-full border-2 border-char/20", className)}>
      <motion.span className="absolute -inset-[2px] rounded-full bg-sun" initial={false} animate={{ scale: done ? 1 : 0 }} transition={done ? spring : { duration: 0.18 }} />
      <svg viewBox="0 0 24 24" fill="none" className="relative h-[18px] w-[18px]" aria-hidden="true">
        <motion.path d="M5.5 12.5l4.3 4.3 8.7-9.3" stroke="#16120f" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" initial={false} animate={{ pathLength: done ? 1 : 0, opacity: done ? 1 : 0 }} transition={{ duration: done ? 0.28 : 0.1, delay: done ? 0.08 : 0 }} />
      </svg>
    </span>
  );
}

// A thin bar that grows from nothing to its share
export function Bar({ share, className, trackClassName }) {
  return (
    <span className={cn("block h-1 overflow-hidden rounded-full bg-char/[0.08]", trackClassName)}>
      <motion.span className={cn("block h-full rounded-full bg-primary", className)} initial={{ width: 0 }} animate={{ width: `${Math.min(1, Math.max(0, share)) * 100}%` }} transition={{ duration: 0.8, ease: [0.22, 1, 0.36, 1] }} />
    </span>
  );
}

// The highlight that slides between tabs. Give each group its own id.
export function Highlight({ id, className }) {
  return <motion.span layoutId={id} className={cn("absolute inset-0 rounded-full", className)} transition={{ type: "spring", stiffness: 480, damping: 38 }} />;
}
