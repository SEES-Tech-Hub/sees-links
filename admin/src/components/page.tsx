import { motion } from "motion/react";
import type { ReactNode } from "react";
import { cn } from "cn";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { errorMessage } from "@/lib/api";
import { page, section } from "@/lib/motion";

export function Page({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <motion.div
      variants={page}
      initial="hidden"
      animate="shown"
      exit="gone"
      className={cn("mx-auto flex max-w-[55rem] flex-col gap-6", className)}
    >
      {children}
    </motion.div>
  );
}

export function Section({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <motion.section variants={section} className={className}>
      {children}
    </motion.section>
  );
}

export function PageHeader({
  title,
  note,
  children,
}: {
  title: ReactNode;
  note?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <motion.header
      variants={section}
      className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3"
    >
      <div className="min-w-0">
        <h1 className="text-4xl leading-tight sm:text-[2.75rem]">{title}</h1>
        {note && <div className="mt-1 max-w-[60ch] text-muted-foreground">{note}</div>}
      </div>
      {children && <div className="flex flex-wrap items-center gap-2">{children}</div>}
    </motion.header>
  );
}

export function Empty({
  title,
  children,
  action,
}: {
  title: string;
  children: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-start gap-2 py-8">
      <h2 className="text-3xl">{title}</h2>
      <p className="max-w-[45ch] text-muted-foreground">{children}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function LoadError({ error, retry }: { error: unknown; retry: () => void }) {
  return (
    <div role="alert" className="flex flex-wrap items-center gap-x-6 gap-y-3">
      <p className="text-destructive">{errorMessage(error)}</p>
      <Button variant="outline" onClick={retry}>
        Try again
      </Button>
    </div>
  );
}

export function LoadingRows({ rows = 5 }: { rows?: number }) {
  return (
    <div role="status" className="flex flex-col gap-7 pt-3">
      <span className="sr-only">Loading</span>
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="space-y-2" style={{ opacity: 1 - i / (rows + 1) }}>
          <Skeleton className="h-5 w-32" />
          <Skeleton className="h-4 w-3/5" />
        </div>
      ))}
    </div>
  );
}
