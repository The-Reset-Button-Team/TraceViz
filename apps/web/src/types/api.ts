export type Role = "learner" | "teacher";

export type ErrorCode =
  | "VALIDATION_ERROR"
  | "UNAUTHORIZED"
  | "FORBIDDEN"
  | "CSRF_INVALID"
  | "NOT_FOUND"
  | "CONFLICT"
  | "RATE_LIMITED"
  | "BAD_REQUEST"
  | "OAUTH_ERROR"
  | "INTERNAL_ERROR";

export interface ErrorEnvelope {
  error: {
    code: ErrorCode;
    message: string;
    requestId: string;
  };
}

export interface UserDto {
  id: string;
  email: string;
  role: Role;
  createdAt: string;
}

export interface AuthResponse {
  user: UserDto;
}

export interface CsrfResponse {
  csrfToken: string;
}

export interface RegisterRequest {
  email: string;
  password: string;
  role?: Role;
}

export interface LoginRequest {
  email: string;
  password: string;
}

export interface ClassSummary {
  id: string;
  name: string;
  joinCode: string;
  teacherId: string;
  memberCount: number;
  createdAt: string;
}

export interface ClassMemberDto {
  learnerId: string;
  learnerRef: string;
  email?: string;
  joinedAt: string;
}

export interface ClassDetail extends ClassSummary {
  members?: ClassMemberDto[];
}

export interface ClassListResponse {
  classes: ClassSummary[];
}

export interface ClassResponse {
  class: ClassDetail;
}

export interface CreateClassRequest {
  name: string;
}

export interface JoinClassRequest {
  joinCode: string;
}

export type AttemptMode = "watch" | "predict" | "simulate" | "bug_hunt";

export interface AttemptEventInput {
  clientAttemptId: string;
  classId?: string | null;
  algorithm: string;
  traceHash: string;
  traceEventCount: number;
  mode: AttemptMode;
  seq: number;
  eventType: string;
  chosen: unknown;
  correct: boolean;
  latencyMs: number;
}

export interface BatchAttemptsRequest {
  attempts: AttemptEventInput[];
}

export interface BatchAttemptsResponse {
  accepted: number;
  duplicates: number;
}

export interface AttemptRecord {
  id: string;
  classId: string | null;
  algorithm: string;
  traceHash: string;
  mode: AttemptMode;
  seq: number;
  eventType: string;
  chosen: unknown;
  correct: boolean;
  latencyMs: number;
  clientAttemptId: string;
  createdAt: string;
}

export interface ListAttemptsResponse {
  attempts: AttemptRecord[];
}

export interface MisconceptionRow {
  learnerRef: string;
  learnerEmail?: string;
  algorithm: string;
  eventType: string;
  seq: number;
  attempts: number;
  mispredictions: number;
  accuracy: number;
}

export interface ClassReportResponse {
  classId: string;
  className: string;
  rows: MisconceptionRow[];
}

// M5 — Tutor

export interface TutorHintRequest {
  algorithm: string;
  input: unknown;
  seq: number;
  level: "question" | "pointer" | "answer";
  attempts: Array<{ seq: number; correct: boolean }>;
}

export interface TutorHintResponse {
  hint: string;
  source: "template" | "llm";
  promptVersion: string;
  filtered: boolean;
  filterReason: string | null;
}
