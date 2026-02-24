import { create } from "zustand";

type ThemePreference = "dark" | "light" | "system";
type ResolvedTheme = "dark" | "light";

interface ThemeState {
  preference: ThemePreference;
  theme: ResolvedTheme;
  toggleTheme: () => void;
  setTheme: (pref: ThemePreference) => void;
}

function resolveTheme(pref: ThemePreference): ResolvedTheme {
  if (pref === "system") {
    return window.matchMedia("(prefers-color-scheme: dark)").matches
      ? "dark"
      : "light";
  }
  return pref;
}

function getInitialPreference(): ThemePreference {
  const saved = localStorage.getItem("theme");
  if (saved === "light" || saved === "dark" || saved === "system") return saved;
  return "dark";
}

function applyTheme(theme: ResolvedTheme) {
  document.documentElement.setAttribute("data-theme", theme);
}

const initialPref = getInitialPreference();
const initialResolved = resolveTheme(initialPref);
applyTheme(initialResolved);

let mediaQuery: MediaQueryList | null = null;
let mediaHandler: ((e: MediaQueryListEvent) => void) | null = null;

function setupSystemListener(store: { getState: () => ThemeState }) {
  cleanupSystemListener();
  mediaQuery = window.matchMedia("(prefers-color-scheme: dark)");
  mediaHandler = (e) => {
    const state = store.getState();
    if (state.preference === "system") {
      const resolved: ResolvedTheme = e.matches ? "dark" : "light";
      applyTheme(resolved);
      store.getState = () => ({ ...state, theme: resolved });
      useThemeStore.setState({ theme: resolved });
    }
  };
  mediaQuery.addEventListener("change", mediaHandler);
}

function cleanupSystemListener() {
  if (mediaQuery && mediaHandler) {
    mediaQuery.removeEventListener("change", mediaHandler);
    mediaQuery = null;
    mediaHandler = null;
  }
}

export const useThemeStore = create<ThemeState>((set, get) => {
  const store = { getState: get };

  if (initialPref === "system") {
    setTimeout(() => setupSystemListener(store), 0);
  }

  return {
    preference: initialPref,
    theme: initialResolved,

    toggleTheme: () => {
      const current = get().theme;
      const next: ResolvedTheme = current === "dark" ? "light" : "dark";
      applyTheme(next);
      localStorage.setItem("theme", next);
      cleanupSystemListener();
      set({ preference: next, theme: next });
    },

    setTheme: (pref: ThemePreference) => {
      localStorage.setItem("theme", pref);
      const resolved = resolveTheme(pref);
      applyTheme(resolved);

      if (pref === "system") {
        setupSystemListener(store);
      } else {
        cleanupSystemListener();
      }

      set({ preference: pref, theme: resolved });
    },
  };
});
