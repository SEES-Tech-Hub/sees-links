import { useSyncExternalStore } from "react";

// Wide screens show the list of links and one link's details side by side.
const wide = window.matchMedia("(min-width: 64rem)");
const subscribe = (onChange: () => void) => {
  wide.addEventListener("change", onChange);
  return () => wide.removeEventListener("change", onChange);
};
export const useIsWide = () => useSyncExternalStore(subscribe, () => wide.matches);
