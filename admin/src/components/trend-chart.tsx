import { useReducedMotion } from "motion/react";
import { Area, CartesianGrid, ComposedChart, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { Analytics } from "@/lib/api";
import { formatCount, formatDay, plural } from "@/lib/format";

type Day = Analytics["series"][number];
const TICK = { fill: "var(--muted-foreground)", fontSize: 13 };
const KEYS = [
  { key: "clicks", label: "Clicks", color: "var(--primary)" },
  { key: "visitors", label: "Visitors", color: "var(--visitors)" },
] as const;

/** A year of days is too jagged to read, so long ranges show one point a week. */
function weekly(series: Day[]): Day[] {
  const weeks: Day[] = [];
  // Count back from today, so the last point is always a whole week.
  for (let end = series.length; end > 0; end -= 7) {
    const days = series.slice(Math.max(end - 7, 0), end);
    weeks.unshift({
      date: days[0].date,
      clicks: days.reduce((sum, day) => sum + day.clicks, 0),
      visitors: days.reduce((sum, day) => sum + day.visitors, 0),
    });
  }
  return weeks;
}

/** Clicks and visitors over time. Kept in its own file so Recharts loads separately. */
export default function TrendChart({ series }: { series: Day[] }) {
  const still = useReducedMotion();
  const byWeek = series.length > 100;
  const points = byWeek ? weekly(series) : series;
  const clicks = series.reduce((sum, day) => sum + day.clicks, 0);
  const line = { strokeWidth: 2.5, strokeLinejoin: "round", isAnimationActive: !still, animationDuration: 450 } as const;
  const dot = { r: 5, strokeWidth: 2, stroke: "var(--background)" };
  return (
    <figure className="flex h-full flex-col gap-3">
      <figcaption className="flex gap-5 text-sm text-muted-foreground">
        {KEYS.map(({ key, label, color }) => (
          <span key={key} className="flex items-center gap-2">
            <span aria-hidden className="h-[3px] w-3.5 rounded-full" style={{ background: color }} />
            {label}
          </span>
        ))}
        {byWeek && <span className="ml-auto">By week</span>}
      </figcaption>
      <div role="img" aria-label={`${plural(clicks, "click")} over ${series.length} days`} className="min-h-0 flex-1">
        <ResponsiveContainer width="100%" height="100%" initialDimension={{ width: 600, height: 240 }}>
          <ComposedChart data={points} margin={{ top: 8, right: 6, bottom: 0, left: 0 }} accessibilityLayer>
            <CartesianGrid vertical={false} stroke="var(--border)" />
            <XAxis
              dataKey="date"
              tickFormatter={formatDay}
              tick={TICK}
              tickLine={false}
              axisLine={false}
              minTickGap={40}
              tickMargin={8}
            />
            <YAxis
              allowDecimals={false}
              tickFormatter={formatCount}
              tick={{ ...TICK, textAnchor: "start", dx: -28 }}
              tickLine={false}
              axisLine={false}
              width={40}
              domain={[0, "auto"]}
            />
            <Tooltip
              cursor={{ stroke: "var(--muted-foreground)" }}
              isAnimationActive={false}
              content={({ active, payload }) => {
                const day = active ? (payload?.[0]?.payload as Day) : null;
                return day ? (
                  <div className="min-w-36 rounded-xl bg-toast px-3 py-2.5 text-sm text-toast-foreground">
                    <p className="mb-1 font-semibold">
                      {byWeek ? `Week from ${formatDay(day.date)}` : formatDay(day.date)}
                    </p>
                    {KEYS.map(({ key, label }) => (
                      <p key={key} className="flex justify-between gap-6 tabular-nums">
                        <span>{label}</span>
                        {formatCount(day[key])}
                      </p>
                    ))}
                  </div>
                ) : null;
              }}
            />
            <Area dataKey="clicks" stroke="var(--primary)" fill="var(--primary)" fillOpacity={0.14} activeDot={dot} {...line} />
            <Line dataKey="visitors" stroke="var(--visitors)" dot={false} activeDot={dot} {...line} />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
    </figure>
  );
}
