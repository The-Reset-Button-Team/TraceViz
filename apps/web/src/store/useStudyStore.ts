import { create } from "zustand";
import { apiClient, ApiClientError } from "../lib/api";
import type {
  StudyAssignment,
  StudyEventType,
  StudyPhase,
} from "../types/api";

export interface StudyState {
  statusLoaded: boolean;
  enabled: boolean;
  consented: boolean;
  assigned: boolean;
  assignment: StudyAssignment | null;
  loading: boolean;
  submitting: boolean;
  error: string | null;
  lastTestAt: Partial<Record<StudyPhase, string>>;

  loadStatus: () => Promise<void>;
  grantConsent: (granted: boolean) => Promise<boolean>;
  loadAssignment: () => Promise<void>;
  submitTest: (phase: StudyPhase, answers: unknown) => Promise<boolean>;
  recordEvent: (
    type: StudyEventType,
    payload?: Record<string, unknown>,
  ) => Promise<void>;
  deleteAccount: () => Promise<boolean>;
  reset: () => void;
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

const initialState = {
  statusLoaded: false,
  enabled: false,
  consented: false,
  assigned: false,
  assignment: null,
  loading: false,
  submitting: false,
  error: null,
  lastTestAt: {},
} as const;

export const useStudyStore = create<StudyState>((set, get) => ({
  ...initialState,
  lastTestAt: {},

  reset: () => set({ ...initialState, lastTestAt: {} }),

  loadStatus: async () => {
    set({ loading: true, error: null });
    try {
      const status = await apiClient.getStudyStatus();
      set({
        statusLoaded: true,
        enabled: status.enabled,
        consented: status.consented,
        assigned: status.assigned,
        loading: false,
      });
      if (status.enabled && status.assigned) {
        await get().loadAssignment();
      }
    } catch (err) {
      set({
        statusLoaded: true,
        loading: false,
        error: errorMessage(err),
      });
    }
  },

  grantConsent: async (granted) => {
    set({ submitting: true, error: null });
    try {
      const consent = await apiClient.setStudyConsent({
        version: "v1",
        granted,
      });
      set({ consented: consent.consented, submitting: false });
      if (granted) {
        await get().loadAssignment();
      }
      return true;
    } catch (err) {
      set({ submitting: false, error: errorMessage(err) });
      return false;
    }
  },

  loadAssignment: async () => {
    set({ loading: true, error: null });
    try {
      const { assignment } = await apiClient.getStudyAssignment();
      set({
        assignment,
        assigned: true,
        loading: false,
        lastTestAt: {
          ...get().lastTestAt,
          ...(assignment.preTestAt ? { pre: assignment.preTestAt } : {}),
          ...(assignment.postTestAt ? { post: assignment.postTestAt } : {}),
        },
      });
    } catch (err) {
      set({ loading: false, error: errorMessage(err) });
    }
  },

  submitTest: async (phase, answers) => {
    set({ submitting: true, error: null });
    try {
      const result = await apiClient.submitStudyTest(phase, answers);
      set((state) => ({
        submitting: false,
        lastTestAt: {
          ...state.lastTestAt,
          [phase]: result.recordedAt,
        },
        assignment: state.assignment
          ? {
              ...state.assignment,
              ...(phase === "pre" ? { preTestAt: result.recordedAt } : {}),
              ...(phase === "post"
                ? { postTestAt: result.recordedAt, completedAt: result.recordedAt }
                : {}),
            }
          : null,
      }));
      return true;
    } catch (err) {
      set({ submitting: false, error: errorMessage(err) });
      return false;
    }
  },

  recordEvent: async (type, payload) => {
    try {
      await apiClient.recordStudyEvent(
        payload === undefined ? { type } : { type, payload },
      );
    } catch {
      // activity logging is non-blocking telemetry
    }
  },

  deleteAccount: async () => {
    set({ submitting: true, error: null });
    try {
      await apiClient.deleteMe();
      set({ submitting: false });
      get().reset();
      return true;
    } catch (err) {
      set({ submitting: false, error: errorMessage(err) });
      return false;
    }
  },
}));
