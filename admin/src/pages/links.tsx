import { useQuery } from "@tanstack/react-query";
import { ArrowDownWideNarrow, ChevronDown, ChevronLeft, Copy, ExternalLink, Plus, Power, QrCode } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useState } from "react";
import { cn } from "cn";
import { Analytics, LiveNow } from "@/components/analytics";
import { useApp } from "@/components/app-context";
import { useEnableLink } from "@/components/link-dialogs";
import { LinkMenu } from "@/components/link-menu";
import { Empty, LoadError, LoadingRows, Page, Section } from "@/components/page";
import { SearchField } from "@/components/search-field";
import { TargetIcon } from "@/components/target-icon";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { api, type Link } from "@/lib/api";
import { copy } from "@/lib/copy";
import { formatCount, formatDate, plural, prettyTarget } from "@/lib/format";
import { useIsWide } from "@/lib/media";
import { row, soft } from "@/lib/motion";
import { linkHref } from "@/lib/router";

const SORTS = {
  newest: { label: "Newest", by: (a: Link, b: Link) => b.created_at.localeCompare(a.created_at) },
  clicks: { label: "Most clicks", by: (a: Link, b: Link) => b.clicks - a.clicks },
  recent: {
    label: "Last clicked",
    by: (a: Link, b: Link) => (b.last_click ?? "").localeCompare(a.last_click ?? ""),
  },
  name: { label: "A to Z", by: (a: Link, b: Link) => a.slug.localeCompare(b.slug) },
};
const FILTERS = { all: "All links", on: "Turned on", off: "Turned off" };
type Sort = keyof typeof SORTS;
type Filter = keyof typeof FILTERS;

/** Phones show the list or one link. Wide screens show both, side by side. */
export function Links({ slug }: { slug?: string }) {
  const { search, setSearch, openDialog } = useApp();
  const wide = useIsWide();
  const [sort, setSort] = useState<Sort>("newest");
  const [filter, setFilter] = useState<Filter>("all");
  const { data, error, refetch } = useQuery({ queryKey: ["links"], queryFn: api.links });

  const wanted = search.trim().toLowerCase().replace(/^.*seesunilag\.com\//, "");
  const shown = (data ?? [])
    .filter((l) => filter === "all" || l.disabled === (filter === "off"))
    .filter((l) => `${l.slug} ${l.target}`.toLowerCase().includes(wanted))
    .sort(SORTS[sort].by);
  const selected = slug ? data?.find((l) => l.slug === slug) : wide ? shown[0] : undefined;

  if (error && !data) return <Page><LoadError error={error} retry={refetch} /></Page>;
  if (data && !data.length) {
    return (
      <Page>
        <Section>
          <Empty
            title="No links yet"
            action={
              <Button size="lg" onClick={() => openDialog({ type: "create" })}>
                <Plus /> Create the first link
              </Button>
            }
          >
            Make a short link for a form, a group invite or an event page.
          </Empty>
        </Section>
      </Page>
    );
  }

  const list = (
    <Section className="lg:sticky lg:top-20 lg:-mx-4 lg:max-h-[calc(100dvh-5rem)] lg:overflow-y-auto lg:pb-32">
      <h1 className={cn("text-4xl", wide && "sr-only")}>Links</h1>
      <div className="mt-3 flex gap-2 lg:sticky lg:top-0 lg:z-2 lg:mt-0 lg:bg-background lg:pb-2">
        <SearchField className="min-w-0 flex-1" />
        <SortMenu sort={sort} setSort={setSort} filter={filter} setFilter={setFilter} />
      </div>
      {!data ? (
        <div className="px-4 pt-3"><LoadingRows /></div>
      ) : !shown.length ? (
        <div className="px-1 lg:px-4">
          <Empty
            title="No links match"
            action={
              <Button
                variant="outline"
                onClick={() => {
                  setSearch("");
                  setFilter("all");
                }}
              >
                Show all links
              </Button>
            }
          >
            Try a different word, or part of the address it goes to.
          </Empty>
        </div>
      ) : (
        <ul className="mt-2 flex flex-col lg:mt-0">
          <AnimatePresence initial={false} mode="popLayout">
            {shown.map((link, index) => (
              <LinkRow key={link.slug} link={link} index={index} current={wide && link.slug === selected?.slug} />
            ))}
          </AnimatePresence>
        </ul>
      )}
    </Section>
  );

  const detail = selected ? (
    <Detail link={selected} wide={wide} />
  ) : slug && data ? (
    <Empty title={`There’s no /${slug}`}>Check the spelling, or find it in the list of links.</Empty>
  ) : slug ? (
    <LoadingRows rows={3} />
  ) : null;

  return (
    <Page className="max-w-[80rem]">
      {wide ? (
        <div className="grid grid-cols-[21.5rem_minmax(0,1fr)] gap-16 xl:gap-20">
          {list}
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={selected?.slug ?? slug ?? "none"}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, transition: { duration: 0.08 } }}
              transition={soft}
            >
              {detail}
            </motion.div>
          </AnimatePresence>
        </div>
      ) : slug ? (
        <Section>
          <a
            href="#links"
            className="-ml-1.5 mb-2 inline-flex h-11 items-center gap-1 rounded-md text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
          >
            <ChevronLeft className="size-5" /> All links
          </a>
          {detail}
        </Section>
      ) : (
        list
      )}
    </Page>
  );
}

function SortMenu({ sort, setSort, filter, setFilter }: { sort: Sort; setSort: (s: Sort) => void; filter: Filter; setFilter: (f: Filter) => void }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          aria-label={`Sort and filter: ${SORTS[sort].label}, ${FILTERS[filter]}`}
          className={cn("px-3 font-normal lg:w-12 lg:px-0", filter === "all" ? "text-muted-foreground" : "text-brand")}
        >
          <ArrowDownWideNarrow />
          <span className="max-[24rem]:hidden lg:hidden">{SORTS[sort].label}</span>
          <ChevronDown className="lg:hidden" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuRadioGroup value={sort} onValueChange={(value) => setSort(value as Sort)}>
          {Object.entries(SORTS).map(([value, { label }]) => (
            <DropdownMenuRadioItem key={value} value={value}>{label}</DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
        <DropdownMenuSeparator />
        <DropdownMenuRadioGroup value={filter} onValueChange={(value) => setFilter(value as Filter)}>
          {Object.entries(FILTERS).map(([value, label]) => (
            <DropdownMenuRadioItem key={value} value={value}>{label}</DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function LinkRow({ link, index, current }: { link: Link; index: number; current: boolean }) {
  return (
    <motion.li layout="position" {...row(index)}>
      <a
        href={linkHref(link.slug)}
        aria-current={current || undefined}
        className={cn(
          "flex h-[4.25rem] items-center gap-3.5 rounded-xl outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset lg:px-4",
          current ? "bg-muted" : "lg:hover:bg-muted/55",
          link.disabled && "text-muted-foreground",
        )}
      >
        <TargetIcon link={link} className={cn("size-5 shrink-0", !link.disabled && "text-brand")} />
        <span className="min-w-0 flex-1 leading-snug">
          <span className="block truncate font-medium">/{link.slug}</span>
          <span className="block truncate text-sm text-muted-foreground">
            {link.disabled ? "Turned off" : prettyTarget(link.target)}
          </span>
        </span>
        <span className={cn("font-heading text-xl tabular-nums", current && "text-brand")}>
          {formatCount(link.clicks)}
          <span className="sr-only"> {link.clicks === 1 ? "click" : "clicks"}</span>
        </span>
      </a>
    </motion.li>
  );
}

function Detail({ link, wide }: { link: Link; wide: boolean }) {
  const { openDialog } = useApp();
  const enable = useEnableLink();
  const Title = wide ? "h2" : "h1";
  return (
    <article className="flex flex-col gap-7">
      <header className="flex flex-col gap-5 xl:flex-row xl:items-start xl:justify-between">
        <div className="min-w-0">
          <Title className="text-4xl leading-tight break-all sm:text-[2.75rem]">/{link.slug}</Title>
          <a
            href={link.target}
            target="_blank"
            rel="noreferrer"
            className="mt-1 inline-flex max-w-full items-center gap-2 rounded-sm text-muted-foreground outline-none hover:text-foreground hover:underline focus-visible:ring-2 focus-visible:ring-ring"
          >
            <ExternalLink className="size-4 shrink-0" />
            <span className="truncate">{prettyTarget(link.target)}</span>
          </a>
        </div>
        <div className="flex shrink-0 gap-2">
          <Button className="max-sm:flex-1" onClick={() => copy(link.url, "Link copied")}>
            <Copy /> Copy
          </Button>
          <Button variant="outline" className="max-sm:flex-1" onClick={() => openDialog({ type: "qr", slug: link.slug })}>
            <QrCode /> QR code
          </Button>
          <LinkMenu link={link} />
        </div>
      </header>
      {link.disabled ? (
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl bg-muted p-4 pl-5">
          <p>This link is turned off, so it doesn’t open.</p>
          <Button disabled={enable.isPending} onClick={() => enable.mutate(link)}>
            <Power /> Turn on
          </Button>
        </div>
      ) : (
        <LiveNow slug={link.slug} className="-mt-2" />
      )}
      <Analytics slug={link.slug} />
      <p className="text-sm break-words text-muted-foreground">
        {plural(link.clicks, "click")} all time. Created by {link.created_by} on {formatDate(link.created_at)}.
      </p>
    </article>
  );
}
