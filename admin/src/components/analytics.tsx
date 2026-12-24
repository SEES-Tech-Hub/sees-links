import { keepPreviousData, useQuery } from "@tanstack/react-query";
import {
  AppWindow,
  ArrowDownRight,
  ArrowUpRight,
  CalendarDays,
  Camera,
  CircleQuestionMark,
  Clock,
  Flag,
  Globe,
  Link2,
  MapPin,
  MessageCircle,
  Monitor,
  MonitorSmartphone,
  MousePointerClick,
  QrCode,
  Radio,
  Share2,
  Smartphone,
  Tablet,
  Users,
} from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { type ComponentType, lazy, type ReactNode, Suspense, useState } from "react";
import { cn } from "cn";
import { BarList, Donut, HourBars } from "@/components/charts";
import { LoadError } from "@/components/page";
import { Skeleton } from "@/components/ui/skeleton";
import { type Analytics as Data, api } from "@/lib/api";
import {
  capitalize,
  countryName,
  deviceName,
  formatCount,
  formatDate,
  formatDay,
  plural,
  shortAgo,
  sourceName,
} from "@/lib/format";
import { row, soft } from "@/lib/motion";
import { linkHref } from "@/lib/router";

const TrendChart = lazy(() => import("@/components/trend-chart"));

type Icon = ComponentType<{ className?: string }>;
const RANGES = [
  { value: 7, label: "7 days" },
  { value: 30, label: "30 days" },
  { value: 90, label: "90 days" },
  { value: 365, label: "1 year" },
];
const VIEWS = [
  { value: "clicks", label: "Clicks", icon: MousePointerClick },
  { value: "visitors", label: "Visitors", icon: Users },
] as const;

const DEVICES: Record<string, Icon> = { Phone: Smartphone, Computer: Monitor, Tablet };
const deviceIcon = (label: string) => DEVICES[label] ?? CircleQuestionMark;
const SOURCES: Record<string, Icon> = {
  WhatsApp: MessageCircle,
  Telegram: MessageCircle,
  Instagram: Camera,
  Unknown: CircleQuestionMark,
};
const sourceIcon = (label: string) => SOURCES[label] ?? Globe;

/** Refreshes itself every 30 seconds while the page is open. */
const useLive = (slug?: string) =>
  useQuery({ queryKey: ["live", slug], queryFn: () => api.live(slug), refetchInterval: 30_000 });

export function LiveNow({ slug, className }: { slug?: string; className?: string }) {
  const { data } = useLive(slug);
  return (
    <p className={cn("flex min-h-6 items-center gap-2 text-muted-foreground", className)}>
      {data && (
        <>
          <Radio aria-hidden className={cn("size-5 shrink-0", data.clicks > 0 && "text-brand")} />
          <span>
            <b className="font-semibold text-foreground">{plural(data.clicks, "click")}</b> in the last {data.minutes}{" "}
            minutes
          </span>
        </>
      )}
    </p>
  );
}

/** Everything we know about clicks, for all links or just one. */
export function Analytics({ slug }: { slug?: string }) {
  const [days, setDays] = useState(30);
  const [view, setView] = useState<"clicks" | "visitors">("clicks");
  const { data, error, refetch, isPlaceholderData } = useQuery({
    queryKey: ["analytics", days, slug],
    queryFn: () => api.analytics(days, slug),
    placeholderData: keepPreviousData,
  });

  return (
    <div className="flex flex-col gap-9 sm:gap-11">
      <div className="flex flex-col gap-2 sm:flex-row sm:justify-between">
        <Segments label="What to show" options={VIEWS} value={view} onChange={setView} />
        <Segments label="Time range" options={RANGES} value={days} onChange={setDays} />
      </div>
      {error && !data ? (
        <LoadError error={error} retry={refetch} />
      ) : !data ? (
        <Loading />
      ) : (
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={view}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            transition={soft}
          >
            <div className={cn("flex flex-col gap-9 transition-opacity sm:gap-11", isPlaceholderData && "opacity-55")}>
              {view === "clicks" ? <Clicks data={data} slug={slug} /> : <Visitors data={data} slug={slug} />}
            </div>
          </motion.div>
        </AnimatePresence>
      )}
    </div>
  );
}

function Loading() {
  return (
    <div role="status" className="flex flex-col gap-11">
      <span className="sr-only">Loading</span>
      <div className="grid grid-cols-2 gap-6 sm:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <Skeleton key={i} className="h-24" />
        ))}
      </div>
      <Skeleton className="h-64" />
    </div>
  );
}

/** A row of choices where one is always picked. The highlight slides between them. */
function Segments<T extends string | number>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: readonly { value: T; label: string; icon?: Icon }[];
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <div role="group" aria-label={label} className="flex rounded-xl bg-muted p-1">
      {options.map(({ value: option, label: text, icon: OptionIcon }) => {
        const on = option === value;
        return (
          <button
            key={option}
            type="button"
            aria-pressed={on}
            onClick={() => onChange(option)}
            className={cn(
              "relative flex h-11 flex-1 items-center justify-center rounded-[0.55rem] px-3 font-medium whitespace-nowrap outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring sm:px-4",
              on ? "text-foreground" : "text-muted-foreground hover:text-foreground",
            )}
          >
            {on && (
              <motion.span
                aria-hidden
                layoutId={label}
                transition={soft}
                className="absolute inset-0 rounded-[0.55rem] bg-segment"
              />
            )}
            <span className="relative flex items-center gap-2">
              {OptionIcon && <OptionIcon className="size-[1.125rem]" />}
              {text}
            </span>
          </button>
        );
      })}
    </div>
  );
}

/** The change since the same stretch of time before, once there's that much history. */
function change(data: Data, key: "clicks" | "visitors"): number | null {
  const compareFrom = Date.now() / 1000 - 2 * data.days * 86_400;
  const before = data.previous[key];
  if (!data.recording_since || data.recording_since > compareFrom || !before) return null;
  return Math.round(((data.totals[key] - before) / before) * 100);
}

function Stat({ icon: StatIcon, label, value, note, percent }: { icon: Icon; label: string; value: string; note?: string; percent?: number | null }) {
  const Arrow = (percent ?? 0) < 0 ? ArrowDownRight : ArrowUpRight;
  return (
    <div>
      <dt className="flex items-center gap-2 text-[0.9375rem] text-muted-foreground">
        <StatIcon className="size-5 text-brand" /> {label}
      </dt>
      <dd className="mt-1.5">
        <span className="block font-heading text-4xl leading-[1.1] font-medium tabular-nums sm:text-[2.75rem]">{value}</span>
        <span className={cn("mt-0.5 flex min-h-5 items-center gap-1 text-sm", percent && percent > 0 ? "text-brand" : "text-muted-foreground")}>
          {percent ? (
            <>
              <Arrow aria-hidden className="size-3.5" />
              {formatCount(Math.abs(percent))}% {percent < 0 ? "fewer" : "more"}
            </>
          ) : (
            (note ?? (percent === 0 ? "No change" : ""))
          )}
        </span>
      </dd>
    </div>
  );
}

function Block({ icon: BlockIcon, title, children, className }: { icon: Icon; title: string; children: ReactNode; className?: string }) {
  return (
    <section className={cn("min-w-0", className)}>
      <h2 className="mb-3 flex items-center gap-2.5 font-sans text-[1.0625rem] font-semibold tracking-normal">
        <BlockIcon className="size-5 text-brand" /> {title}
      </h2>
      {children}
    </section>
  );
}

const GRID = "grid gap-x-11 gap-y-9 sm:gap-y-11 md:grid-cols-2";

function Clicks({ data, slug }: { data: Data; slug?: string }) {
  const { totals, series, recording_since: since } = data;
  const best = series.reduce((top, day) => (day.clicks > top.clicks ? day : top), series[0]);
  const partial = since && since > Date.now() / 1000 - data.days * 86_400;
  const visitors = new Map(data.links.map((l) => [l.slug, l.visitors]));
  return (
    <>
      <dl className="grid grid-cols-2 gap-6 sm:gap-8 lg:grid-cols-4">
        <Stat icon={MousePointerClick} label="Clicks" value={formatCount(totals.clicks)} percent={change(data, "clicks")} />
        <Stat icon={Users} label="Visitors" value={formatCount(totals.visitors)} percent={change(data, "visitors")} />
        <Stat
          icon={QrCode}
          label="From QR codes"
          value={formatCount(totals.qr)}
          note={totals.clicks ? `${Math.round((totals.qr / totals.clicks) * 100)}% of clicks` : ""}
        />
        {slug ? (
          <Stat
            icon={CalendarDays}
            label="Best day"
            value={formatCount(best.clicks)}
            note={best.clicks ? formatDay(best.date) : ""}
          />
        ) : (
          <LinksInUse />
        )}
      </dl>
      <div>
        <div className="h-64 sm:h-72">
          <Suspense fallback={<Skeleton className="h-full" />}>
            <TrendChart series={series} />
          </Suspense>
        </div>
        {(partial || !since) && (
          <p className="mt-3 text-sm text-muted-foreground">
            {since ? `Details have been recorded since ${formatDate(since * 1000)}.` : "Details appear here after the first click."}
          </p>
        )}
      </div>
      {totals.clicks > 0 && (
        <div className={GRID}>
          {!slug && (
            <Block icon={Link2} title="Top links">
              <BarList
                rows={data.links.map((l) => ({ name: l.slug, clicks: l.clicks }))}
                name={(name) => `/${name}`}
                href={linkHref}
                detail={(name) => plural(visitors.get(name) ?? 0, "visitor")}
              />
            </Block>
          )}
          {slug && (
            <Block icon={Clock} title="Busiest hours">
              <HourBars hours={data.hours} />
            </Block>
          )}
          <Latest slug={slug} />
          {!slug && (
            <Block icon={Clock} title="Busiest hours" className="md:col-span-2">
              <HourBars hours={data.hours} />
            </Block>
          )}
        </div>
      )}
    </>
  );
}

function LinksInUse() {
  const { data } = useQuery({ queryKey: ["links"], queryFn: api.links });
  const off = data?.filter((link) => link.disabled).length ?? 0;
  return (
    <Stat
      icon={Link2}
      label="Links in use"
      value={data ? formatCount(data.length - off) : "…"}
      note={off ? `${off} turned off` : ""}
    />
  );
}

function Latest({ slug }: { slug?: string }) {
  const { data } = useLive(slug);
  return (
    <Block icon={Radio} title="Latest clicks">
      <ul className="flex flex-col">
        <AnimatePresence initial={false} mode="popLayout">
          {data?.latest.map((click, index) => {
            const DeviceIcon = deviceIcon(deviceName(click.device));
            const place = click.city ?? countryName(click.country);
            const details = [click.qr ? "QR code" : sourceName(click.source), click.os ?? deviceName(click.device)];
            return (
              <motion.li key={click.id} layout="position" {...row(index)} className="flex h-[3.25rem] items-center gap-3">
                <DeviceIcon className="size-5 shrink-0 text-muted-foreground" />
                <div className="min-w-0 flex-1 leading-snug">
                  <p className="truncate font-medium">{slug ? place : `/${click.slug}`}</p>
                  <p className="truncate text-sm text-muted-foreground">
                    {(slug ? details : [place, ...details]).join(", ")}
                  </p>
                </div>
                <time dateTime={new Date(click.at * 1000).toISOString()} className="text-sm text-muted-foreground tabular-nums">
                  {shortAgo(click.at)}
                </time>
              </motion.li>
            );
          })}
        </AnimatePresence>
      </ul>
    </Block>
  );
}

function Visitors({ data, slug }: { data: Data; slug?: string }) {
  if (!data.totals.clicks) {
    return (
      <p className="text-muted-foreground">
        {slug ? "Nobody has opened this link in this time." : "Nobody has opened a link in this time."}
      </p>
    );
  }
  return (
    <>
      <div className={GRID}>
        <Block icon={Share2} title="Where from">
          <BarList rows={data.sources} name={sourceName} icon={sourceIcon} />
        </Block>
        <Block icon={MonitorSmartphone} title="Devices">
          <Donut rows={data.devices} name={deviceName} icon={deviceIcon} />
        </Block>
        <Block icon={MapPin} title="Cities">
          <BarList rows={data.cities} name={(name) => name ?? "Unknown"} />
        </Block>
        <Block icon={Flag} title="Countries">
          <BarList rows={data.countries} name={countryName} />
        </Block>
        <Block icon={Smartphone} title="Phones and computers">
          <BarList rows={data.systems} name={(name) => name ?? "Unknown"} />
        </Block>
        <Block icon={AppWindow} title="Browsers">
          <BarList rows={data.browsers} name={capitalize} />
        </Block>
      </div>
      <p className="max-w-[70ch] text-sm text-muted-foreground">
        These count clicks. “Unknown” is mostly WhatsApp and other apps, which don’t say where a click came from.
        Someone who comes back on another day counts as a new visitor.
      </p>
    </>
  );
}
