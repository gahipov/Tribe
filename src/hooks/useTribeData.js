import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/api/supabaseClient";
import { useAuth } from "@/lib/AuthContext";

// One query per table, shared by every screen, so the cached rows always have the same shape.
function useOwnRows(key, table, order, limit) {
  const { user } = useAuth();
  return useQuery({
    queryKey: [key],
    queryFn: async () => {
      const { data, error } = await supabase
        .from(table)
        .select("*")
        .eq("user_id", user.id)
        .order(order, { ascending: false })
        .limit(limit);
      if (error) throw error;
      return data || [];
    },
    enabled: !!user,
  });
}

export const useWorkouts = () => useOwnRows("workouts", "workouts", "date", 200);
export const useMeals = () => useOwnRows("meals", "meals", "date", 200);
export const useMyPlans = () => useOwnRows("workout_plans", "workout_plans", "created_at", 50);
