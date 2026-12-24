import "./index.css";
import { QueryClient, QueryClientProvider, useQuery } from "@tanstack/react-query";
import { AnimatePresence, MotionConfig } from "motion/react";
import { StrictMode, useEffect, useMemo, useState } from "react";
import { createRoot } from "react-dom/client";
import { AppProvider, type DialogState } from "@/components/app-context";
import { SeesMark } from "@/components/brand/sees-mark";
import { LinkDialogs } from "@/components/link-dialogs";
import { LoadError } from "@/components/page";
import { Shell } from "@/components/shell";
import { Toaster } from "@/components/ui/sonner";
import { api, ApiError, type Me } from "@/lib/api";
import { trackKeyboard } from "@/lib/keyboard";
import { useIsWide } from "@/lib/media";
import { type Route, useRoute } from "@/lib/router";
import { Links } from "@/pages/links";
import { Log } from "@/pages/log";
import { Overview } from "@/pages/overview";
import { People } from "@/pages/people";

const client = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 15_000,
      // Only connection and server trouble is worth trying again.
      retry: (count, error) =>
        count < 2 && error instanceof ApiError && (error.status === 0 || error.status >= 500),
    },
  },
});

const TITLES = { overview: "Overview", links: "Links", people: "People", log: "Audit log" };

function Screen({ route, me }: { route: Route; me: Me }) {
  switch (route.page) {
    case "links": return <Links />;
    case "link": return <Links slug={route.slug} />;
    // The server refuses these to anyone else, too.
    case "people": return me.role === "owner" ? <People /> : <Overview />;
    case "log": return me.role === "owner" ? <Log /> : <Overview />;
    default: return <Overview />;
  }
}

function App({ me }: { me: Me }) {
  const route = useRoute();
  const [dialog, openDialog] = useState<DialogState>(null);
  const [search, setSearch] = useState("");
  const app = useMemo(() => ({ me, openDialog, search, setSearch }), [me, search]);
  const wide = useIsWide();
  // Side by side, choosing a link only changes the right half, so the list stays put.
  const key = route.page !== "link" ? route.page : wide ? "links" : `link/${route.slug}`;
  const title = route.page === "link" ? `/${route.slug}` : TITLES[route.page];

  useEffect(() => {
    document.title = `${title} | SEES Links`;
  }, [title]);

  return (
    <AppProvider value={app}>
      <Shell>
        <AnimatePresence mode="wait" onExitComplete={() => window.scrollTo(0, 0)}>
          <Screen key={key} route={route} me={me} />
        </AnimatePresence>
      </Shell>
      <LinkDialogs dialog={dialog} close={() => openDialog(null)} />
    </AppProvider>
  );
}

function Boot() {
  const { data: me, error, refetch } = useQuery({ queryKey: ["me"], queryFn: api.me, staleTime: Infinity });
  if (me) return <App me={me} />;
  return (
    <main className="grid min-h-dvh place-items-center p-6">
      {error ? (
        <LoadError error={error} retry={refetch} />
      ) : (
        <div role="status" className="text-brand">
          <SeesMark className="size-16" tracesClassName="sees-traces-animate" />
          <span className="sr-only">Loading SEES Links</span>
        </div>
      )}
    </main>
  );
}

// A page left open during a deploy asks for files that no longer exist. Get the new page.
window.addEventListener("vite:preloadError", () => window.location.reload());

trackKeyboard();

createRoot(document.getElementById("app") as HTMLElement).render(
  <StrictMode>
    <QueryClientProvider client={client}>
      <MotionConfig reducedMotion="user">
        <Boot />
        <Toaster position="top-center" />
      </MotionConfig>
    </QueryClientProvider>
  </StrictMode>,
);
