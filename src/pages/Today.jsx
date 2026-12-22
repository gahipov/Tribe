import { Link, useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { format, subDays } from "date-fns";
import { Check, ChevronRight, Play } from "lucide-react";
import { supabase } from "@/api/supabaseClient";
import { useAuth } from "@/lib/AuthContext";
import { useMeals, useWorkouts } from "@/hooks/useTribeData";
import { useLightStatusBar } from "@/hooks/useStatusBar";
import { useWorkoutSession } from "@/lib/workoutSession";
import { HABITS, WATER_STEPS, isHabitDone, lockedCount, useDayLog } from "@/lib/dayLog";
import { DEFAULT_PROTEIN_GOAL, localDate, sumProtein } from "@/lib/nutrition";
import { countSets, isMovement, workoutTitle } from "@/lib/workouts";
import { celebrate, tap } from "@/lib/haptics";
import { cn } from "@/lib/utils";
import { Avatar, Section } from "@/components/Screen";
import { Button } from "@/components/ui/button";
import MoveCard from "@/components/MoveCard";
import SunScene from "@/components/SunScene";
import { TribeLogo } from "@/components/TribeLogo";

function greeting(hour) {
  if (hour < 5) return "Evening";
  if (hour < 12) return "Morning";
  if (hour < 18) return "Afternoon";
  return "Evening";
}

function NextWorkout({ todaysWorkout }) {
  const { draft, nextDay, plan, start, resume, discard } = useWorkoutSession();
  const navigate = useNavigate();

  let label, title, meta, action;
  if (draft) {
    label = "Unfinished workout";
    title = draft.day.focus || draft.day.day;
    meta = "Your sets are saved on this phone.";
    action = (
      <div className="flex gap-2">
        <Button variant="sun" size="lg" className="flex-1" onClick={resume}><Play className="fill-current" />Resume workout</Button>
        <Button size="lg" className="bg-white/10 text-bone" onClick={discard}>Discard</Button>
      </div>
    );
  } else if (todaysWorkout) {
    label = "Today's workout is done";
    title = workoutTitle(todaysWorkout);
    meta = [
      todaysWorkout.duration_minutes > 0 && `${todaysWorkout.duration_minutes} min`,
      countSets(todaysWorkout.exercises) > 0 && `${countSets(todaysWorkout.exercises)} sets`,
      nextDay && `next up: ${nextDay.focus || nextDay.day}`,
    ].filter(Boolean).join(" · ");
  } else if (nextDay) {
    label = "Next workout";
    title = nextDay.focus || nextDay.day;
    meta = `${nextDay.day} · ${nextDay.exercises?.length || 0} exercises · ${countSets(nextDay.exercises)} sets`;
    action = <Button variant="sun" size="lg" className="w-full" onClick={() => start(nextDay, plan)} disabled={!nextDay.exercises?.length}><Play className="fill-current" />Start workout</Button>;
  } else {
    label = "Your training";
    title = "Pick a plan";
    meta = "Choose one and your next workout is always here.";
    action = <Button variant="sun" size="lg" className="w-full" onClick={() => navigate("/workouts")}>Choose a plan</Button>;
  }

  return (
    <div className="bg-sea pb-6 text-bone">
      <div className="mx-auto max-w-lg px-5">
        <p className="flex items-center gap-1.5 text-sm font-semibold text-bone/75">
          {todaysWorkout && !draft && <Check className="h-4 w-4 text-sun" strokeWidth={3} />}{label}
        </p>
        <h2 className="mt-1 font-display text-[32px] uppercase leading-[1.1]">{title}</h2>
        {meta && <p className="mt-1 text-[15px] text-bone/80">{meta}</p>}
        {action && <div className="mt-4">{action}</div>}
      </div>
    </div>
  );
}

function HabitTile({ habit, day, done, protein, goal, onTap }) {
  const { icon: Icon, label } = habit;
  const water = day.water || 0;
  const share = habit.id === "protein" ? Math.min(1, protein / goal) : habit.id === "water" ? water / WATER_STEPS : null;
  const detail = habit.id === "protein" ? `${protein} of ${goal} g` : habit.id === "water" ? `${(water * 0.5).toFixed(1)} of 2 L` : null;
  return (
    <button
      onClick={onTap}
      aria-pressed={habit.id === "protein" ? undefined : done}
      className={cn("flex min-h-[124px] flex-col justify-between rounded-3xl p-4 text-left transition duration-200 active:scale-[0.97]", done ? habit.done : "bg-card")}
    >
      <span className="flex w-full items-start justify-between">
        <Icon className="h-7 w-7" strokeWidth={1.9} />
        <span className={cn("flex h-7 w-7 items-center justify-center rounded-full", done ? "bg-white/25" : "border-2 border-char/15")}>
          {done && <Check className="h-4 w-4" strokeWidth={3} />}
        </span>
      </span>
      <span className="w-full">
        <span className="block text-[15px] font-bold leading-tight">{label}</span>
        {detail && <span className={cn("mt-0.5 block text-[13px] tabular-nums", done ? "opacity-80" : "text-muted-foreground")}>{detail}</span>}
        {share !== null && !done && (
          <span className="mt-2 block h-1.5 overflow-hidden rounded-full bg-secondary">
            <span className={cn("block h-full rounded-full transition-all duration-500", habit.done)} style={{ width: `${share * 100}%` }} />
          </span>
        )}
      </span>
    </button>
  );
}

function WeekStrip({ days }) {
  const full = days.filter((d) => d.count === HABITS.length).length;
  return (
    <Section title="Last 7 days" action={<span className="text-sm font-medium text-muted-foreground">{full} fully locked in</span>}>
      <ol className="flex justify-between rounded-3xl bg-card px-4 py-4">
        {days.map(({ date, count, isToday }) => {
          const all = count === HABITS.length;
          return (
            <li key={date.toISOString()} className="flex flex-col items-center gap-2" aria-label={`${format(date, "EEEE")}: ${count} of ${HABITS.length}`}>
              <span
                className="flex h-9 w-9 items-center justify-center rounded-full"
                style={{ background: all ? "#ffd23f" : `conic-gradient(hsl(var(--primary)) ${(count / HABITS.length) * 360}deg, hsl(var(--secondary)) 0)` }}
              >
                <span className={cn("flex items-center justify-center rounded-full text-[13px] font-bold tabular-nums", all ? "text-char" : "h-7 w-7 bg-card")}>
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

function LatestPost() {
  const { data: post } = useQuery({
    queryKey: ["latest-post"],
    queryFn: async () => {
      const { data } = await supabase.from("posts").select("id, author_name, author_image, content, media_url, media_type, post_type").order("created_at", { ascending: false }).limit(1);
      return data?.[0] || null;
    },
  });
  if (!post) return null;
  const text = post.content || (post.media_type === "video" ? "Shared a video" : "Shared a photo");
  return (
    <Section title="From the tribe">
      <Link to="/tribe" className="flex items-center gap-3 rounded-3xl bg-card p-4 transition active:scale-[0.98]">
        <Avatar src={post.author_image} name={post.author_name} />
        <span className="min-w-0 flex-1">
          <span className="block text-[15px] font-bold">{post.author_name || "Tribe member"}</span>
          <span className="block truncate text-[15px] text-muted-foreground">{text}</span>
        </span>
        {post.media_url && post.media_type !== "video" && <img src={post.media_url} alt="" className="h-12 w-12 rounded-xl object-cover" />}
        <ChevronRight className="h-5 w-5 flex-shrink-0 text-muted-foreground" />
      </Link>
    </Section>
  );
}

export default function Today() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const { data: meals = [] } = useMeals();
  const { data: workouts = [] } = useWorkouts();
  const [log, update] = useDayLog(user?.id);
  useLightStatusBar("#8f1c16");

  const now = new Date();
  const today = localDate(now);
  const goal = user?.protein_goal || DEFAULT_PROTEIN_GOAL;
  const proteinOn = (date) => sumProtein(meals.filter((m) => m.date === date));
  const protein = proteinOn(today);
  const day = log[today] || {};
  const count = lockedCount(day, protein >= goal);
  const all = count === HABITS.length;
  const firstName = (user?.full_name || "").trim().split(" ")[0];

  const week = Array.from({ length: 7 }, (_, i) => {
    const date = subDays(now, 6 - i);
    const key = localDate(date);
    return { date, isToday: i === 6, count: lockedCount(log[key], proteinOn(key) >= goal) };
  });

  const tapHabit = (id) => {
    if (id === "protein") return navigate("/nutrition");
    const changes = id === "water"
      ? { water: ((day.water || 0) + 1) % (WATER_STEPS + 1) }
      : { [id]: !day[id] };
    update(today, changes);
    if (lockedCount({ ...day, ...changes }, protein >= goal) === HABITS.length) celebrate();
    else tap();
  };

  return (
    <div>
      <div className="relative h-[calc(310px+env(safe-area-inset-top))] overflow-hidden md:h-[70vw] bg-primary text-bone">
        <SunScene progress={count / HABITS.length} className="absolute inset-0" />
        <div className="relative mx-auto max-w-lg px-5" style={{ paddingTop: "calc(env(safe-area-inset-top) + 1.25rem)" }}>
          <div className="flex items-center justify-between">
            <TribeLogo className="text-2xl" dotClassName="bg-sun" />
            <p className="text-sm font-semibold">{format(now, "EEEE d MMMM")}</p>
          </div>
          <h1 className="mt-7 max-w-[70%] break-words font-display text-[min(44px,12vw)] uppercase leading-[1.02]">
            {all ? "Locked in" : <>{greeting(now.getHours())}{firstName && <>,<br />{firstName}</>}</>}
          </h1>
          <p className="mt-2 text-base font-semibold">{all ? "All six. Locked in is more fun." : `${count} of ${HABITS.length} locked in today`}</p>
        </div>
      </div>
      <NextWorkout todaysWorkout={workouts.find((w) => w.date === today && !isMovement(w))} />

      <div className="mx-auto max-w-lg px-5 pb-10">
        <Section title="Lock in your day" className="mt-6">
          <div className="grid grid-cols-2 gap-3" data-tour="habits">
            {HABITS.map((h) => (
              <HabitTile key={h.id} habit={h} day={day} protein={protein} goal={goal} done={isHabitDone(h.id, day, protein >= goal)} onTap={() => tapHabit(h.id)} />
            ))}
          </div>
        </Section>
        <MoveCard workouts={workouts} />
        <WeekStrip days={week} />
        <LatestPost />
      </div>
    </div>
  );
}
