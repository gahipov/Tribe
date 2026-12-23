import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, ChevronRight, Play, Plus } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/api/supabaseClient";
import { saveRow } from "@/lib/offline";
import { useAuth } from "@/lib/AuthContext";
import { useMyPlans, useWorkouts } from "@/hooks/useTribeData";
import { useWorkoutSession } from "@/lib/workoutSession";
import { READY_MADE_PLANS } from "@/lib/plans";
import { countSets } from "@/lib/workouts";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Card, Confirm, IconButton, Loading, Screen, ScreenHeader, Section, Segments, TextButton } from "@/components/Screen";
import PlanSheet, { planSize } from "@/components/PlanSheet";
import { ProBadge, useUpgradeModal } from "@/components/PremiumGate";
import PlanEditor from "@/components/PlanEditor";
import WorkoutFormDialog from "@/components/WorkoutFormDialog";
import WorkoutHistory from "@/components/WorkoutHistory";
import WorkoutProgress from "@/components/WorkoutProgress";

const TABS = [
  { id: "plan", label: "Plan" },
  { id: "history", label: "History" },
  { id: "progress", label: "Progress" },
];

function CurrentPlan({ onOpen }) {
  const { draft, resume, discard, plan, nextDay, nextIndex, start } = useWorkoutSession();
  if (!plan && !draft) return null;
  const day = draft?.day || nextDay;
  const exercises = day.exercises || [];
  return (
    <>
      <div className="rounded-[24px] bg-card p-5 shadow-card">
        <p className="text-sm font-medium text-muted-foreground">{draft ? "Unfinished workout" : `Next workout · ${day.day}`}</p>
        <h2 className="mt-1 font-title text-[26px] leading-[1.15]">{day.focus || day.day}</h2>
        <ul className="mt-4 divide-y divide-char/[0.07] border-t border-char/[0.07]">
          {exercises.slice(0, 4).map((e, i) => (
            <li key={i} className="flex justify-between gap-4 py-2.5 text-[15px]">
              <span className="truncate font-medium">{e.name}</span>
              <span className="flex-shrink-0 tabular-nums text-muted-foreground">{e.sets} × {e.reps}</span>
            </li>
          ))}
        </ul>
        {exercises.length > 4 && <p className="text-sm text-muted-foreground">and {exercises.length - 4} more</p>}
        {draft ? (
          <div className="mt-5 flex gap-2">
            <Button size="lg" className="flex-1" onClick={resume}><Play className="fill-current" />Resume workout</Button>
            <Button size="lg" variant="secondary" onClick={discard}>Discard</Button>
          </div>
        ) : (
          <Button size="lg" className="mt-5 w-full" disabled={!exercises.length} onClick={() => start(day, plan)}><Play className="fill-current" />Start workout</Button>
        )}
      </div>
      {plan && (
        <Section title={plan.name} action={<TextButton onClick={() => onOpen(plan)}>Details</TextButton>}>
          <Card className="divide-y divide-char/10">
            {plan.days.map((d, i) => (
              <div key={i} className="flex items-center gap-3 py-2 pl-4 pr-2">
                <span className={cn("flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-full text-sm font-bold", i === nextIndex ? "bg-sun text-char" : "bg-secondary text-muted-foreground")}>{i + 1}</span>
                <span className="min-w-0 flex-1 py-1.5">
                  <span className="block truncate text-base font-semibold">{d.focus || d.day}</span>
                  <span className="block text-sm text-muted-foreground">{d.exercises?.length || 0} exercises · {countSets(d.exercises)} sets</span>
                </span>
                <IconButton label={`Start ${d.focus || d.day}`} disabled={!d.exercises?.length} onClick={() => start(d, plan)}><Play className="fill-current" /></IconButton>
              </div>
            ))}
          </Card>
        </Section>
      )}
    </>
  );
}

function PlanRow({ plan, by, following, locked, onClick }) {
  return (
    <button onClick={onClick} className="flex w-full items-center gap-3 p-4 text-left active:bg-secondary/60">
      <span className="min-w-0 flex-1">
        <span className="block truncate text-base font-bold">{plan.name}</span>
        <span className="block text-sm text-muted-foreground">{by ? `${by} · ` : ""}{planSize(plan)}</span>
      </span>
      {following
        ? <span className="flex items-center gap-1 text-sm font-semibold text-leaf"><Check className="h-4 w-4" strokeWidth={3} />Following</span>
        : locked ? <ProBadge /> : <ChevronRight className="h-5 w-5 flex-shrink-0 text-muted-foreground" />}
    </button>
  );
}

export default function Workouts() {
  const [tab, setTab] = useState("plan");
  const [formOpen, setFormOpen] = useState(false);
  const [editWorkout, setEditWorkout] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null); // { table, id, title }
  const [sheet, setSheet] = useState(null); // { plan, kind: "mine" | "ready" | "shared" }
  const [editorOpen, setEditorOpen] = useState(false);
  const [editPlan, setEditPlan] = useState(null);
  const queryClient = useQueryClient();
  const { user, isPremium } = useAuth();
  const { openUpgrade, upgradeModal } = useUpgradeModal();
  const { start, plan: activePlan, followPlan, stopPlan } = useWorkoutSession();
  const { data: workouts = [], isLoading } = useWorkouts();
  const { data: myPlans = [], isLoading: plansLoading } = useMyPlans();

  const { data: sharedPosts = [] } = useQuery({
    queryKey: ["community_plans"],
    queryFn: async () => {
      const { data, error } = await supabase.from("posts").select("*").eq("post_type", "workout_plan").order("created_at", { ascending: false }).limit(20);
      if (error) throw error;
      return (data || []).filter((p) => p.plan_data);
    },
  });

  const deleteMutation = useMutation({
    mutationFn: ({ table, id }) => saveRow({ table, userId: user.id, type: "delete", id }),
    onSuccess: (_, { table, id }) => {
      if (activePlan?.id === id) stopPlan();
      toast.success(table === "workouts" ? "Workout deleted" : "Plan deleted");
    },
    onError: () => toast.error("Couldn't delete that. Try again."),
    onSettled: () => setDeleteTarget(null),
  });

  const shareMutation = useMutation({
    mutationFn: async (plan) => {
      const { error } = await supabase.from("posts").insert({
        post_type: "workout_plan",
        plan_data: { name: plan.name, description: plan.description, days: plan.days },
        content: plan.name + (plan.description ? ": " + plan.description : ""),
        user_id: user.id,
        author_name: user.full_name || "Tribe member",
        author_image: user.profile_image || "",
      });
      if (error) throw error;
      await supabase.from("workout_plans").update({ is_public: true }).eq("id", plan.id);
    },
    onSuccess: () => {
      for (const key of ["posts", "community_plans", "workout_plans"]) queryClient.invalidateQueries({ queryKey: [key] });
      toast.success("Plan shared with the tribe");
      setSheet(null);
    },
    onError: () => toast.error("Couldn't share that plan. Try again."),
  });

  const copyMutation = useMutation({
    mutationFn: (plan) => saveRow({ table: "workout_plans", userId: user.id, type: "insert", row: { name: plan.name, description: plan.description, days: plan.days, is_public: false } }),
    onSuccess: () => {
      toast.success("Saved to your plans");
      setSheet(null);
    },
    onError: () => toast.error("Couldn't save that plan. Try again."),
  });

  const openEditor = (plan = null) => { setSheet(null); setEditPlan(plan); setEditorOpen(true); };
  const openForm = (workout = null) => { setEditWorkout(workout); setFormOpen(true); };
  const follow = (plan) => { followPlan(plan); setSheet(null); toast.success("Your next workout is ready"); };
  const own = sheet?.kind === "mine";
  const isActive = (plan) => activePlan?.id === plan.id;
  // A programme someone already follows stays theirs if Pro ends
  const isLocked = (plan) => !!plan?.pro && !isPremium && !isActive(plan);
  const sheetLocked = isLocked(sheet?.plan);

  return (
    <Screen>
      <ScreenHeader title="Train">
        {tab === "history" && <Button size="sm" onClick={() => openForm()}><Plus />Log workout</Button>}
        {tab === "plan" && <Button size="sm" variant="secondary" onClick={() => openEditor()}><Plus />New plan</Button>}
      </ScreenHeader>
      <Segments items={TABS} value={tab} onChange={setTab} />

      {tab === "plan" && (
        <>
          <CurrentPlan onOpen={(plan) => setSheet({ plan, kind: myPlans.some((p) => p.id === plan.id) ? "mine" : "ready" })} />
          {!activePlan && (
            <div className="rounded-[24px] bg-sun p-5 text-char">
              <h2 className="font-title text-[23px] leading-[1.15]">Pick a plan. Stick to it.</h2>
              <p className="mt-1.5 text-[15px]">Follow one below and your next workout is always one tap away.</p>
            </div>
          )}
          {plansLoading ? <Loading /> : (
            <Section title="Your plans">
              {myPlans.length ? (
                <Card className="divide-y divide-char/10">
                  {myPlans.map((p) => <PlanRow key={p.id} plan={p} following={isActive(p)} onClick={() => setSheet({ plan: p, kind: "mine" })} />)}
                </Card>
              ) : (
                <button onClick={() => openEditor()} className="flex w-full items-center gap-3 rounded-3xl border-[1.5px] border-dashed border-char/20 p-4 text-left text-[15px] font-semibold active:bg-card">
                  <Plus className="h-5 w-5 text-primary" />Build your own plan
                </button>
              )}
            </Section>
          )}
          <Section title="Ready-made plans">
            <Card className="divide-y divide-char/10">
              {READY_MADE_PLANS.map((p) => <PlanRow key={p.id} plan={p} following={isActive(p)} locked={isLocked(p)} onClick={() => setSheet({ plan: p, kind: "ready" })} />)}
            </Card>
          </Section>
          {sharedPosts.length > 0 && (
            <Section title="Shared by the tribe">
              <Card className="divide-y divide-char/10">
                {sharedPosts.map((p) => <PlanRow key={p.id} plan={p.plan_data} by={p.author_name} onClick={() => setSheet({ plan: p.plan_data, kind: "shared" })} />)}
              </Card>
            </Section>
          )}
        </>
      )}

      {tab === "history" && (isLoading ? <Loading /> : (
        <WorkoutHistory
          workouts={workouts}
          onEdit={openForm}
          onDelete={(w) => setDeleteTarget({ table: "workouts", id: w.id, title: "Delete this workout?" })}
          onBrowse={() => setTab("plan")}
        />
      ))}

      {tab === "progress" && (isLoading ? <Loading /> : <WorkoutProgress workouts={workouts} />)}

      <PlanSheet
        plan={sheet?.plan}
        following={sheet && isActive(sheet.plan)}
        onClose={() => setSheet(null)}
        onUnlock={sheetLocked ? () => { setSheet(null); openUpgrade(); } : undefined}
        onStart={sheet?.kind !== "shared" && !sheetLocked ? (day, plan) => { setSheet(null); start(day, plan); } : undefined}
        onFollow={sheet?.kind !== "shared" && !sheetLocked ? follow : undefined}
        onStop={() => { stopPlan(); setSheet(null); }}
        onEdit={own ? openEditor : undefined}
        onShare={(plan) => shareMutation.mutate(plan)}
        onDelete={(plan) => { setSheet(null); setDeleteTarget({ table: "workout_plans", id: plan.id, title: "Delete this plan?" }); }}
        onCopy={sheet?.kind === "shared" ? (plan) => copyMutation.mutate(plan) : undefined}
        busy={shareMutation.isPending || copyMutation.isPending}
      />
      {upgradeModal}
      <WorkoutFormDialog open={formOpen} onOpenChange={setFormOpen} editWorkout={editWorkout} />
      <PlanEditor open={editorOpen} onClose={() => { setEditorOpen(false); setEditPlan(null); }} editPlan={editPlan} />
      <Confirm
        open={!!deleteTarget}
        onClose={() => setDeleteTarget(null)}
        title={deleteTarget?.title}
        text="You can't undo this."
        onConfirm={() => deleteMutation.mutate(deleteTarget)}
      />
    </Screen>
  );
}
