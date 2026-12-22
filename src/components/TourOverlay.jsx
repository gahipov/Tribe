import { useState, useEffect, useCallback } from "react";
import ReactDOM from "react-dom";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const TOUR_KEY = "tribe_tour_done";

const STOPS = [
  { target: "today", title: "Your whole day",    desc: "Your workout and six habits. Tick them off and the sun comes up." },
  { target: "train", title: "Follow a plan",     desc: "Your next workout is ready, with last time's weights to beat." },
  { target: "eat",   title: "Eat real food",     desc: "Hit your protein. No calorie counting." },
  { target: "learn", title: "Learn how",         desc: "Short lessons you can use the same day." },
  { target: "tribe", title: "Train with people", desc: "Posts, groups and events from everyone in the Tribe." },
  { target: "me",    title: "Watch it add up",   desc: "Tap your photo for your streak, your body and settings." },
];

function getRect(target) {
  const el = document.querySelector(`[data-tour="${target}"]`);
  if (!el) return null;
  return el.getBoundingClientRect();
}

function buildClipPath(rect, padding = 10) {
  if (!rect) return "none";
  const { left, top, width, height } = rect;
  const x = left - padding;
  const y = top - padding;
  const w = width + padding * 2;
  const h = height + padding * 2;
  const r = 12;
  return `polygon(evenodd, 0% 0%, 100% 0%, 100% 100%, 0% 100%, 0% 0%, ${x + r}px ${y}px, ${x}px ${y + r}px, ${x}px ${y + h - r}px, ${x + r}px ${y + h}px, ${x + w - r}px ${y + h}px, ${x + w}px ${y + h - r}px, ${x + w}px ${y + r}px, ${x + w - r}px ${y}px, ${x + r}px ${y}px)`;
}

export default function TourOverlay({ onDone }) {
  const [step, setStep] = useState(0);
  const [rect, setRect] = useState(null);
  const [stops] = useState(() => STOPS.filter((s) => getRect(s.target)));

  const stop = stops[step] || STOPS[0];

  const updateRect = useCallback(() => {
    setRect(getRect(stop.target));
  }, [stop.target]);

  useEffect(() => {
    updateRect();
    window.addEventListener("resize", updateRect);
    return () => window.removeEventListener("resize", updateRect);
  }, [updateRect]);

  const finish = () => {
    localStorage.setItem(TOUR_KEY, "1");
    onDone();
  };

  const next = () => {
    if (step < stops.length - 1) setStep(step + 1);
    else finish();
  };

  const overlay = (
    <div role="dialog" aria-label={stop.title} className="fixed inset-0 z-[90] animate-in fade-in duration-300">
      <div className="absolute inset-0 bg-char/70 transition-[clip-path] duration-300" style={{ clipPath: buildClipPath(rect, 2) }} />
      <div className="absolute inset-x-5 mx-auto max-w-md rounded-[28px] bg-card p-5 shadow-2xl" style={!rect ? { bottom: "40%" } : rect.top < window.innerHeight / 2 ? { top: rect.bottom + 16 } : { bottom: window.innerHeight - rect.top + 16 }}>
        <h2 className="font-display text-[28px] uppercase leading-tight">{stop.title}</h2>
        <p className="mt-1 text-base text-muted-foreground">{stop.desc}</p>
        <div className="mt-5 flex items-center justify-between">
          <div className="flex gap-1.5" aria-label={`${step + 1} of ${stops.length}`}>
            {stops.map((s, i) => <span key={s.target} className={cn("h-2 w-2 rounded-full", i === step ? "bg-primary" : "bg-char/15")} />)}
          </div>
          <div className="flex gap-2">
            {step < stops.length - 1 && <Button variant="ghost" size="sm" onClick={finish}>Skip</Button>}
            <Button size="sm" onClick={next}>{step < stops.length - 1 ? "Next" : "Let's go"}</Button>
          </div>
        </div>
      </div>
    </div>
  );

  return ReactDOM.createPortal(overlay, document.body);
}
