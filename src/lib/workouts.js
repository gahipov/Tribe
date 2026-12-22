import { addWeeks, format, startOfWeek } from "date-fns";

// The workouts table has no name column, so the app keeps its own details at the
// start of the notes: "DAY:Back & Biceps" and "PO_COMPLETE:Lat Pulldown,...".
const DAY = "DAY:";
const COMPLETE = "PO_COMPLETE:";
const isTag = (line) => line.startsWith(DAY) || line.startsWith(COMPLETE);
const lines = (w) => (w?.notes || "").split("\n");

export const workoutNote = (w) => lines(w).filter((l) => !isTag(l)).join("\n").trim();
export const withWorkoutNote = (w, note) => [...lines(w).filter(isTag), note.trim()].filter(Boolean).join("\n");

export function buildWorkoutNotes(dayName, completed) {
  const tags = [];
  if (dayName) tags.push(DAY + dayName);
  if (completed.length) tags.push(completed.map((name) => COMPLETE + name).join(","));
  return tags.join("\n");
}

const TYPE_NAMES = { hiit: "HIIT", crossfit: "CrossFit" };

export function workoutTitle(w) {
  const day = lines(w).find((l) => l.startsWith(DAY));
  if (day) return day.slice(DAY.length);
  const type = w.workout_type || "other";
  return TYPE_NAMES[type] || (type === "other" ? "Workout" : type[0].toUpperCase() + type.slice(1));
}

// A plan's exercise can start with warm-up sets, and its working sets can be marked
// to go to failure. Logged sets carry the same marks. "sets" is always working sets only.
export const warmupSets = (exercise) => Math.min(5, Math.max(0, parseInt(exercise?.warmup) || 0));
export const workingLogs = (exercise) => (exercise?.set_logs || []).filter((l) => !l.warmup);

// How Tribe trains: one warm-up, then two sets to complete failure
export const TRIBE_SETS = { warmup: 1, sets: 2, to_failure: true };
export const usesTribeSets = (e) => warmupSets(e) === TRIBE_SETS.warmup && Number(e.sets) === TRIBE_SETS.sets && !!e.to_failure;

export const setText = ({ reps, weight_kg }) => (Number(weight_kg) > 0 ? `${weight_kg} × ${reps}` : `${reps} reps`);

// "1 warm-up · to failure", or an empty string for plain sets
export function setStyle(exercise) {
  const warmups = warmupSets(exercise);
  return [warmups > 0 && `${warmups} warm-up${warmups > 1 ? "s" : ""}`, exercise.to_failure && "to failure"].filter(Boolean).join(" · ");
}

export const countSets = (exercises = []) => exercises.reduce((n, e) => n + (Number(e.sets) || 0), 0);

// weight_lbs holds kilograms, despite its name
export const volumeKg = (exercises = []) => exercises.reduce((sum, e) => sum + (e.set_logs?.length
  ? workingLogs(e).reduce((s, l) => s + (Number(l.reps) || 0) * (Number(l.weight_kg) || 0), 0)
  : (Number(e.sets) || 0) * (Number(e.reps) || 0) * (Number(e.weight_lbs) || 0)), 0);

const weekKey = (d) => format(startOfWeek(d, { weekStartsOn: 0 }), "yyyy-MM-dd");
const asDate = (day) => new Date(`${day}T12:00:00`);

export const WEEKLY_MINIMUM = 3;

// Cardio without exercises: surfing, a walk, a hike. It isn't a training day.
export const isMovement = (w) => w.workout_type === "cardio" && !w.exercises?.length;
export const trainingOnly = (workouts) => workouts.filter((w) => !isMovement(w));

export const thisWeeksMovement = (workouts, now = new Date()) =>
  workouts.filter((w) => isMovement(w) && weekKey(asDate(w.date)) === weekKey(now)).reduce((n, w) => n + (Number(w.duration_minutes) || 0), 0);

export function formatMinutes(minutes) {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return [h && `${h} h`, (m || !h) && `${m} min`].filter(Boolean).join(" ");
}

export function workoutsThisWeek(workouts, now = new Date()) {
  return new Set(trainingOnly(workouts).filter((w) => weekKey(asDate(w.date)) === weekKey(now)).map((w) => w.date)).size;
}

// Weeks in a row with at least three training days. This week counts once it gets there,
// and does not break the streak before then.
export function weekStreak(workouts, now = new Date()) {
  const days = {};
  for (const date of new Set(trainingOnly(workouts).map((w) => w.date))) {
    const key = weekKey(asDate(date));
    days[key] = (days[key] || 0) + 1;
  }
  let streak = days[weekKey(now)] >= WEEKLY_MINIMUM ? 1 : 0;
  for (let i = 1; days[weekKey(addWeeks(now, -i))] >= WEEKLY_MINIMUM; i++) streak++;
  return streak;
}

const bestWeight = (e) => Math.max(0, Number(e.weight_lbs) || 0, ...workingLogs(e).map((l) => Number(l.weight_kg) || 0));

// Heaviest weight per exercise, keyed by lower-case name
export function personalBests(workouts) {
  const bests = {};
  for (const w of workouts) {
    for (const e of w.exercises || []) {
      const kg = bestWeight(e);
      const key = e.name?.trim().toLowerCase();
      if (key && kg > (bests[key]?.kg || 0)) bests[key] = { name: e.name.trim(), kg, date: w.date };
    }
  }
  return bests;
}
