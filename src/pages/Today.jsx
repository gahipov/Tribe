import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { format, subDays } from "date-fns";
import { Check, Minus, Play, Plus } from "lucide-react";
import { useAuth } from "@/lib/AuthContext";
import { useMeals, useWorkouts } from "@/hooks/useTribeData";
import { useCrew, useShareLockedIn } from "@/hooks/useCrew";
import { useLightStatusBar } from "@/hooks/useStatusBar";
import { useWorkoutSession } from "@/lib/workoutSession";
import { HABITS, WATER_STEPS, isHabitDone, lockedCount, useDayLog } from "@/lib/dayLog";
import { DEFAULT_PROTEIN_GOAL, localDate, sumProtein } from "@/lib/nutrition";
import { countSets, isMovement, workoutTitle } from "@/lib/workouts";
import { celebrate, tap } from "@/lib/haptics";
import { cn } from "@/lib/utils";
import { Avatar, IconButton, Section } from "@/components/Screen";
import { Button } from "@/components/ui/button";
import LogMealDialog from "@/components/LogMealDialog";
import Crew from "@/components/Crew";
import MoveCard from "@/components/MoveCard";
import { Bar, Count, Tick } from "@/components/Motion";
import ShareDay from "@/components/ShareDay";
import Sky from "@/components/Sky";
import { TribeLogo } from "@/components/TribeLogo";

function NextWorkout({ todaysWorkout }) {
  const { draft, nextDay, plan, start, resume, discard } = useWorkoutSession();
  const navigate = useNavigate();

  let label, title, meta, action;
  if (draft) {
    label = "Unfinished workout";
    title = draft.day.focus || draft.day.day;
    action = { text: "Resume", name: "Resume workout", onClick: resume };
  } else if (todaysWorkout) {
    label = "Today's workout is done";
    title = workoutTitle(todaysWorkout);
    meta = nextDay && `Next up: ${nextDay.focus || nextDay.day}`;
  } else if (nextDay) {
    label = "Next workout";
    title = nextDay.focus || nextDay.day;
    meta = `${nextDay.exercises?.length || 0} exercises · ${countSets(nextDay.exercises)} sets`;
    action = { text: "Start", name: "Start workout", onClick: () => start(nextDay, plan), disabled: !nextDay.exercises?.length };
  } else {
    label = "Workout";
    title = "Pick a plan";
    action = { text: "Choose", name: "Choose a plan", onClick: () => navigate("/workouts") };
  }

  return (
    <div className="flex items-center gap-3 rounded-[24px] bg-card p-5 shadow-card">
      <div className="min-w-0 flex-1">
        <p className="flex items-center gap-1.5 text-sm font-medium text-muted-foreground">
          {todaysWorkout && !draft && <Check className="h-4 w-4 text-leaf" strokeWidth={3} />}{label}
        </p>
        <h2 className="mt-0.5 line-clamp-2 font-title text-[23px] leading-[1.15]">{title}</h2>
        {meta && <p className="mt-0.5 truncate text-[15px] text-muted-foreground">{meta}</p>}
        {draft && <button onClick={discard} className="-mb-2 h-10 text-sm font-semibold text-muted-foreground">Discard</button>}
      </div>
      {action && (
        <Button className="flex-shrink-0" aria-label={action.name} disabled={action.disabled} onClick={action.onClick}>
          {action.text !== "Choose" && <Play className="fill-current" />}{action.text}
        </Button>
      )}
    </div>
  );
}

const rowStyle = "flex min-h-[60px] w-full items-center gap-4 px-4 py-2.5 text-left";

function RowText({ habit, done, detail, share }) {
  const { icon: Icon, label } = habit;
  return (
    <>
      <Icon className={cn("h-[22px] w-[22px] flex-shrink-0 transition-opacity duration-300", done && "opacity-40")} strokeWidth={1.8} />
      <span className="min-w-0 flex-1">
        <span className="flex items-baseline justify-between gap-2">
          <span className={cn("text-base font-medium leading-tight transition-colors duration-300", done && "text-muted-foreground")}>{label}</span>
          {detail && <span className="flex-shrink-0 text-sm tabular-nums text-muted-foreground">{detail}</span>}
        </span>
        {detail && !done && <span className="mt-2 block"><Bar share={share} /></span>}
      </span>
    </>
  );
}

function TickRow({ habit, done, onToggle }) {
  return (
    <button role="checkbox" aria-checked={done} onClick={onToggle} className={cn(rowStyle, "transition-colors active:bg-secondary/60")}>
      <RowText habit={habit} done={done} />
      <Tick done={done} />
    </button>
  );
}

// Protein and water fill up over the day, so they get a button that adds to them
function AmountRow({ habit, done, detail, share, add, addName, onAdd, onRemove }) {
  return (
    <div className={rowStyle}>
      <RowText habit={habit} done={done} detail={detail} share={share} />
      {onRemove && <IconButton label="Take half a litre off" className="-mr-1 text-muted-foreground" onClick={onRemove}><Minus /></IconButton>}
      {done
        ? <Tick done />
        : <button aria-label={addName} onClick={onAdd} className="flex h-10 flex-shrink-0 items-center gap-1 rounded-xl bg-secondary pl-2.5 pr-3.5 text-sm font-semibold transition active:scale-95"><Plus className="h-4 w-4" strokeWidth={2.5} />{add}</button>}
    </div>
  );
}

function WeekStrip({ days }) {
  const full = days.filter((d) => d.count === HABITS.length).length;
  return (
    <Section title="Last 7 days" action={<span className="text-sm font-medium text-muted-foreground">{full} fully locked in</span>}>
      <ol className="flex justify-between rounded-3xl bg-card shadow-card px-4 py-4">
        {days.map(({ date, count, isToday }) => {
          const all = count === HABITS.length;
          return (
            <li key={date.toISOString()} className="flex flex-col items-center gap-2" aria-label={`${format(date, "EEEE")}: ${count} of ${HABITS.length}`}>
              <span
                className="flex h-9 w-9 items-center justify-center rounded-full"
                style={{ background: all ? "#ffd23f" : `conic-gradient(#ffd23f ${(count / HABITS.length) * 360}deg, hsl(var(--secondary)) 0)` }}
              >
                <span className={cn("flex items-center justify-center rounded-full text-[13px] font-bold tabular-nums", all ? "text-char" : "h-[30px] w-[30px] bg-card")}>
                  {all ? <Check className="h-4 w-4" strokeWidth={3} /> : count || ""}
                </span>
              </span>
              <span className={cn("text-xs", isToday ? "font-bold" : "text-muted-foreground")}>{format(date, "EEEEE")}</span>
            </li>
          );
        })}
      </ol>
    </Section>
  );
}

export default function Today() {
  const { user } = useAuth();
  const { data: loadedMeals } = useMeals();
  const meals = loadedMeals || [];
  const crew = useCrew();
  const { data: workouts = [] } = useWorkouts();
  const [log, update] = useDayLog(user?.id);
  const [mealOpen, setMealOpen] = useState(false);
  useLightStatusBar("#6b1c1c");

  const now = new Date();
  const today = localDate(now);
  const goal = user?.protein_goal || DEFAULT_PROTEIN_GOAL;
  const proteinOn = (date) => sumProtein(meals.filter((m) => m.date === date));
  const protein = proteinOn(today);
  const day = log[today] || {};
  const water = day.water || 0;
  const count = lockedCount(day, protein >= goal);
  const left = HABITS.length - count;
  useShareLockedIn(user?.id, left === 0, !!loadedMeals && !!crew.data);

  const week = Array.from({ length: 7 }, (_, i) => {
    const date = subDays(now, 6 - i);
    const key = localDate(date);
    return { date, isToday: i === 6, count: lockedCount(log[key], proteinOn(key) >= goal) };
  });

  const change = (changes) => {
    update(today, changes);
    if (lockedCount({ ...day, ...changes }, protein >= goal) === HABITS.length) celebrate();
    else tap();
  };

  const renderHabit = (habit) => {
    const done = isHabitDone(habit.id, day, protein >= goal);
    if (habit.id === "protein") {
      return <AmountRow habit={habit} done={done} detail={<><Count value={protein} /> of {goal} g</>} share={protein / goal} add="Meal" addName="Add a meal" onAdd={() => setMealOpen(true)} />;
    }
    if (habit.id === "water") {
      return <AmountRow habit={habit} done={done} detail={`${water * 0.5} of 2 L`} share={water / WATER_STEPS} add="½ L" addName="Add half a litre" onAdd={() => change({ water: water + 1 })} onRemove={water > 0 ? () => change({ water: water - 1 }) : null} />;
    }
    return <TickRow habit={habit} done={done} onToggle={() => change({ [habit.id]: !day[habit.id] })} />;
  };

  return (
    <div>
      {/* The sky melts into the page, and the first card sits on the water */}
      <div className="relative h-[calc(250px+env(safe-area-inset-top))] text-bone md:h-[380px]">
        <Sky progress={count / HABITS.length} horizon={0.42} fade={0.36} sunX={0.74} className="absolute inset-0" />
        <div className="relative mx-auto max-w-lg px-5" style={{ paddingTop: "calc(env(safe-area-inset-top) + 0.875rem)" }}>
          <div className="flex items-center justify-between">
            <TribeLogo className="text-[22px]" boltClassName="text-sun" />
            <Link to="/profile" data-tour="me" aria-label="Your profile" className="rounded-full ring-1 ring-white/50 transition active:scale-95"><Avatar src={user?.profile_image} name={user?.full_name} className="h-9 w-9 bg-white/15 text-sm backdrop-blur-md" /></Link>
          </div>
          <p className="mt-5 text-sm font-medium text-bone/80">{format(now, "EEEE d MMMM")}</p>
          <h1 className="font-title mt-0.5 text-[30px] leading-tight">{left === 0 ? "Locked in" : `${left} ${left === 1 ? "thing" : "things"} left`}</h1>
        </div>
      </div>

      <div className="settle relative mx-auto -mt-16 max-w-lg px-5 pb-10 md:-mt-24">
        <NextWorkout todaysWorkout={workouts.find((w) => w.date === today && !isMovement(w))} />
        <Crew />
        <Section title="Today's checklist" className="mt-5" action={<span className="text-sm font-medium tabular-nums text-muted-foreground">{count} of {HABITS.length} done</span>}>
          <ul className="divide-y divide-char/[0.07] overflow-hidden rounded-[24px] bg-card shadow-card">
            {HABITS.map((h) => <li key={h.id}>{renderHabit(h)}</li>)}
          </ul>
          <ShareDay day={log[today]} className="mt-3 w-full" />
        </Section>
        <MoveCard workouts={workouts} />
        <WeekStrip days={week} />
      </div>
      <LogMealDialog open={mealOpen} onOpenChange={setMealOpen} />
    </div>
  );
}
