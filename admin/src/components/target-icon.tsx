import { ClipboardList, FileText, Folder, Globe, MessageCircle, Power } from "lucide-react";
import type { Link } from "@/lib/api";

/** An icon for the kind of thing a link opens. */
export function TargetIcon({ link, className }: { link: Pick<Link, "target" | "disabled">; className?: string }) {
  const Icon = link.disabled ? Power : iconFor(link.target);
  return <Icon aria-hidden className={className} />;
}

function iconFor(target: string) {
  if (/^https?:\/\/(forms\.(gle|office)|docs\.google\.com\/forms)/i.test(target)) return ClipboardList;
  if (/whatsapp\.com|wa\.me|t\.me|discord\./i.test(target)) return MessageCircle;
  if (/drive\.google\.com|dropbox\.com|onedrive/i.test(target)) return Folder;
  if (/docs\.google\.com|\.pdf($|\?)/i.test(target)) return FileText;
  return Globe;
}
