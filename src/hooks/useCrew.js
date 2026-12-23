import { useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/api/supabaseClient";
import { useAuth } from "@/lib/AuthContext";
import { localDate } from "@/lib/nutrition";
import { loadCopy, saveCopy, saveRow } from "@/lib/offline";

// Your tribe and whether each of them trained or locked in today
export function useCrew() {
  const { user } = useAuth();
  const today = localDate();
  const query = useQuery({
    queryKey: ["crew", today],
    queryFn: async () => {
      const { data, error } = await supabase.rpc("crew", { p_today: today }, { get: true });
      if (error) throw error;
      saveCopy(user.id, "crew", { today, people: data || [] });
      return data || [];
    },
    // Yesterday's copy still knows who they are, but not what they did today
    initialData: () => {
      const copy = user && loadCopy(user.id, "crew");
      return copy?.today === today ? copy.people : copy?.people?.map((p) => ({ ...p, trained: false, locked_in: false }));
    },
    initialDataUpdatedAt: 0,
    refetchOnWindowFocus: true,
    enabled: !!user,
  });
  return query;
}

// Tells your tribe that the whole checklist is done, or that it isn't after all
export function useShareLockedIn(userId, lockedIn, ready) {
  const today = localDate();
  useEffect(() => {
    if (!userId || !ready) return;
    const key = `tribe_locked_sent_${userId}`;
    const sent = localStorage.getItem(key) === today;
    if (lockedIn === sent) return;
    if (lockedIn) localStorage.setItem(key, today);
    else localStorage.removeItem(key);
    saveRow({ table: "locked_days", userId, type: "upsert", row: { date: today, locked_in: lockedIn } }).catch(() => {});
  }, [userId, lockedIn, ready, today]);
}
