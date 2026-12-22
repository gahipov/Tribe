import { useCallback, useEffect, useState } from "react";
import { Droplet, Drumstick, Footprints, Leaf, Moon, Sun } from "lucide-react";

export const WATER_STEPS = 4; // half a litre each

// The daily Tribe. Training is left out, so a rest day can still be fully locked in.
export const HABITS = [
  { id: "sun", label: "Morning sun", icon: Sun, color: "bg-sun text-char" },
  { id: "sleep", label: "7 to 8 hours of sleep", icon: Moon, color: "bg-char text-bone" },
  { id: "protein", label: "Protein target", icon: Drumstick, color: "bg-primary text-bone" },
  { id: "food", label: "Real food only", icon: Leaf, color: "bg-leaf text-bone" },
  { id: "steps", label: "15,000 steps", icon: Footprints, color: "bg-embers text-bone" },
  { id: "water", label: "2 litres of water", icon: Droplet, color: "bg-sea text-bone" },
];

const KEEP_DAYS = 60;
const keyFor = (userId) => `tribe_day_log_${userId}`;

function load(userId) {
  try {
    return JSON.parse(localStorage.getItem(keyFor(userId))) || {};
  } catch {
    return {};
  }
}

export const isHabitDone = (id, day = {}, proteinHit) =>
  id === "protein" ? proteinHit : id === "water" ? (day.water || 0) >= WATER_STEPS : !!day[id];

export const lockedCount = (day, proteinHit) => HABITS.filter((h) => isHabitDone(h.id, day, proteinHit)).length;

// Ticks are kept on this phone, one entry per day
export function useDayLog(userId) {
  const [log, setLog] = useState(() => (userId ? load(userId) : {}));

  useEffect(() => { if (userId) setLog(load(userId)); }, [userId]);

  const update = useCallback((date, changes) => {
    const all = load(userId);
    all[date] = { ...all[date], ...changes };
    const kept = Object.fromEntries(Object.entries(all).sort(([a], [b]) => b.localeCompare(a)).slice(0, KEEP_DAYS));
    try {
      localStorage.setItem(keyFor(userId), JSON.stringify(kept));
    } catch { /* storage full or unavailable: the tick lasts until the app closes */ }
    setLog(kept);
  }, [userId]);

  return [log, update];
}
