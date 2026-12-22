import { createContext, useCallback, useContext, useEffect, useState } from "react";
import ActiveWorkout from "@/components/ActiveWorkout";
import { useAuth } from "@/lib/AuthContext";
import { useMyPlans } from "@/hooks/useTribeData";
import { clearWorkoutDraft, loadWorkoutDraft } from "@/lib/workoutDraft";
import { clearActivePlan, dayIndex, loadActivePlan, saveActivePlan } from "@/lib/activePlan";

const WorkoutSessionContext = createContext(null);

// Runs the live workout above every tab, and knows which workout comes next
export function WorkoutSessionProvider({ children }) {
  const { user } = useAuth();
  const { data: myPlans = [] } = useMyPlans();
  const [session, setSession] = useState(null);
  const [draft, setDraft] = useState(null);
  const [active, setActive] = useState(null);

  useEffect(() => {
    if (!user?.id || session) return;
    setDraft(loadWorkoutDraft(user.id));
    setActive(loadActivePlan(user.id));
  }, [user?.id, session]);

  const followPlan = useCallback((plan) => {
    saveActivePlan(user.id, plan, 0);
    setActive(loadActivePlan(user.id));
  }, [user?.id]);

  const stopPlan = useCallback(() => {
    clearActivePlan(user.id);
    setActive(null);
  }, [user?.id]);

  const start = useCallback((day, plan) => {
    const i = dayIndex(plan, day);
    if (i >= 0) saveActivePlan(user.id, plan, i);
    setSession({ day, plan });
  }, [user?.id]);

  const resume = useCallback(() => {
    if (draft) setSession({ day: draft.day, plan: draft.plan, draft });
  }, [draft]);

  const discard = useCallback(() => {
    clearWorkoutDraft(user.id);
    setDraft(null);
  }, [user?.id]);

  const onSaved = () => {
    const i = dayIndex(session.plan, session.day);
    if (i >= 0) saveActivePlan(user.id, session.plan, i + 1);
  };

  // Use the latest copy of a plan the person has edited since they started it
  const plan = active ? myPlans.find((p) => p.id === active.plan.id && p.days?.length) || active.plan : null;
  const nextIndex = plan ? active.next % plan.days.length : 0;

  return (
    <WorkoutSessionContext.Provider value={{ start, resume, discard, draft, plan, nextIndex, nextDay: plan?.days[nextIndex] || null, followPlan, stopPlan }}>
      {children}
      {session && (
        <ActiveWorkout
          plan={session.plan}
          day={session.day}
          draft={session.draft}
          onSaved={onSaved}
          onClose={() => setSession(null)}
        />
      )}
    </WorkoutSessionContext.Provider>
  );
}

export const useWorkoutSession = () => useContext(WorkoutSessionContext);
