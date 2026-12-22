import { useMemo, useState } from "react";
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, ReferenceLine } from "recharts";
import moment from "moment";
import { cn } from "@/lib/utils";
import { isRealFood, sumProtein } from "@/lib/nutrition";

const AXIS = { fill: "hsl(var(--muted-foreground))", fontSize: 11 };

function ChartTooltip({ active, payload, label }) {
  if (!active || !payload?.length || payload[0].value == null) return null;
  return (
    <div className="bg-card border border-border rounded-xl p-3 text-xs">
      <p className="font-heading font-semibold mb-1">{label}</p>
      <p>{Math.round(payload[0].value)}g protein</p>
    </div>
  );
}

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

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-3">
        {[
          { label: "Days on protein target", value: `${hits} of 7`, sub: `Target: ${proteinGoal}g` },
          { label: "Real food", value: realPct === null ? "Not rated" : `${realPct}%`, sub: "Aim for 90% over the week" },
        ].map(({ label, value, sub }) => (
          <div key={label} className="bg-card rounded-2xl border border-border p-3">
            <p className="font-heading font-bold text-xl text-primary">{value}</p>
            <p className="text-xs font-medium mt-0.5">{label}</p>
            <p className="text-[10px] text-muted-foreground">{sub}</p>
          </div>
        ))}
      </div>

      <div className="flex gap-2 bg-secondary rounded-xl p-1 w-fit">
        {[["weekly", "7 days"], ["monthly", "4 weeks"]].map(([id, label]) => (
          <button key={id} onClick={() => setView(id)}
            className={cn("px-4 py-1.5 rounded-lg text-sm font-heading font-medium transition-colors", view === id ? "bg-primary text-primary-foreground" : "text-muted-foreground")}>
            {label}
          </button>
        ))}
      </div>

      <div className="bg-card rounded-2xl border border-border p-4">
        <p className="text-sm font-heading font-semibold mb-3">{view === "weekly" ? "Protein per day (g)" : "Average protein per day (g)"}</p>
        <ResponsiveContainer width="100%" height={200}>
          <BarChart data={view === "weekly" ? days : weeks} barSize={20}>
            <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} />
            <XAxis dataKey="label" tick={AXIS} axisLine={false} tickLine={false} />
            <YAxis tick={AXIS} axisLine={false} tickLine={false} width={35} domain={[0, max => Math.max(max, Math.ceil(proteinGoal * 1.1))]} />
            <Tooltip content={<ChartTooltip />} cursor={{ fill: "hsl(var(--secondary))" }} />
            <ReferenceLine y={proteinGoal} stroke="hsl(var(--foreground))" strokeDasharray="4 3" strokeOpacity={0.5}
              label={{ value: "Target", position: "insideTopRight", fontSize: 10, fill: "hsl(var(--muted-foreground))" }} />
            <Bar dataKey="Protein" fill="hsl(var(--primary))" radius={[4, 4, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
