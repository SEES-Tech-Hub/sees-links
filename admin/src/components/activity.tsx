import { Link2, LogIn, Pencil, Power, TriangleAlert, UserMinus, UserPlus } from "lucide-react";
import { motion } from "motion/react";
import type { ComponentType, ReactNode } from "react";
import { cn } from "cn";
import { useApp } from "@/components/app-context";
import type { AuditEntry } from "@/lib/api";
import { countryName, formatTime, prettyTarget } from "@/lib/format";
import { row } from "@/lib/motion";
import { linkHref } from "@/lib/router";

export const ACTIONS: Record<string, string> = {
  login: "Logins",
  login_failed: "Failed logins",
  link_created: "Links created",
  link_edited: "Links changed",
  link_disabled: "Links turned off",
  link_enabled: "Links turned on",
  person_added: "People added",
  person_removed: "People removed",
};

const ICONS: Record<string, ComponentType<{ className?: string }>> = {
  login: LogIn,
  login_failed: TriangleAlert,
  link_created: Link2,
  link_edited: Pencil,
  link_disabled: Power,
  link_enabled: Power,
  person_added: UserPlus,
  person_removed: UserMinus,
};

function sentence({ action, target }: AuditEntry, who: string): ReactNode {
  const link = target && (
    <a href={linkHref(target)} className="font-medium underline decoration-input underline-offset-4 hover:decoration-foreground">
      /{target}
    </a>
  );
  const person = <b className="font-medium">{target}</b>;
  const actor = <b className="font-medium">{who}</b>;
  switch (action) {
    case "login": return <>{actor} logged in</>;
    case "login_failed":
      return who === "unknown" ? <>Someone tried to log in without a valid email</> : <>Failed login as {actor}</>;
    case "link_created": return <>{actor} created {link}</>;
    case "link_edited": return <>{actor} changed where {link} goes</>;
    case "link_disabled": return <>{actor} turned off {link}</>;
    case "link_enabled": return <>{actor} turned {link} back on</>;
    case "person_added": return <>{actor} gave {person} access</>;
    case "person_removed": return <>{actor} removed {person}</>;
    default: return <>{actor}: {action}</>;
  }
}

function detail({ action, details }: AuditEntry): string | null {
  if (!details) return null;
  if (action === "link_edited") return `${prettyTarget(details.from ?? "")} to ${prettyTarget(details.to ?? "")}`;
  if (details.target) return prettyTarget(details.target);
  return details.country ? countryName(details.country) : null;
}

export function ActivityList({ entries }: { entries: AuditEntry[] }) {
  const { me } = useApp();
  return (
    <ol className="flex flex-col">
      {entries.map((entry, index) => {
        const more = detail(entry);
        const Icon = ICONS[entry.action] ?? Pencil;
        const failed = entry.action === "login_failed";
        return (
          <motion.li key={entry.id} {...row(index)} className="flex gap-3.5 py-2.5 sm:gap-5">
            <Icon aria-hidden className={cn("mt-0.5 size-5 shrink-0", failed ? "text-destructive" : "text-brand")} />
            <div className="min-w-0 flex-1 gap-6 sm:flex sm:justify-between">
              <p className={cn("wrap-anywhere", failed && "text-destructive")}>
                {sentence(entry, entry.actor === me.email ? "You" : entry.actor)}
              </p>
              {more && <p className="text-[0.9375rem] wrap-anywhere text-muted-foreground sm:max-w-1/2 sm:text-right">{more}</p>}
            </div>
            <time
              dateTime={entry.at}
              className="w-[4.25rem] shrink-0 pt-0.5 text-right text-sm whitespace-nowrap text-muted-foreground tabular-nums"
            >
              {formatTime(entry.at)}
            </time>
          </motion.li>
        );
      })}
    </ol>
  );
}
