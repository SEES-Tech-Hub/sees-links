import { createContext, useContext } from "react";
import type { Link, Me } from "@/lib/api";

/** Dialogs any screen can open. Only one shows at a time. */
export type DialogState =
  | { type: "create" }
  | { type: "ready"; link: Link }
  | { type: "menu"; link: Link }
  | { type: "edit"; link: Link }
  | { type: "disable"; link: Link }
  | { type: "qr"; slug: string }
  | null;

interface AppState {
  me: Me;
  openDialog: (dialog: DialogState) => void;
  search: string;
  setSearch: (search: string) => void;
}

const AppContext = createContext<AppState | null>(null);
export const AppProvider = AppContext.Provider;

export function useApp(): AppState {
  const app = useContext(AppContext);
  if (!app) throw new Error("useApp must be used inside AppProvider");
  return app;
}
