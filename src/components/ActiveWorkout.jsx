import { useEffect, useRef, useState } from "react";
import { ArrowUp, Check, ChevronLeft, ChevronRight, Flame, Minus, PlayCircle, Plus, X } from "lucide-react";
import { useMutation } from "@tanstack/react-query";
import { toast } from "sonner";
import { saveRow } from "@/lib/offline";
import { useAuth } from "@/lib/AuthContext";
import { useWorkouts } from "@/hooks/useTribeData";
import { useLightStatusBar } from "@/hooks/useStatusBar";
import { saveWorkoutDraft, clearWorkoutDraft, resumeStartTime } from "@/lib/workoutDraft";
import { buildWorkoutNotes, personalBests, setText, volumeKg, warmupSets, workingLogs } from "@/lib/workouts";
import { localDate } from "@/lib/nutrition";
import { celebrate, tap } from "@/lib/haptics";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import Lesson from "@/components/Lesson";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { lessonFor } from "@/lib/courses";
import ShareDay from "@/components/ShareDay";
import Sky from "@/components/Sky";

// Returns last session weight (kg) and whether progression is available — does NOT auto-apply
function getSuggested(exercise, history) {
  for (const w of history) {
    const found = w.exercises?.find(e => e.name?.toLowerCase() === exercise.name?.toLowerCase());
    // Older workouts stored skipped exercises with 0 sets; ignore those
    if (found && found.sets > 0) {
      const didComplete = w.notes?.includes(`PO_COMPLETE:${exercise.name}`);
      return {
        weight: found.weight_lbs || 0, // stored as kg despite field name
        reps: found.reps || exercise.reps_target,
        isProgression: didComplete,
        setLogs: workingLogs(found),
        warmups: (found.set_logs || []).filter((s) => s.warmup),
      };
    }
  }
  return { weight: 0, reps: exercise.reps_target, isProgression: false, setLogs: [], warmups: [] };
}

// Warm-ups start at last time's warm-up weight, or about half the working weight.
// Every set is { reps, weight, done }, plus warmup or failure where they apply.
function plannedSets(exercise, last) {
  const reps = last.reps || exercise.reps_target;
  const half = Math.round(last.weight / 2 / 2.5) * 2.5;
  const warmups = Array.from({ length: warmupSets(exercise) }, (_, i) => {
    const before = last.warmups[i];
    return { reps: before?.reps || exercise.reps_target, weight: before?.weight_kg ?? half, done: false, warmup: true };
  });
  const working = Array.from({ length: exercise.sets }, () => ({ reps, weight: last.weight || 0, done: false, failure: !!exercise.to_failure }));
  return [...warmups, ...working];
}

function planText(exercise) {
  const warmups = warmupSets(exercise);
  const sets = `${exercise.sets} ${exercise.sets === 1 ? "set" : "sets"}${exercise.reps ? ` of ${exercise.reps}` : ""}${exercise.to_failure ? " to failure" : ""}`;
  return [warmups ? `${warmups} warm-up${warmups > 1 ? "s" : ""}, then ${sets}` : sets, exercise.rest && `rest ${exercise.rest}`].filter(Boolean).join(" · ");
}

// "8-10" aims for the top of the range
function parseReps(repsStr) {
  const numbers = String(repsStr || "").match(/\d+/g);
  return { target: numbers ? Number(numbers[numbers.length - 1]) : 10 };
}

function parseRestSeconds(rest) {
  const n = parseInt(rest) || 60;
  return rest?.includes("min") ? n * 60 : n;
}

function formatTime(s) {
  const h = Math.floor(s / 3600);
  const mm = Math.floor((s % 3600) / 60);
  const ss = String(s % 60).padStart(2, "0");
  return h ? `${h}:${String(mm).padStart(2, "0")}:${ss}` : `${mm}:${ss}`;
}

const kg = (n) => `${Number(n) || 0} kg`;

function RestBar({ until, total, onDone, onAdd }) {
  const [now, setNow] = useState(Date.now());
  const left = Math.max(0, Math.ceil((until - now) / 1000));

  // Counts against the clock, so it stays right when the phone was locked
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(t);
  }, []);
  useEffect(() => {
    if (left > 0) return;
    celebrate();
    onDone();
  }, [left === 0]);

  return (
    <div className="relative mb-3 overflow-hidden rounded-2xl bg-char text-bone">
      <div className="absolute inset-y-0 left-0 bg-white/15 transition-[width] duration-300 ease-linear" style={{ width: `${Math.min(100, (left / total) * 100)}%` }} />
      <div className="relative flex h-14 items-center gap-1 pl-4 pr-2">
        <span className="text-[15px] font-semibold">Rest</span>
        <span role="timer" className="ml-2 flex-1 font-title text-[21px] tabular-nums text-sun">{formatTime(left)}</span>
        <button onClick={onAdd} className="h-10 rounded-full px-3 text-sm font-semibold active:bg-white/10">+15 s</button>
        <button onClick={onDone} className="h-10 rounded-full px-3 text-sm font-semibold active:bg-white/10">Skip</button>
      </div>
    </div>
  );
}

function Stepper({ label, value, step, min, onChange, decimal }) {
  const change = (by) => { tap(); onChange(Math.max(min, Math.round(((Number(value) || 0) + by) * 100) / 100)); };
  return (
    <div className="min-w-0 flex-1 text-center">
      <input
        aria-label={label}
        type="number"
        inputMode={decimal ? "decimal" : "numeric"}
        value={value || ""}
        placeholder="0"
        onFocus={(e) => e.target.select()}
        onChange={(e) => onChange((decimal ? parseFloat(e.target.value) : parseInt(e.target.value)) || 0)}
        className="w-full bg-transparent text-center font-title text-[46px] leading-none tabular-nums placeholder:text-char/25 focus:text-primary focus:outline-none"
      />
      <p className="mt-1 text-sm font-medium text-muted-foreground">{label}</p>
      <div className="mt-3 flex justify-center gap-2">
        <button aria-label={`Less ${label}`} onClick={() => change(-step)} className="flex h-12 flex-1 items-center justify-center rounded-2xl bg-secondary transition active:scale-95"><Minus className="h-5 w-5" /></button>
        <button aria-label={`More ${label}`} onClick={() => change(step)} className="flex h-12 flex-1 items-center justify-center rounded-2xl bg-secondary transition active:scale-95"><Plus className="h-5 w-5" /></button>
      </div>
    </div>
  );
}

function Summary({ day, elapsed, saved, bests, onClose }) {
  const sets = saved.reduce((n, e) => n + e.sets, 0);
  const volume = Math.round(volumeKg(saved));
  return (
    <div className="fixed inset-0 z-[60] flex flex-col overflow-y-auto bg-char text-bone animate-in fade-in duration-500">
      <div className="relative h-[42dvh] min-h-[280px] flex-shrink-0 overflow-hidden">
        <Sky progress={1} sunX={0.5} horizon={0.36} fade={0.3} className="absolute inset-0" />
      </div>
      <div className="mx-auto flex w-full max-w-lg flex-1 flex-col px-5" style={{ paddingBottom: "max(1.5rem, env(safe-area-inset-bottom))" }}>
        <h1 className="relative -mt-4 font-title text-[36px] leading-[1.12]">Workout done</h1>
        <p className="mt-1 text-base text-bone/80">{day.focus || day.day}</p>
        <dl className="mt-6 grid grid-cols-3 gap-3 border-y border-white/15 py-4">
          {[[formatTime(elapsed), "time"], [sets, sets === 1 ? "set" : "sets"], [volume.toLocaleString(), "kg lifted"]].map(([value, label]) => (
            <div key={label} className="flex flex-col-reverse">
              <dt className="text-sm text-bone/75">{label}</dt>
              <dd className="font-title text-2xl tabular-nums">{value}</dd>
            </div>
          ))}
        </dl>
        {bests.length > 0 && (
          <div className="mt-5 rounded-3xl bg-sun p-4 text-char">
            <h2 className="text-[15px] font-bold">{bests.length === 1 ? "New best weight" : "New best weights"}</h2>
            <ul className="mt-1 space-y-1">
              {bests.map((b) => (
                <li key={b.name} className="flex justify-between gap-3 text-[15px]"><span className="truncate">{b.name}</span><span className="font-bold tabular-nums">{kg(b.kg)}</span></li>
              ))}
            </ul>
          </div>
        )}
        <div className="mt-auto grid gap-2 pt-6">
          <ShareDay variant="sun" className="w-full" onPosted={onClose} />
          <Button size="lg" className="w-full bg-white/10 text-bone" onClick={onClose}>Done</Button>
        </div>
      </div>
    </div>
  );
}

export default function ActiveWorkout({ plan, day, draft, onSaved, onClose }) {
  const { user, isPremium } = useAuth();
  const { data: history = [] } = useWorkouts();
  const [exIdx, setExIdx] = useState(draft?.exIdx ?? 0);
  const [startTime] = useState(() => resumeStartTime(draft));
  const [elapsed, setElapsed] = useState(() => Math.floor((Date.now() - startTime) / 1000));
  const [rest, setRest] = useState(null); // { until, total }
  const [logs, setLogs] = useState(draft?.logs ?? {}); // { [exIdx]: [{ reps, weight, done }] }
  const [progressionPrompted, setProgressionPrompted] = useState(draft?.progressionPrompted ?? {});
  const [summary, setSummary] = useState(null);
  const [lessonOpen, setLessonOpen] = useState(false);
  const swipeStart = useRef(null);
  const activeCard = useRef(null);
  useLightStatusBar("#1f4e5f");

  useEffect(() => {
    if (summary) return;
    const t = setInterval(() => setElapsed(Math.floor((Date.now() - startTime) / 1000)), 1000);
    return () => clearInterval(t);
  }, [summary, startTime]);

  // Save progress after every change, once something has been logged
  useEffect(() => {
    if (!user?.id || summary || Object.keys(logs).length === 0) return;
    saveWorkoutDraft(user.id, { plan, day, startTime, exIdx, logs, progressionPrompted });
  }, [user?.id, summary, plan, day, startTime, exIdx, logs, progressionPrompted]);

  const saveMutation = useMutation({
    mutationFn: (row) => saveRow({ table: "workouts", userId: user.id, type: "insert", row }),
    // Taken first, because a saved workout joins the history straight away
    onMutate: () => personalBests(history),
    onSuccess: (_, data, before) => {
      const bests = Object.entries(personalBests([data])).filter(([key, b]) => before[key] && b.kg > before[key].kg).map(([, b]) => b);
      clearWorkoutDraft(user.id);
      onSaved?.();
      celebrate();
      setSummary({ saved: data.exercises, bests });
    },
    onError: () => toast.error("Couldn't save. Your sets are kept on this phone, so try again."),
  });

  const exercises = day.exercises.map((ex) => {
    const { target } = parseReps(ex.reps);
    return { ...ex, sets: Math.max(1, parseInt(ex.sets) || 1), reps_target: target || 10 };
  });
  const current = exercises[exIdx];
  const lesson = lessonFor(current.name, isPremium);
  const last = getSuggested(current, history);
  const sets = logs[exIdx] || plannedSets(current, last);
  const activeSet = sets.findIndex((s) => !s.done);
  const allDone = (i) => !!logs[i]?.length && logs[i].every((s) => s.done);
  // Ready for more weight once every working set reached the top of the rep range
  const hitTarget = (i) => allDone(i) && logs[i].filter((s) => !s.warmup).every((s) => s.reps >= exercises[i].reps_target);
  const working = sets.filter((s) => !s.warmup).length;
  const warmups = sets.length - working;
  const setName = (i) => (sets[i].warmup ? (warmups > 1 ? `Warm-up ${i + 1}` : "Warm-up") : `Set ${i + 1 - warmups}`);
  const isLast = exIdx === exercises.length - 1;
  const showProgression = last.isProgression && last.weight > 0 && !progressionPrompted[exIdx] && !logs[exIdx];

  const setSets = (next) => setLogs((prev) => ({ ...prev, [exIdx]: next }));

  // A new weight carries over to the sets of the same kind still to come
  const updateActive = (field, value) => setSets(sets.map((s, i) =>
    i === activeSet || (field === "weight" && i > activeSet && !s.done && !s.warmup === !sets[activeSet].warmup) ? { ...s, [field]: value } : s));

  // On small phones the rest timer would cover the next set, so bring it to the top
  const setsDone = sets.filter((s) => s.done).length;
  useEffect(() => {
    if (setsDone > 0) activeCard.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [setsDone]);

  const finishSet = () => {
    tap();
    setSets(sets.map((s, i) => (i === activeSet ? { ...s, done: true } : s)));
    if (sets.filter((s) => !s.done).length > 1) {
      const total = parseRestSeconds(current.rest);
      setRest({ until: Date.now() + total * 1000, total });
    }
  };
  const undoSet = (i) => { setRest(null); setSets(sets.map((s, j) => (j === i ? { ...s, done: false } : s))); };
  const addSet = () => setSets([...sets, { ...sets[sets.length - 1], done: false }]);
  const skipWarmup = () => { tap(); setSets(sets.filter((s) => !s.warmup || s.done)); };
  const removeSet = () => setSets(sets.slice(0, -1));

  const answerProgression = (accept) => {
    if (accept) setSets(sets.map((s) => (s.warmup ? s : { ...s, weight: last.weight + 2.5 })));
    setProgressionPrompted((prev) => ({ ...prev, [exIdx]: true }));
  };

  const goTo = (i) => {
    if (i < 0 || i >= exercises.length || i === exIdx) return;
    setRest(null);
    setExIdx(i);
  };

  const handleTouchEnd = (e) => {
    if (!swipeStart.current) return;
    const dx = swipeStart.current.x - e.changedTouches[0].clientX;
    const dy = swipeStart.current.y - e.changedTouches[0].clientY;
    if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5) goTo(exIdx + (dx > 0 ? 1 : -1));
    swipeStart.current = null;
  };

  const handleFinish = () => {
    const saved = exercises.map((ex, i) => {
      const logged = (logs[i] || []).filter((s) => s.done);
      const done = logged.filter((s) => !s.warmup);
      const lastSet = done[done.length - 1];
      return {
        name: ex.name,
        sets: done.length,
        reps: lastSet?.reps || ex.reps_target,
        weight_lbs: lastSet?.weight || 0, // holds kilograms, despite its name
        set_logs: logged.map(({ reps, weight, warmup, failure }) => ({
          reps, weight_kg: weight, ...(warmup && { warmup: true }), ...(failure && !warmup && { failure: true }),
        })),
      };
    }).filter((ex) => ex.sets > 0);

    if (saved.length === 0) {
      toast(Object.values(logs).some((l) => l.some((s) => s.done)) ? "Finish at least one set after your warm-up first." : "Finish at least one set first.");
      return;
    }
    saveMutation.mutate({
      date: localDate(),
      workout_type: "strength",
      duration_minutes: Math.round(elapsed / 60),
      notes: buildWorkoutNotes(day.focus || day.day, exercises.filter((_, i) => hitTarget(i)).map((ex) => ex.name)),
      exercises: saved,
    });
  };

  if (summary) return <Summary day={day} elapsed={elapsed} {...summary} onClose={onClose} />;

  return (
    <div
      className="fixed inset-0 z-[60] flex select-none flex-col bg-sea bg-[radial-gradient(90%_260px_at_85%_0,rgb(255_210_63/0.16),transparent)] text-bone duration-500 ease-sheet animate-in slide-in-from-bottom"
      onTouchStart={(e) => { swipeStart.current = { x: e.touches[0].clientX, y: e.touches[0].clientY }; }}
      onTouchEnd={handleTouchEnd}
    >
      <div className="mx-auto w-full max-w-lg flex-shrink-0 px-5 pb-5" style={{ paddingTop: "max(0.75rem, env(safe-area-inset-top))" }}>
        <div className="-mx-2 flex items-center justify-between">
          <button aria-label="Leave workout" onClick={onClose} className="flex h-11 w-11 items-center justify-center rounded-full active:bg-white/10"><X className="h-6 w-6" /></button>
          <span className="text-base font-bold tabular-nums">{formatTime(elapsed)}</span>
          <button onClick={handleFinish} disabled={saveMutation.isPending} className="h-11 rounded-full px-3 text-[15px] font-semibold active:bg-white/10 disabled:opacity-50">Finish</button>
        </div>

        <div className="mt-1 flex gap-1.5">
          {exercises.map((ex, i) => (
            <button key={i} onClick={() => goTo(i)} aria-label={`Go to ${ex.name}`} className="flex h-6 flex-1 items-center">
              <span className={cn("h-1 w-full rounded-full transition-colors duration-500", allDone(i) ? "bg-sun" : i === exIdx ? "bg-bone" : "bg-white/20")} />
            </button>
          ))}
        </div>

        <p className="mt-2 text-sm font-semibold text-bone/75">Exercise {exIdx + 1} of {exercises.length}</p>
        <h1 className="mt-1 line-clamp-2 font-title text-[28px] leading-[1.15]">{current.name}</h1>
        <p className="mt-1.5 text-[15px] text-bone/80">
          {planText(current)}
        </p>
        {current.notes && <p className="mt-0.5 text-[15px] text-bone/80">{current.notes}</p>}
        {lesson && <button onClick={() => setLessonOpen(true)} className="-mb-2 flex h-11 items-center gap-1.5 text-[15px] font-semibold text-sun"><PlayCircle className="h-5 w-5" />How to do it</button>}
      </div>

      <div className="flex-1 overflow-y-auto rounded-t-[26px] bg-background text-foreground">
        <div key={exIdx} className="settle mx-auto max-w-lg space-y-3 px-5 py-5">
          {last.setLogs.length > 0 && (
            <p className="px-1 text-[15px] text-muted-foreground">
              Last time: <span className="font-semibold text-foreground">{last.setLogs.map(setText).join(", ")}</span>. Beat it.
            </p>
          )}

          {showProgression && (
            <div className="rounded-3xl bg-sun p-4 text-char">
              <p className="flex items-start gap-2 text-[15px] font-semibold"><ArrowUp className="mt-0.5 h-5 w-5 flex-shrink-0" />You hit every set at {kg(last.weight)}. Go heavier?</p>
              <div className="mt-3 flex gap-2">
                <Button size="sm" className="flex-1 bg-char text-bone" onClick={() => answerProgression(true)}>Use {kg(last.weight + 2.5)}</Button>
                <Button size="sm" className="flex-1 bg-char/10 text-char" onClick={() => answerProgression(false)}>Stay at {kg(last.weight)}</Button>
              </div>
            </div>
          )}

          <ol className="space-y-2" data-testid="sets">
            {sets.map((set, i) => {
              if (i === activeSet) return (
                <li key={i} ref={activeCard} className="scroll-mt-3 rounded-3xl bg-card shadow-card p-5">
                  <p className="mb-3 text-center text-[15px] font-bold">{set.warmup ? setName(i) : `${setName(i)} of ${working}`}</p>
                  <div className="flex gap-5">
                    <Stepper label="kg" value={set.weight} step={2.5} min={0} decimal onChange={(v) => updateActive("weight", v)} />
                    <Stepper label="reps" value={set.reps} step={1} min={1} onChange={(v) => updateActive("reps", v)} />
                  </div>
                  {set.warmup
                    ? <button onClick={skipWarmup} className="mx-auto -mb-2 mt-2 block h-11 px-3 text-sm font-semibold text-muted-foreground">Skip the warm-up</button>
                    : (
                      <button role="switch" aria-checked={!!set.failure} onClick={() => { tap(); updateActive("failure", !set.failure); }} className={cn("mt-4 flex h-12 w-full items-center justify-center gap-2 rounded-2xl text-[15px] font-semibold", set.failure ? "bg-primary text-bone" : "bg-secondary text-muted-foreground")}>
                        <Flame className="h-5 w-5" />{set.failure ? "To failure" : "Not to failure"}
                      </button>
                    )}
                </li>
              );
              return (
                <li key={i} className={cn("flex h-14 items-center gap-3 rounded-2xl px-4", set.done ? "bg-card" : "border-[1.5px] border-char/10")}>
                  <span className={cn("flex h-7 w-7 items-center justify-center rounded-full text-sm font-bold", set.done ? "bg-leaf text-bone" : "bg-secondary text-muted-foreground")}>
                    {set.done ? <Check className="h-4 w-4" strokeWidth={3} /> : set.warmup ? "W" : i + 1 - warmups}
                  </span>
                  <span className={cn("flex-1 text-base font-semibold tabular-nums", !set.done && "text-muted-foreground")}>{set.weight > 0 ? `${kg(set.weight)} × ${set.reps}` : `${set.reps} reps`}{set.warmup && <span className="ml-2 text-sm font-medium text-muted-foreground">warm-up</span>}</span>
                  {set.failure && <Flame role="img" aria-label="To failure" className={cn("h-5 w-5 flex-shrink-0", set.done ? "text-primary" : "text-char/30")} />}
                  {set.done && <button onClick={() => undoSet(i)} className="-mr-2 h-11 px-2 text-sm font-semibold text-muted-foreground">Undo</button>}
                </li>
              );
            })}
          </ol>
          <div className="flex justify-center gap-6">
            <button onClick={addSet} className="h-11 text-sm font-semibold text-muted-foreground">Add a set</button>
            {working > 1 && !sets[sets.length - 1].done && <button onClick={removeSet} className="h-11 text-sm font-semibold text-muted-foreground">Remove a set</button>}
          </div>
        </div>
      </div>

      <div className="flex-shrink-0 bg-background text-foreground">
        <div className="mx-auto max-w-lg px-5 pt-2" style={{ paddingBottom: "max(1rem, env(safe-area-inset-bottom))" }}>
          {rest && <RestBar key={exIdx} {...rest} onDone={() => setRest(null)} onAdd={() => setRest((r) => ({ until: r.until + 15000, total: r.total + 15 }))} />}
          <div className="flex items-center gap-2">
            <Button variant="secondary" size="icon" className="h-14 w-14" aria-label="Previous exercise" disabled={exIdx === 0} onClick={() => goTo(exIdx - 1)}><ChevronLeft /></Button>
            {activeSet >= 0
              ? <Button size="lg" className="flex-1" onClick={finishSet}><Check strokeWidth={3} />{setName(activeSet)} done</Button>
              : isLast
                ? <Button size="lg" className="flex-1" disabled={saveMutation.isPending} onClick={handleFinish}>Finish workout</Button>
                : <Button size="lg" className="min-w-0 flex-1" onClick={() => goTo(exIdx + 1)}><span className="truncate">Next: {exercises[exIdx + 1].name}</span></Button>}
            <Button variant="secondary" size="icon" className="h-14 w-14" aria-label="Next exercise" disabled={isLast} onClick={() => goTo(exIdx + 1)}><ChevronRight /></Button>
          </div>
        </div>
      </div>
      <Dialog open={lessonOpen && !!lesson} onOpenChange={setLessonOpen}>
        <DialogContent>{lesson && <Lesson lesson={lesson} />}</DialogContent>
      </Dialog>
    </div>
  );
}
