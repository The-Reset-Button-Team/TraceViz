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
  | "STUDY_DISABLED"
  | "CONSENT_REQUIRED"
  | "STUDY_SEQUENCE"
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

// M5 â€” Tutor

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

// M6 - Study mode

export type StudyArm = "text" | "passive" | "predict_bughunt";
export type StudyPhase = "pre" | "post" | "delayed";
export type StudyEventType =
  | "arm_exposed"
  | "prediction"
  | "bug_hunt"
  | "simulate";

export interface StudyStatusResponse {
  enabled: boolean;
  consented: boolean;
  assigned: boolean;
}

export interface ConsentRequest {
  version: string;
  granted: boolean;
}

export interface ConsentResponse {
  consented: boolean;
  version: string;
  grantedAt: string;
  revokedAt: string | null;
}

export interface StudyAssignment {
  studyId: string;
  arm: StudyArm;
  assignedAt: string;
  preTestAt: string | null;
  postTestAt: string | null;
  delayedDueAt: string;
  completedAt: string | null;
}

export interface StudyAssignmentResponse {
  assignment: StudyAssignment;
}

export interface StudyTestRequest {
  phase: StudyPhase;
  answers: unknown;
}

export interface StudyTestResponse {
  phase: StudyPhase;
  recordedAt: string;
}

export interface StudyEventRequest {
  type: StudyEventType;
  payload?: Record<string, unknown>;
}

export interface StudyEventResponse {
  id: string;
  recordedAt: string;
}

export interface StudyExportRow {
  studyId: string;
  arm: StudyArm;
  assignedAt: string;
  eventId: string | null;
  type: string | null;
  payload: unknown;
  createdAt: string | null;
}

export interface StudyExportResponse {
  rows: StudyExportRow[];
}

export interface PersonalClass {
  id: string;
  name: string;
  joinCode: string;
  teacherId: string;
  relation: "owner" | "member";
  createdAt: string;
}

export interface MeExportResponse {
  user: UserDto;
  classes: PersonalClass[];
  attempts: AttemptRecord[];
  consent: {
    version: string;
    grantedAt: string;
    revokedAt: string | null;
  } | null;
  assignment: StudyAssignment | null;
  studyEvents: Array<{
    type: string;
    payload: unknown;
    createdAt: string;
  }>;
}
