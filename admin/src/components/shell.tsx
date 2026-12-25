import { ChartNoAxesColumn, History, Link2, LogOut, Plus, UserRound, Users } from "lucide-react";
import { motion } from "motion/react";
import type { ComponentType, ReactNode } from "react";
import { cn } from "cn";
import { useApp } from "@/components/app-context";
import { SeesMark } from "@/components/brand/sees-mark";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { capitalize } from "@/lib/format";
import { soft } from "@/lib/motion";
import { useRoute } from "@/lib/router";

export function Shell({ children }: { children: ReactNode }) {
  return (
    <>
      <TopBar />
      <main className="px-5 pt-3 pb-36 sm:px-12 sm:pt-6">{children}</main>
      <Dock />
    </>
  );
}

function TopBar() {
  const { me } = useApp();
  return (
    <header className="sticky top-0 z-20 flex h-[4.5rem] items-center justify-between bg-background px-5 sm:px-12">
      <a
        href="#overview"
        className="flex items-center gap-2.5 rounded-md text-brand outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <SeesMark className="size-[2.125rem]" />
        <span className="text-lg font-semibold tracking-tight">SEES Links</span>
      </a>
      <DropdownMenu>
        <DropdownMenuTrigger
          aria-label={`Account: ${me.email}`}
          className="-mr-3 grid size-12 place-items-center rounded-xl outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring aria-expanded:bg-muted"
        >
          <UserRound className="size-5" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" sideOffset={4} className="max-w-72">
          <DropdownMenuLabel className="px-3 py-2">
            <span className="block truncate text-base font-medium text-foreground">{me.email}</span>
            <span className="text-sm font-normal text-muted-foreground">{capitalize(me.role)}</span>
          </DropdownMenuLabel>
          <DropdownMenuSeparator />
          <DropdownMenuItem asChild>
            <a href="/api/logout">
              <LogOut /> Log out
            </a>
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </header>
  );
}

function DockItem({ href, label, icon: Icon, active }: { href: string; label: string; icon: ComponentType<{ className?: string }>; active: boolean }) {
  return (
    <a
      href={href}
      aria-current={active ? "page" : undefined}
      className={cn(
        "relative z-1 flex h-full min-w-0 flex-1 rounded-2xl text-xs font-medium outline-none transition-colors focus-visible:ring-2 focus-visible:ring-dock-active focus-visible:ring-inset",
        active ? "text-dock-active" : "text-dock-idle hover:text-white",
      )}
    >
      <motion.span whileTap={{ scale: 0.94 }} className="flex flex-1 flex-col items-center justify-center gap-[3px]">
        <Icon className="size-[1.3125rem]" />
        {label}
      </motion.span>
    </a>
  );
}

/** The floating dock, with a notch that holds the "new link" button. Only the owner gets all four tabs. */
function Dock() {
  const { me, openDialog } = useApp();
  const { page } = useRoute();
  const owner = me.role === "owner";
  const overview = <DockItem href="#overview" label="Overview" icon={ChartNoAxesColumn} active={page === "overview"} />;
  const links = <DockItem href="#links" label="Links" icon={Link2} active={page === "links" || page === "link"} />;
  return (
    <motion.nav
      aria-label="Main"
      initial={{ y: 16, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      transition={soft}
      className={cn(
        "fixed inset-x-4 bottom-[calc(1rem+env(safe-area-inset-bottom))] z-30 mx-auto flex h-16 items-center sm:bottom-6",
        owner ? "max-w-[27.5rem]" : "max-w-72",
      )}
    >
      <span aria-hidden className="absolute inset-0 flex text-dock">
        <span className="flex-1 rounded-l-full bg-current" />
        <svg viewBox="0 0 104 64" preserveAspectRatio="none" className="-mx-px h-full w-[calc(6.5rem+2px)] overflow-visible">
          <path fill="currentColor" d="M-1 0 H6 C13 0 18 3 18 8 A34 34 0 0 0 86 8 C86 3 91 0 98 0 H105 V64 H-1 Z" />
        </svg>
        <span className="flex-1 rounded-r-full bg-current" />
      </span>
      <div className="flex h-full min-w-0 flex-1 pl-3">
        {overview}
        {owner && links}
      </div>
      <div className="relative h-full w-24 shrink-0">
        <motion.button
          type="button"
          aria-label="New link"
          onClick={() => openDialog({ type: "create" })}
          whileTap={{ scale: 0.94 }}
          transition={{ duration: 0.15 }}
          className="absolute -top-5 left-1/2 -ml-7 grid size-14 place-items-center rounded-full bg-plus text-plus-foreground outline-none focus-visible:ring-3 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
        >
          <Plus className="size-7" />
        </motion.button>
      </div>
      <div className="flex h-full min-w-0 flex-1 pr-3">
        {owner ? (
          <>
            <DockItem href="#people" label="People" icon={Users} active={page === "people"} />
            <DockItem href="#log" label="Audit log" icon={History} active={page === "log"} />
          </>
        ) : (
          links
        )}
      </div>
    </motion.nav>
  );
}
