import { keepPreviousData, useInfiniteQuery } from "@tanstack/react-query";
import { CalendarDays, ListFilter, UserRound } from "lucide-react";
import { type ComponentType, type ReactNode, useState } from "react";
import { cn } from "cn";
import { ActivityList, ACTIONS } from "@/components/activity";
import { Empty, LoadError, LoadingRows, Page, PageHeader, Section } from "@/components/page";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { api, type AuditEntry, type AuditFilters } from "@/lib/api";
import { formatLongDay, lagosDate } from "@/lib/format";

const ANY = "any";

export function Log() {
  const [filters, setFilters] = useState<AuditFilters>({});
  const set = (key: keyof AuditFilters, value: string) =>
    setFilters((old) => ({ ...old, [key]: value === ANY || !value ? undefined : value }));
  const filtered = Object.values(filters).some(Boolean);
  const log = useInfiniteQuery({
    queryKey: ["audit", "pages", filters],
    queryFn: ({ pageParam }) => api.audit(filters, pageParam),
    initialPageParam: undefined as number | undefined,
    getNextPageParam: (last) => (last.more ? last.entries[last.entries.length - 1].id : undefined),
    placeholderData: keepPreviousData,
  });
  const entries = log.data?.pages.flatMap((page) => page.entries) ?? [];
  const actors = log.data?.pages[0].actors ?? [];
  const days = new Map<string, AuditEntry[]>();
  for (const entry of entries) {
    const day = formatLongDay(entry.at);
    days.set(day, [...(days.get(day) ?? []), entry]);
  }

  return (
    <Page>
      <PageHeader title="Audit log">
        <div className="-mx-3 flex flex-wrap items-center">
          <Filter label="Person" icon={UserRound} value={filters.actor} onChange={(value) => set("actor", value)}>
            <SelectItem value={ANY}>Everyone</SelectItem>
            {actors.map((actor) => (
              <SelectItem key={actor} value={actor}>
                {actor}
              </SelectItem>
            ))}
          </Filter>
          <Filter label="Action" icon={ListFilter} value={filters.action} onChange={(value) => set("action", value)}>
            <SelectItem value={ANY}>All actions</SelectItem>
            {Object.entries(ACTIONS).map(([value, label]) => (
              <SelectItem key={value} value={value}>
                {label}
              </SelectItem>
            ))}
          </Filter>
          <Filter label="Date" icon={CalendarDays} value={filters.from} onChange={(value) => set("from", value)}>
            <SelectItem value={ANY}>Any date</SelectItem>
            <SelectItem value={lagosDate()}>Today</SelectItem>
            <SelectItem value={lagosDate(6)}>Last 7 days</SelectItem>
            <SelectItem value={lagosDate(29)}>Last 30 days</SelectItem>
          </Filter>
        </div>
      </PageHeader>

      {log.error && !log.data ? (
        <LoadError error={log.error} retry={log.refetch} />
      ) : !log.data ? (
        <LoadingRows />
      ) : !entries.length ? (
        <Section>
          <Empty title="Nothing here">
            {filtered ? "Nothing matches those filters." : "Logins and changes will show up here."}
          </Empty>
        </Section>
      ) : (
        <div className={cn("flex flex-col gap-8 transition-opacity", log.isPlaceholderData && "opacity-60")}>
          {[...days].map(([day, list]) => (
            <Section key={day}>
              <h2 className="mb-1.5 text-[1.375rem]">{day}</h2>
              <ActivityList entries={list} />
            </Section>
          ))}
          {log.hasNextPage && (
            <Button
              variant="outline"
              className="self-start"
              disabled={log.isFetchingNextPage}
              onClick={() => log.fetchNextPage()}
            >
              Show older
            </Button>
          )}
        </div>
      )}
    </Page>
  );
}

function Filter({
  label,
  icon: Icon,
  value,
  onChange,
  children,
}: {
  label: string;
  icon: ComponentType<{ className?: string }>;
  value?: string;
  onChange: (value: string) => void;
  children: ReactNode;
}) {
  return (
    <Select value={value ?? ANY} onValueChange={onChange}>
      <SelectTrigger aria-label={label} className={cn("max-w-56 px-3", value && "text-brand")}>
        <Icon className="size-[1.125rem] max-sm:hidden" />
        <SelectValue />
      </SelectTrigger>
      <SelectContent>{children}</SelectContent>
    </Select>
  );
}
