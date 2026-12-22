import { useState } from "react";
import { Check, Loader2 } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/api/supabaseClient";
import { useAuth } from "@/lib/AuthContext";
import { Button } from "@/components/ui/button";
import { planSize } from "@/components/PlanSheet";

// A shared workout plan, shown inside a feed post
export default function WorkoutPlanCard({ plan }) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [copied, setCopied] = useState(false);
  const [copying, setCopying] = useState(false);
  const days = plan.days || [];

  const handleCopy = async () => {
    if (copying || copied) return;
    if (!user?.id) {
      toast.error("Unable to save plan. Please sign in again.");
      return;
    }
    setCopying(true);
    const { error } = await supabase.from("workout_plans").insert({
      user_id: user.id,
      name: plan.name,
      description: plan.description,
      days: plan.days,
      is_public: false,
    });
    setCopying(false);
    if (error) { toast.error("Couldn't save that plan. Try again."); return; }
    queryClient.invalidateQueries({ queryKey: ["workout_plans"] });
    toast.success("Saved to your plans");
    setCopied(true);
  };

  return (
    <div className="mx-3 rounded-3xl bg-sea p-5 text-bone">
      <p className="text-sm font-semibold text-bone/75">Workout plan · {planSize(plan)}</p>
      <h3 className="mt-1 font-display text-[28px] uppercase leading-[1.1]">{plan.name}</h3>
      {plan.description && <p className="mt-1.5 line-clamp-2 text-[15px] text-bone/80">{plan.description}</p>}
      <ul className="mt-4 divide-y divide-white/10 border-y border-white/10">
        {days.slice(0, 4).map((day, i) => (
          <li key={i} className="flex justify-between gap-4 py-2.5 text-[15px]">
            <span className="truncate font-medium">{day.focus || day.day}</span>
            <span className="flex-shrink-0 text-bone/75">{day.exercises?.length || 0} exercises</span>
          </li>
        ))}
      </ul>
      {days.length > 4 && <p className="mt-2 text-sm text-bone/75">and {days.length - 4} more</p>}
      <Button variant="sun" className="mt-4 w-full" onClick={handleCopy} disabled={copying || copied}>
        {copying ? <Loader2 className="animate-spin" /> : copied && <Check strokeWidth={3} />}{copied ? "Saved" : "Save to my plans"}
      </Button>
    </div>
  );
}
