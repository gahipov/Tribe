import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/api/supabaseClient";
import { useAuth } from "@/lib/AuthContext";
import { loadCopy, saveCopy, setOffline, useWithPending } from "@/lib/offline";

// One query per table, shared by every screen, so the cached rows always have the same shape.
// Starts from the copy on the phone and adds changes that haven't reached the database yet.
function useOwnRows(table, order, limit, enabled = true) {
  const { user } = useAuth();
  const query = useQuery({
    queryKey: [table],
    queryFn: async () => {
      const { data, error } = await supabase
        .from(table)
        .select("*")
        .eq("user_id", user.id)
        .order(order, { ascending: false })
        .limit(limit);
      if (error) throw error;
      setOffline(false);
      saveCopy(user.id, table, data || []);
      return data || [];
    },
    initialData: () => (user ? loadCopy(user.id, table) : undefined),
    initialDataUpdatedAt: 0,
    enabled: !!user && enabled,
  });
  return { ...query, data: useWithPending(query.data, user?.id, table, order) };
}

export const useWorkouts = () => useOwnRows("workouts", "date", 400);
export const useMeals = () => useOwnRows("meals", "date", 200);
export const useMyPlans = () => useOwnRows("workout_plans", "created_at", 50);
export const useSavedMeals = () => useOwnRows("saved_meals", "created_at", 100);
export const useBodyMeasurements = (enabled) => useOwnRows("body_measurements", "date", 60, enabled);
