import { format } from "date-fns";

export const PROTEIN_PER_KG = 2;
export const DEFAULT_PROTEIN_GOAL = 150;
export const MAX_PROTEIN_GOAL = 220;

export const localDate = (d = new Date()) => format(d, "yyyy-MM-dd");

// 2 g per kg of body weight, rounded to the nearest 5 g and capped for heavier people
export const proteinTarget = (weightKg) =>
  weightKg > 0 ? Math.min(MAX_PROTEIN_GOAL, Math.round((weightKg * PROTEIN_PER_KG) / 5) * 5) : DEFAULT_PROTEIN_GOAL;

// Whether a meal was real food is stored as a tag at the start of its notes,
// because the meals table has no column for it.
const REAL = "[real]";
const PROCESSED = "[processed]";

// true, false, or null for meals logged before this was asked
export function isRealFood(meal) {
  if (meal?.notes?.startsWith(REAL)) return true;
  if (meal?.notes?.startsWith(PROCESSED)) return false;
  return null;
}

export function notesText(meal) {
  return (meal?.notes || "").replace(/^\[(real|processed)\]\s*/, "");
}

export function withRealFood(text, real) {
  if (real === null) return text;
  return `${real ? REAL : PROCESSED} ${text}`.trim();
}

export const sumProtein = (meals) => Math.round(meals.reduce((s, m) => s + (Number(m.protein_g) || 0), 0));

// Approximate protein per portion, cooked weight for meat and fish
export const QUICK_FOODS = [
  { name: "Steak", portion: "200 g", protein: 54 },
  { name: "Ground beef", portion: "200 g", protein: 52 },
  { name: "Eggs", portion: "3", protein: 19 },
  { name: "Chicken breast", portion: "200 g", protein: 62 },
  { name: "Lamb", portion: "200 g", protein: 50 },
  { name: "Salmon", portion: "200 g", protein: 44 },
  { name: "Greek yogurt", portion: "200 g", protein: 18 },
  { name: "Milk", portion: "250 ml", protein: 8 },
  { name: "Cheese", portion: "30 g", protein: 7 },
];
