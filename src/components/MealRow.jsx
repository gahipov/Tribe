import { Leaf } from "lucide-react";
import { isRealFood } from "@/lib/nutrition";

export default function MealRow({ meal, onOpen }) {
  const real = isRealFood(meal);
  return (
    <button onClick={onOpen} className="flex w-full items-center gap-4 p-4 text-left active:bg-secondary/60">
      <span className="min-w-0 flex-1">
        <span className="line-clamp-2 text-base font-bold leading-snug">{meal.name}</span>
        <span className="mt-0.5 flex items-center gap-1.5 text-sm text-muted-foreground">
          <span className="capitalize">{meal.meal_type}</span>
          {real === true && <span className="flex items-center gap-1 font-medium text-leaf"><Leaf className="h-3.5 w-3.5" />Real food</span>}
          {real === false && <span>· Processed</span>}
        </span>
      </span>
      <span className="flex-shrink-0 font-title text-[21px] tabular-nums">{Math.round(meal.protein_g || 0)} <span className="text-sm font-semibold tracking-normal text-muted-foreground">g</span></span>
    </button>
  );
}
