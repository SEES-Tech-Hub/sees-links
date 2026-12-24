import { Download, Ellipsis, ExternalLink, Pencil, Power } from "lucide-react";
import type { ComponentType } from "react";
import { useApp } from "@/components/app-context";
import { useEnableLink } from "@/components/link-dialogs";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { api, type Link } from "@/lib/api";
import { useIsWide } from "@/lib/media";

interface Action {
  label: string;
  icon: ComponentType<{ className?: string }>;
  danger?: boolean;
  href?: string;
  download?: boolean;
  run?: () => void;
}

/** What you can do with a link, shared by the menu and the phone sheet. */
export function useLinkActions(link: Link): Action[] {
  const { openDialog } = useApp();
  const enable = useEnableLink();
  return [
    { label: "Open the destination", icon: ExternalLink, href: link.target },
    { label: "Change the destination", icon: Pencil, run: () => openDialog({ type: "edit", link }) },
    { label: "Download clicks as CSV", icon: Download, href: api.exportUrl(365, link.slug), download: true },
    link.disabled
      ? { label: "Turn on this link", icon: Power, run: () => enable.mutate(link) }
      : { label: "Turn off this link", icon: Power, danger: true, run: () => openDialog({ type: "disable", link }) },
  ];
}

/** Opens a menu on wide screens and a sheet on phones. */
export function LinkMenu({ link }: { link: Link }) {
  const { openDialog } = useApp();
  const actions = useLinkActions(link);
  const wide = useIsWide();
  const trigger = (
    <Button
      variant="outline"
      size="icon"
      aria-label={`More for /${link.slug}`}
      onClick={wide ? undefined : () => openDialog({ type: "menu", link })}
    >
      <Ellipsis />
    </Button>
  );
  if (!wide) return trigger;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>{trigger}</DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-66">
        {actions.map(({ label, icon: Icon, danger, href, download, run }) => (
          <DropdownMenuItem key={label} asChild={Boolean(href)} variant={danger ? "destructive" : "default"} onSelect={run}>
            {href ? (
              <a href={href} download={download} target={download ? undefined : "_blank"} rel="noreferrer">
                <Icon /> {label}
              </a>
            ) : (
              <>
                <Icon /> {label}
              </>
            )}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
