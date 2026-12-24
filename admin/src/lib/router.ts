import { useSyncExternalStore } from "react";

export type Route =
  | { page: "overview" | "links" | "people" | "log" }
  | { page: "link"; slug: string };

/** #links, #links/dinner, #people, #log. Anything else is the overview. */
function parse(hash: string): Route {
  const [page, ...rest] = hash.replace(/^#\/?/, "").split("/");
  if (page === "links" && rest.length) {
    try {
      return { page: "link", slug: decodeURIComponent(rest.join("/")) };
    } catch {
      return { page: "links" };
    }
  }
  return page === "links" || page === "people" || page === "log" ? { page } : { page: "overview" };
}

const subscribe = (onChange: () => void) => {
  window.addEventListener("hashchange", onChange);
  return () => window.removeEventListener("hashchange", onChange);
};

export const useRoute = () => parse(useSyncExternalStore(subscribe, () => window.location.hash));
export const linkHref = (slug: string) => `#links/${encodeURIComponent(slug)}`;
