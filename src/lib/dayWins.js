import { HABITS, isHabitDone } from "@/lib/dayLog";
import { DEFAULT_PROTEIN_GOAL, sumProtein } from "@/lib/nutrition";
import { countSets, formatMinutes, isMovement, personalBests, workoutTitle } from "@/lib/workouts";

const many = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;

// What went well on one day, in the order the card shows it: [{ id, title, detail }].
// Only things that happened. What was missed never shows up here.
export function dayWins({ date, workouts, meals, day = {}, proteinGoal = DEFAULT_PROTEIN_GOAL }) {
  const wins = [];
  const todays = workouts.filter((w) => w.date === date);

  for (const w of todays.filter((x) => !isMovement(x))) {
    const sets = countSets(w.exercises);
    wins.push({ id: `workout-${w.id}`, title: workoutTitle(w), detail: [sets > 0 && many(sets, "set"), w.duration_minutes > 0 && formatMinutes(w.duration_minutes)].filter(Boolean).join(" · ") });
  }

  const before = personalBests(workouts.filter((w) => w.date < date));
  const bests = Object.entries(personalBests(todays)).filter(([key, b]) => before[key] && b.kg > before[key].kg).map(([, b]) => b);
  if (bests.length) {
    const top = bests.sort((a, b) => b.kg - a.kg)[0];
    wins.push({ id: "best", title: many(bests.length, "new best"), detail: `${top.name} ${top.kg} kg` });
  }

  const moves = {};
  for (const w of todays.filter(isMovement)) moves[workoutTitle(w)] = (moves[workoutTitle(w)] || 0) + (Number(w.duration_minutes) || 0);
  for (const [name, minutes] of Object.entries(moves)) wins.push({ id: `move-${name}`, title: name, detail: formatMinutes(minutes) });

  const protein = sumProtein(meals.filter((m) => m.date === date));
  const hit = protein >= proteinGoal;
  if (hit) wins.push({ id: "protein", title: `${protein} g protein`, detail: "Goal hit" });

  const done = HABITS.filter((h) => isHabitDone(h.id, day, hit));
  if (done.length) wins.push({ id: "checklist", title: done.length === HABITS.length ? "Full checklist" : "Checklist", detail: `${done.length} of ${HABITS.length}`, habits: done.map((h) => h.label) });

  return { wins, lockedIn: done.length === HABITS.length, share: done.length / HABITS.length };
}
