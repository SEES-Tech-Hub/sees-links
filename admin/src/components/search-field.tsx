import { Search } from "lucide-react";
import { useEffect, useRef } from "react";
import { cn } from "cn";
import { useApp } from "@/components/app-context";
import { Input } from "@/components/ui/input";

export function SearchField({ className }: { className?: string }) {
  const { search, setSearch } = useApp();
  const input = useRef<HTMLInputElement>(null);

  // "/" jumps to the search box, unless they're already typing somewhere.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const typing = (event.target as HTMLElement).closest("input, textarea, select, [role=dialog]");
      if (event.key !== "/" || typing || event.metaKey || event.ctrlKey) return;
      if (!input.current?.offsetParent) return;
      event.preventDefault();
      input.current.focus();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return (
    <div className={cn("relative", className)}>
      <Search aria-hidden className="pointer-events-none absolute top-3.5 left-4 size-5 text-muted-foreground" />
      <Input
        ref={input}
        type="search"
        value={search}
        onChange={(event) => setSearch(event.target.value)}
        placeholder="Search links"
        aria-label="Search links"
        className="h-12 border-transparent bg-muted pl-12"
      />
    </div>
  );
}
