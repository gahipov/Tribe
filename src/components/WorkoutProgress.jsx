import { useMemo } from "react";
import { format, startOfWeek, subWeeks } from "date-fns";
import { Bar, BarChart, Cell, LabelList, ReferenceLine, ResponsiveContainer, XAxis, YAxis } from "recharts";
import { TrendingUp } from "lucide-react";
import { Card, EmptyState, Section } from "@/components/Screen";
import { WEEKLY_MINIMUM, formatMinutes, isMovement, personalBests, trainingOnly, volumeKg, weekStreak, workoutTitle } from "@/lib/workouts";

// Time spent on each activity, most first
function movementTotals(workouts) {
  const totals = {};
  for (const w of workouts.filter(isMovement)) totals[workoutTitle(w)] = (totals[workoutTitle(w)] || 0) + (Number(w.duration_minutes) || 0);
  return Object.entries(totals).sort((a, b) => b[1] - a[1]);
}

export default function WorkoutProgress({ workouts: all }) {
  const workouts = useMemo(() => trainingOnly(all), [all]);
  const movement = useMemo(() => movementTotals(all), [all]);
  const weeks = useMemo(() => Array.from({ length: 8 }, (_, i) => {
    const start = startOfWeek(subWeeks(new Date(), 7 - i));
    const key = format(start, "yyyy-MM-dd");
    const count = new Set(workouts.filter((w) => format(startOfWeek(new Date(`${w.date}T12:00:00`)), "yyyy-MM-dd") === key).map((w) => w.date)).size;
    return { label: i === 7 ? "Now" : format(start, "d/M"), count };
  }), [workouts]);
  const bests = useMemo(() => Object.values(personalBests(workouts)).sort((a, b) => b.kg - a.kg).slice(0, 8), [workouts]);

  if (!all.length) return <EmptyState icon={TrendingUp} title="Nothing to show yet" text="Log a few workouts and watch your lifts climb." />;

  const streak = weekStreak(workouts);
  const tonnes = workouts.reduce((n, w) => n + volumeKg(w.exercises), 0) / 1000;
  const hours = Math.round(workouts.reduce((n, w) => n + (Number(w.duration_minutes) || 0), 0) / 60);

  return (
    <>
      <div className="rounded-[24px] bg-char p-5 text-bone">
        <p className="font-title text-[46px] leading-none tabular-nums text-sun">{streak}</p>
        <h2 className="mt-2 text-lg font-bold">{streak === 1 ? "week" : "weeks"} in a row</h2>
        <p className="text-[15px] text-bone/75">Training {WEEKLY_MINIMUM} days or more every week.</p>
        <dl className="mt-5 grid grid-cols-3 gap-3 border-t border-white/15 pt-4">
          {[[workouts.length, "workouts"], [hours, "hours"], [tonnes >= 10 ? Math.round(tonnes) : tonnes.toFixed(1), "tonnes lifted"]].map(([value, label]) => (
            <div key={label} className="flex flex-col-reverse">
              <dt className="text-[13px] text-bone/75">{label}</dt>
              <dd className="text-2xl font-bold tabular-nums">{value}</dd>
            </div>
          ))}
        </dl>
      </div>

      <Section title="Training days per week">
        <Card className="px-3 pb-3 pt-5">
          <ResponsiveContainer width="100%" height={170}>
            <BarChart data={weeks} margin={{ top: 18, right: 4, bottom: 0, left: 4 }}>
              <XAxis dataKey="label" interval={0} tick={{ fontSize: 12, fill: "hsl(var(--muted-foreground))" }} axisLine={false} tickLine={false} />
              <YAxis hide domain={[0, (max) => Math.max(5, max)]} />
              <ReferenceLine y={WEEKLY_MINIMUM} stroke="#16120f" strokeOpacity={0.3} strokeDasharray="4 4" />
              <Bar dataKey="count" radius={8} barSize={26} isAnimationActive={false}>
                {weeks.map((w, i) => <Cell key={i} fill={w.count >= WEEKLY_MINIMUM ? "#1f4e5f" : "#1f4e5f66"} />)}
                <LabelList dataKey="count" position="top" formatter={(v) => v || ""} style={{ fontSize: 13, fontWeight: 700, fill: "#16120f" }} />
              </Bar>
            </BarChart>
          </ResponsiveContainer>
          <p className="px-1 pt-1 text-[13px] text-muted-foreground">Dashed line: {WEEKLY_MINIMUM} days a week.</p>
        </Card>
      </Section>

      {movement.length > 0 && (
        <Section title="Movement">
          <Card className="space-y-4 p-4">
            {movement.map(([name, minutes]) => (
              <div key={name}>
                <p className="flex justify-between gap-4 text-[15px]"><span className="truncate font-semibold">{name}</span><span className="flex-shrink-0 font-bold tabular-nums">{formatMinutes(minutes)}</span></p>
                <span className="mt-1.5 block h-2 overflow-hidden rounded-full bg-secondary"><span className="block h-full rounded-full bg-embers" style={{ width: `${(minutes / movement[0][1]) * 100}%` }} /></span>
              </div>
            ))}
          </Card>
        </Section>
      )}

      {bests.length > 0 && (
        <Section title="Best weights">
          <Card className="divide-y divide-char/10 px-4">
            {bests.map((b) => (
              <div key={b.name} className="flex items-center justify-between gap-4 py-3.5">
                <div className="min-w-0">
                  <p className="truncate text-base font-semibold">{b.name}</p>
                  <p className="text-sm text-muted-foreground">{format(new Date(`${b.date}T12:00:00`), "d MMM yyyy")}</p>
                </div>
                <p className="flex-shrink-0 font-title text-[21px] tabular-nums">{b.kg} <span className="text-sm font-semibold tracking-normal text-muted-foreground">kg</span></p>
              </div>
            ))}
          </Card>
        </Section>
      )}
    </>
  );
}
