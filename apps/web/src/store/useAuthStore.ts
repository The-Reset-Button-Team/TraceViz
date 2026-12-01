import { create } from "zustand";
import { apiClient, ApiClientError } from "../lib/api";
import type {
  AttemptEventInput,
  AttemptRecord,
  ClassReportResponse,
  ClassSummary,
  Role,
  UserDto,
} from "../types/api";

export type AppView = "lab" | "classes" | "auth" | "study";

export interface AuthState {
  view: AppView;
  user: UserDto | null;
  authLoading: boolean;
  authError: string | null;
  classes: ClassSummary[];
  classesLoading: boolean;
  classesError: string | null;
  activeClassId: string | null;
  attempts: AttemptRecord[];
  selectedClassId: string | null;
  report: ClassReportResponse | null;
  reportLoading: boolean;
  reportError: string | null;

  setView: (view: AppView) => void;
  setActiveClassId: (classId: string | null) => void;
  resetSession: () => void;
  bootstrap: () => Promise<void>;
  login: (email: string, password: string) => Promise<boolean>;
  register: (email: string, password: string, role?: Role) => Promise<boolean>;
  logout: () => Promise<void>;
  loadClasses: () => Promise<void>;
  createClass: (name: string) => Promise<boolean>;
  joinClass: (joinCode: string) => Promise<boolean>;
  loadAttempts: () => Promise<void>;
  loadReport: (classId: string) => Promise<void>;
  recordAttempt: (
    event: Omit<AttemptEventInput, "clientAttemptId" | "classId">,
  ) => void;
}

function errorMessage(err: unknown): string {
  if (err instanceof ApiClientError) {
    return err.message;
  }
  if (err instanceof Error) {
    return err.message;
  }
  return "Unexpected error";
}

export const useAuthStore = create<AuthState>((set, get) => ({
  view: "lab",
  user: null,
  authLoading: false,
  authError: null,
  classes: [],
  classesLoading: false,
  classesError: null,
  activeClassId: null,
  attempts: [],
  selectedClassId: null,
  report: null,
  reportLoading: false,
  reportError: null,

  setView: (view) => set({ view, authError: null }),
  setActiveClassId: (activeClassId) => set({ activeClassId }),

  resetSession: () =>
    set({
      user: null,
      classes: [],
      attempts: [],
      activeClassId: null,
      selectedClassId: null,
      report: null,
      view: "lab",
    }),

  bootstrap: async () => {
    set({ authLoading: true });
    try {
      const { user } = await apiClient.getMe();
      set({ user, authLoading: false, authError: null });
      await Promise.all([get().loadClasses(), get().loadAttempts()]);
    } catch {
      set({ user: null, authLoading: false });
    }
  },

  login: async (email, password) => {
    set({ authLoading: true, authError: null });
    try {
      const { user } = await apiClient.login({ email, password });
      set({ user, authLoading: false, view: "classes" });
      await Promise.all([get().loadClasses(), get().loadAttempts()]);
      return true;
    } catch (err) {
      set({ authLoading: false, authError: errorMessage(err) });
      return false;
    }
  },

  register: async (email, password, role) => {
    set({ authLoading: true, authError: null });
    try {
      const { user } = await apiClient.register(
        role !== undefined ? { email, password, role } : { email, password },
      );
      set({ user, authLoading: false, view: "classes" });
      await Promise.all([get().loadClasses(), get().loadAttempts()]);
      return true;
    } catch (err) {
      set({ authLoading: false, authError: errorMessage(err) });
      return false;
    }
  },

  logout: async () => {
    try {
      await apiClient.logout();
    } catch {
      // the local session is cleared even if the network call fails
    } finally {
      get().resetSession();
    }
  },

  loadClasses: async () => {
    if (!get().user) {
      return;
    }
    set({ classesLoading: true, classesError: null });
    try {
      const { classes } = await apiClient.getClasses();
      const first = classes[0]?.id ?? null;
      set((state) => ({
        classes,
        classesLoading: false,
        activeClassId: state.activeClassId ?? first,
      }));
    } catch (err) {
      set({ classesLoading: false, classesError: errorMessage(err) });
    }
  },

  createClass: async (name) => {
    set({ classesError: null });
    try {
      const { class: created } = await apiClient.createClass({ name });
      set((state) => ({
        classes: [created, ...state.classes],
        selectedClassId: created.id,
      }));
      await get().loadReport(created.id);
      return true;
    } catch (err) {
      set({ classesError: errorMessage(err) });
      return false;
    }
  },

  joinClass: async (joinCode) => {
    set({ classesError: null });
    try {
      const { class: joined } = await apiClient.joinClass({ joinCode });
      set((state) => {
        const exists = state.classes.some((c) => c.id === joined.id);
        return {
          classes: exists
            ? state.classes.map((c) => (c.id === joined.id ? joined : c))
            : [joined, ...state.classes],
          activeClassId: joined.id,
        };
      });
      return true;
    } catch (err) {
      set({ classesError: errorMessage(err) });
      return false;
    }
  },

  loadAttempts: async () => {
    if (!get().user) {
      return;
    }
    try {
      const { attempts } = await apiClient.getMyAttempts();
      set({ attempts });
    } catch {
      // non-fatal
    }
  },

  loadReport: async (classId) => {
    set({
      selectedClassId: classId,
      reportLoading: true,
      reportError: null,
    });
    try {
      const report = await apiClient.getClassReport(classId);
      set({ report, reportLoading: false });
    } catch (err) {
      set({ reportLoading: false, reportError: errorMessage(err) });
    }
  },

  recordAttempt: (event) => {
    const state = get();
    if (!state.user) {
      return;
    }
    const clientAttemptId =
      typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
        ? crypto.randomUUID()
        : `${String(Date.now())}-${Math.random().toString(36).slice(2)}`;

    void apiClient
      .postAttempts({
        attempts: [
          {
            ...event,
            clientAttemptId,
            classId: state.activeClassId,
          },
        ],
      })
      .then(() => get().loadAttempts())
      .catch(() => {
        // non-blocking attempt telemetry
      });
  },
}));
