import { motion } from "motion/react";
import { type ComponentType, useState } from "react";
import { cn } from "cn";
import { Button } from "@/components/ui/button";
import type { Analytics, Tally } from "@/lib/api";
import { formatCount, hourName, plural } from "@/lib/format";
import { soft } from "@/lib/motion";

type Icon = ComponentType<{ className?: string }>;
const SHORT = 5;

const share = (part: number, total: number) => {
  const percent = (part / total) * 100;
  return `${percent > 0 && percent < 1 ? "<1" : Math.round(percent)}%`;
};

/** Ranked rows with a bar behind each one. Long lists start short. */
export function BarList({
  rows,
  name,
  href,
  icon,
  detail,
}: {
  rows: Tally[];
  name: (value: string | null) => string;
  href?: (value: string) => string;
  icon?: (label: string) => Icon;
  /** Extra text beside the count. */
  detail?: (value: string) => string;
}) {
  const [all, setAll] = useState(false);
  // Several raw values can share a name, such as X's three addresses.
  const merged = new Map<string, { clicks: number; raw: string | null }>();
  for (const item of rows) {
    const label = name(item.name);
    const seen = merged.get(label);
    merged.set(label, { raw: item.name, clicks: item.clicks + (seen?.clicks ?? 0) });
  }
  const list = [...merged].sort((a, b) => b[1].clicks - a[1].clicks);
  if (!list.length) return <p className="text-muted-foreground">Nothing yet.</p>;
  const max = list[0][1].clicks;

  return (
    <>
      <ol className="flex flex-col gap-1.5">
        {(all ? list : list.slice(0, SHORT)).map(([label, { clicks, raw }], index) => {
          const RowIcon = icon?.(label);
          const content = (
            <>
              <motion.span
                aria-hidden
                className="absolute inset-y-0 left-0 rounded-lg bg-rank"
                initial={{ width: 0 }}
                animate={{ width: `${Math.max((clicks / max) * 100, 1)}%` }}
                transition={{ ...soft, delay: Math.min(index, 8) * 0.03 }}
              />
              {RowIcon && <RowIcon className="relative size-[1.125rem] shrink-0" />}
              <span className="relative min-w-0 flex-1 truncate">{label}</span>
              {detail && raw && <span className="relative text-sm text-muted-foreground">{detail(raw)}</span>}
              <span className="relative font-semibold tabular-nums">{formatCount(clicks)}</span>
            </>
          );
          const style = "relative flex h-11 items-center gap-2.5 rounded-lg px-3";
          return (
            <li key={label}>
              {href && raw ? (
                <a
                  href={href(raw)}
                  className={cn(style, "outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring")}
                >
                  {content}
                </a>
              ) : (
                <div className={style}>{content}</div>
              )}
            </li>
          );
        })}
      </ol>
      {list.length > SHORT && (
        <Button variant="link" className="px-3" onClick={() => setAll(!all)}>
          {all ? "Show fewer" : `Show all ${list.length}`}
        </Button>
      )}
    </>
  );
}

/** Clicks for each hour of the day, in Lagos time. */
export function HourBars({ hours }: { hours: Analytics["hours"] }) {
  const [hovered, setHovered] = useState<number | null>(null);
  const counts = Array<number>(24).fill(0);
  for (const { hour, clicks } of hours) counts[hour] += clicks;
  const max = Math.max(...counts);
  const peak = counts.indexOf(max);
  const shown = hovered ?? peak;
  return (
    <div>
      <p className="mb-3 text-sm text-muted-foreground">
        {hovered === null ? "Peak at " : ""}
        {hourName(shown)}, {plural(counts[shown], "click")}
      </p>
      <div
        role="img"
        aria-label={`Clicks by hour of the day. The peak is ${hourName(peak)}, with ${plural(max, "click")}.`}
        className="flex h-32 items-end"
        onMouseLeave={() => setHovered(null)}
      >
        {counts.map((clicks, hour) => (
          // The hover area is the full height, so short bars are easy to reach.
          <span
            key={hourName(hour)}
            className="flex h-full flex-1 items-end px-[1.5px]"
            onMouseEnter={() => setHovered(hour)}
            onClick={() => setHovered(hour)}
          >
            <motion.span
              className={cn("w-full rounded-t-[3px]", hour === shown ? "bg-primary" : "bg-bar")}
              initial={{ height: 0 }}
              animate={{ height: `${Math.max((clicks / max) * 100, 2)}%` }}
              transition={{ ...soft, delay: hour * 0.008 }}
            />
          </span>
        ))}
      </div>
      <div aria-hidden className="mt-2 flex justify-between text-[0.8125rem] text-muted-foreground">
        {[0, 6, 12, 18, 23].map((hour) => (
          <span key={hour}>{hourName(hour)}</span>
        ))}
      </div>
    </div>
  );
}

const RADIUS = 52;
const ROUND = 2 * Math.PI * RADIUS;
const SLICES = ["var(--primary)", "var(--tone)", "var(--visitors)"];

/** Up to three parts of a whole, each with its count and share. */
export function Donut({ rows, name, icon }: { rows: Tally[]; name: (value: string | null) => string; icon: (label: string) => Icon }) {
  const total = rows.reduce((sum, item) => sum + item.clicks, 0);
  if (!total) return <p className="text-muted-foreground">Nothing yet.</p>;
  let used = 0;
  return (
    <div className="flex items-center gap-4 sm:gap-5">
      <svg aria-hidden viewBox="0 0 126 126" className="size-26 shrink-0 -rotate-90 sm:size-32">
        {rows.map((item, index) => {
          const length = (item.clicks / total) * ROUND;
          const offset = -used;
          used += length;
          return (
            <motion.circle
              key={item.name}
              cx="63"
              cy="63"
              r={RADIUS}
              fill="none"
              stroke={SLICES[index % SLICES.length]}
              strokeWidth="22"
              strokeDashoffset={offset}
              initial={{ strokeDasharray: `0 ${ROUND}` }}
              // The missing 2 is the gap between slices.
              animate={{ strokeDasharray: `${rows.length > 1 ? Math.max(length - 2, 1.5) : length} ${ROUND}` }}
              transition={{ duration: 0.4, ease: "easeOut" }}
            />
          );
        })}
      </svg>
      <ul className="min-w-0 flex-1">
        {rows.map((item, index) => {
          const label = name(item.name);
          const RowIcon = icon(label);
          return (
            <li key={label} className="flex h-10 items-center gap-2 sm:gap-2.5">
              <span aria-hidden className="size-2.5 shrink-0 rounded-[3px]" style={{ background: SLICES[index % SLICES.length] }} />
              <RowIcon className="size-[1.125rem] shrink-0" />
              <span className="min-w-0 flex-1 truncate">{label}</span>
              <span className="font-semibold tabular-nums">{formatCount(item.clicks)}</span>
              <span className="w-10 text-right text-sm text-muted-foreground tabular-nums">{share(item.clicks, total)}</span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
