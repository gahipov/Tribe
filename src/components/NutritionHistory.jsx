import { useMemo, useState } from "react";
import { BarChart, Bar, Cell, LabelList, XAxis, YAxis, ResponsiveContainer, ReferenceLine } from "recharts";
import moment from "moment";
import { TrendingUp } from "lucide-react";
import { Card, EmptyState, Section, Segments } from "@/components/Screen";
import { isRealFood, sumProtein } from "@/lib/nutrition";

const AXIS = { fill: "hsl(var(--muted-foreground))", fontSize: 12 };

const VIEWS = [{ id: "weekly", label: "7 days" }, { id: "monthly", label: "4 weeks" }];

export default function NutritionHistory({ meals, proteinGoal }) {
  const [view, setView] = useState("weekly");

  const days = useMemo(() => Array.from({ length: 7 }, (_, i) => {
    const d = moment().subtract(6 - i, "days");
    const dayMeals = meals.filter(m => m.date === d.format("YYYY-MM-DD"));
    return { label: d.format("ddd"), Protein: dayMeals.length ? sumProtein(dayMeals) : null, meals: dayMeals };
  }), [meals]);

  // Average protein per logged day
  const weeks = useMemo(() => Array.from({ length: 4 }, (_, i) => {
    const start = moment().subtract(3 - i, "weeks").startOf("isoWeek");
    const end = start.clone().endOf("isoWeek");
    const weekMeals = meals.filter(m => moment(m.date).isBetween(start, end, null, "[]"));
    const logged = new Set(weekMeals.map(m => m.date)).size;
    return { label: start.format("D MMM"), Protein: logged ? Math.round(sumProtein(weekMeals) / logged) : null };
  }), [meals]);

  const logged = days.filter(d => d.meals.length);
  const hits = logged.filter(d => d.Protein >= proteinGoal).length;
  const rated = logged.flatMap(d => d.meals).filter(m => isRealFood(m) !== null);
  const realPct = rated.length ? Math.round((rated.filter(isRealFood).length / rated.length) * 100) : null;

  if (!meals.length) return <EmptyState icon={TrendingUp} title="Nothing to show yet" text="Log your meals and your week builds up here." />;

  const data = view === "weekly" ? days : weeks;
  return (
    <>
      <div className="grid grid-cols-2 gap-3">
        <div className="rounded-3xl bg-card p-4 shadow-card">
          <p className="font-title text-[32px] leading-none tabular-nums">{hits}<span className="text-xl text-muted-foreground"> of 7</span></p>
          <p className="mt-2 text-[15px] font-bold leading-tight">days on target</p>
          <p className="mt-0.5 text-[13px] text-muted-foreground">{proteinGoal} g of protein</p>
        </div>
        <div className="rounded-3xl bg-card p-4 shadow-card">
          <p className="font-title text-[32px] leading-none tabular-nums">{realPct === null ? "–" : `${realPct}%`}</p>
          <p className="mt-2 text-[15px] font-bold leading-tight">real food</p>
          <p className="mt-0.5 text-[13px] text-muted-foreground">Aim for 90% this week</p>
        </div>
      </div>

      <Section title={view === "weekly" ? "Protein per day" : "Average protein per day"}>
        <Card className="p-4">
          <Segments items={VIEWS} value={view} onChange={setView} className="mb-4" />
          <ResponsiveContainer width="100%" height={210}>
            <BarChart data={data} margin={{ top: 20, right: 0, bottom: 0, left: 0 }}>
              <XAxis dataKey="label" interval={0} tick={AXIS} axisLine={false} tickLine={false} />
              <YAxis hide domain={[0, max => Math.max(max, proteinGoal * 1.1)]} />
              <ReferenceLine y={proteinGoal} stroke="#16120f" strokeOpacity={0.35} strokeDasharray="4 4" />
              <Bar dataKey="Protein" radius={8} barSize={view === "weekly" ? 28 : 44} isAnimationActive={false}>
                {data.map((d, i) => <Cell key={i} fill={d.Protein >= proteinGoal ? "#b3261e" : "#b3261e73"} />)}
                <LabelList dataKey="Protein" position="top" style={{ fontSize: 12, fontWeight: 700, fill: "#16120f" }} />
              </Bar>
            </BarChart>
          </ResponsiveContainer>
          <p className="mt-1 text-[13px] text-muted-foreground">Grams. Dashed line: your {proteinGoal} g target.</p>
        </Card>
      </Section>
    </>
  );
}
