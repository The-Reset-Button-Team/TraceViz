import type {
  AuthResponse,
  BatchAttemptsRequest,
  BatchAttemptsResponse,
  ClassListResponse,
  ClassReportResponse,
  ClassResponse,
  ConsentRequest,
  ConsentResponse,
  CreateClassRequest,
  CsrfResponse,
  ErrorEnvelope,
  JoinClassRequest,
  ListAttemptsResponse,
  LoginRequest,
  MeExportResponse,
  RegisterRequest,
  StudyAssignmentResponse,
  StudyEventRequest,
  StudyEventResponse,
  StudyExportResponse,
  StudyPhase,
  StudyStatusResponse,
  StudyTestResponse,
  TutorHintRequest,
  TutorHintResponse,
} from "../types/api";

const API_BASE =
  (import.meta.env.VITE_API_BASE as string | undefined) ?? "/api";

export class ApiClientError extends Error {
  readonly status: number;
  readonly code: string;
  readonly requestId: string;

  constructor(status: number, code: string, message: string, requestId: string) {
    super(message);
    this.name = "ApiClientError";
    this.status = status;
    this.code = code;
    this.requestId = requestId;
  }
}

let cachedCsrfToken: string | null = null;

export function resetCsrfCache(): void {
  cachedCsrfToken = null;
}

async function parseError(res: Response): Promise<ApiClientError> {
  try {
    const body = (await res.json()) as Partial<ErrorEnvelope>;
    if (body.error) {
      return new ApiClientError(
        res.status,
        body.error.code,
        body.error.message,
        body.error.requestId,
      );
    }
  } catch {
    // ignore non-JSON body
  }
  return new ApiClientError(
    res.status,
    "INTERNAL_ERROR",
    `Request failed with status ${String(res.status)}`,
    "unknown",
  );
}

async function ensureCsrfToken(): Promise<string> {
  if (cachedCsrfToken) {
    return cachedCsrfToken;
  }
  const res = await fetch(`${API_BASE}/auth/csrf`, {
    method: "GET",
    credentials: "include",
  });
  if (!res.ok) {
    throw await parseError(res);
  }
  const data = (await res.json()) as CsrfResponse;
  cachedCsrfToken = data.csrfToken;
  return cachedCsrfToken;
}

async function requestJson<T>(
  path: string,
  options: {
    method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
    body?: unknown;
  },
): Promise<T> {
  const headers: Record<string, string> = {};
  if (options.body !== undefined) {
    headers["Content-Type"] = "application/json";
  }

  if (options.method !== "GET") {
    headers["x-csrf-token"] = await ensureCsrfToken();
  }

  const res = await fetch(`${API_BASE}${path}`, {
    method: options.method,
    credentials: "include",
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : null,
  });

  if (res.status === 403 && options.method !== "GET") {
    const err = await parseError(res);
    if (err.code === "CSRF_INVALID") {
      cachedCsrfToken = null;
      headers["x-csrf-token"] = await ensureCsrfToken();
      const retry = await fetch(`${API_BASE}${path}`, {
        method: options.method,
        credentials: "include",
        headers,
        body:
          options.body !== undefined ? JSON.stringify(options.body) : null,
      });
      if (!retry.ok) {
        throw await parseError(retry);
      }
      return (await retry.json()) as T;
    }
    throw err;
  }

  if (!res.ok) {
    throw await parseError(res);
  }

  return (await res.json()) as T;
}

export const apiClient = {
  getMe: (): Promise<AuthResponse> =>
    requestJson<AuthResponse>("/me", { method: "GET" }),

  register: (body: RegisterRequest): Promise<AuthResponse> =>
    requestJson<AuthResponse>("/auth/register", { method: "POST", body }),

  login: (body: LoginRequest): Promise<AuthResponse> =>
    requestJson<AuthResponse>("/auth/login", { method: "POST", body }),

  logout: async (): Promise<void> => {
    await requestJson<{ ok: true }>("/auth/logout", { method: "POST" });
  },

  oauthUrl: (provider: "github" | "google"): string =>
    `${API_BASE}/auth/oauth/${provider}`,

  getClasses: (): Promise<ClassListResponse> =>
    requestJson<ClassListResponse>("/classes", { method: "GET" }),

  createClass: (body: CreateClassRequest): Promise<ClassResponse> =>
    requestJson<ClassResponse>("/classes", { method: "POST", body }),

  joinClass: (body: JoinClassRequest): Promise<ClassResponse> =>
    requestJson<ClassResponse>("/classes/join", { method: "POST", body }),

  getClass: (id: string): Promise<ClassResponse> =>
    requestJson<ClassResponse>(`/classes/${id}`, { method: "GET" }),

  postAttempts: (body: BatchAttemptsRequest): Promise<BatchAttemptsResponse> =>
    requestJson<BatchAttemptsResponse>("/attempts", { method: "POST", body }),

  getMyAttempts: (params?: {
    algorithm?: string;
    since?: string;
  }): Promise<ListAttemptsResponse> => {
    const search = new URLSearchParams();
    if (params?.algorithm) {
      search.set("algorithm", params.algorithm);
    }
    if (params?.since) {
      search.set("since", params.since);
    }
    const qs = search.toString();
    return requestJson<ListAttemptsResponse>(
      `/me/attempts${qs ? `?${qs}` : ""}`,
      { method: "GET" },
    );
  },

  getClassReport: (classId: string): Promise<ClassReportResponse> =>
    requestJson<ClassReportResponse>(`/classes/${classId}/report`, {
      method: "GET",
    }),

  getClassReportCsvUrl: (classId: string): string =>
    `${API_BASE}/classes/${classId}/report.csv`,

  requestTutorHint: (body: TutorHintRequest): Promise<TutorHintResponse> =>
    requestJson<TutorHintResponse>("/tutor/hint", { method: "POST", body }),

  // M6 - Study mode

  getStudyStatus: (): Promise<StudyStatusResponse> =>
    requestJson<StudyStatusResponse>("/study/status", { method: "GET" }),

  setStudyConsent: (body: ConsentRequest): Promise<ConsentResponse> =>
    requestJson<ConsentResponse>("/study/consent", { method: "POST", body }),

  getStudyAssignment: (): Promise<StudyAssignmentResponse> =>
    requestJson<StudyAssignmentResponse>("/study/assignment", {
      method: "GET",
    }),

  submitStudyTest: (
    phase: StudyPhase,
    answers: unknown,
  ): Promise<StudyTestResponse> =>
    requestJson<StudyTestResponse>("/study/test", {
      method: "POST",
      body: { phase, answers },
    }),

  recordStudyEvent: (
    body: StudyEventRequest,
  ): Promise<StudyEventResponse> =>
    requestJson<StudyEventResponse>("/study/events", {
      method: "POST",
      body,
    }),

  getStudyExport: (): Promise<StudyExportResponse> =>
    requestJson<StudyExportResponse>("/study/export", { method: "GET" }),

  getStudyExportCsvUrl: (): string => `${API_BASE}/study/export.csv`,

  getMeExport: (): Promise<MeExportResponse> =>
    requestJson<MeExportResponse>("/me/export", { method: "GET" }),

  deleteMe: async (): Promise<void> => {
    await requestJson<{ deleted: true }>("/me", { method: "DELETE" });
  },
};
