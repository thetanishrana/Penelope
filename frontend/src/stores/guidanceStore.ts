import { create } from "zustand";

const STORAGE_KEY = "penelope_guidance";

interface PersistedState {
  tourCompleted: boolean;
  heroDismissed: boolean;
}

function loadPersisted(): PersistedState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) return JSON.parse(raw) as PersistedState;
  } catch {
    // ignore
  }
  return { tourCompleted: false, heroDismissed: false };
}

function persist(state: PersistedState) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

interface GuidanceState {
  tourCompleted: boolean;
  tourActive: boolean;
  tourStep: number;
  heroDismissed: boolean;

  startTour: () => void;
  nextStep: (totalSteps: number) => void;
  prevStep: () => void;
  skipTour: () => void;
  completeTour: () => void;
  dismissHero: () => void;
  resetTour: () => void;
}

export const useGuidanceStore = create<GuidanceState>((set) => {
  const persisted = loadPersisted();

  return {
    tourCompleted: persisted.tourCompleted,
    tourActive: false,
    tourStep: 0,
    heroDismissed: persisted.heroDismissed,

    startTour: () => set({ tourActive: true, tourStep: 0 }),

    nextStep: (totalSteps: number) =>
      set((s) => {
        if (s.tourStep >= totalSteps - 1) {
          persist({ tourCompleted: true, heroDismissed: s.heroDismissed });
          return { tourActive: false, tourStep: 0, tourCompleted: true };
        }
        return { tourStep: s.tourStep + 1 };
      }),

    prevStep: () =>
      set((s) => ({
        tourStep: Math.max(0, s.tourStep - 1),
      })),

    skipTour: () =>
      set((s) => {
        persist({ tourCompleted: true, heroDismissed: s.heroDismissed });
        return { tourActive: false, tourStep: 0, tourCompleted: true };
      }),

    completeTour: () =>
      set((s) => {
        persist({ tourCompleted: true, heroDismissed: s.heroDismissed });
        return { tourActive: false, tourStep: 0, tourCompleted: true };
      }),

    dismissHero: () =>
      set((s) => {
        persist({ tourCompleted: s.tourCompleted, heroDismissed: true });
        return { heroDismissed: true };
      }),

    resetTour: () => {
      persist({ tourCompleted: false, heroDismissed: false });
      set({ tourCompleted: false, tourActive: false, tourStep: 0, heroDismissed: false });
    },
  };
});
