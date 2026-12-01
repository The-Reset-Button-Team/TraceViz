/**
 * Versioned study consent. Consent must be recorded (and not revoked) before
 * an arm is assigned. Revoking keeps the original grant time for the audit
 * trail; re-consenting starts a fresh grant.
 */

import {
  createAssignment,
  type AssignmentInput,
} from "./assign";
import type { ConsentRecord, StudyAssignment } from "./types";

/** Bump when the participant-facing protocol text changes materially. */
export const STUDY_CONSENT_VERSION = "study-consent/v1";

export class ConsentRequiredError extends Error {
  constructor(message = "Study consent is required before assignment") {
    super(message);
    this.name = "ConsentRequiredError";
  }
}

function toIso(value: string | number | Date): string {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) {
    throw new RangeError(`Invalid consent time: ${String(value)}`);
  }
  return date.toISOString();
}

/** Record a grant for one protocol version. */
export function grantConsent(
  version: string,
  at: string | number | Date,
): ConsentRecord {
  if (version.trim().length === 0) {
    throw new Error("Consent version must not be empty");
  }
  return Object.freeze({
    version,
    granted: true,
    grantedAt: toIso(at),
    revokedAt: null,
  });
}

/** Revoke a grant without erasing when it was given. */
export function revokeConsent(
  record: ConsentRecord,
  at: string | number | Date,
): ConsentRecord {
  return Object.freeze({
    ...record,
    granted: false,
    revokedAt: toIso(at),
  });
}

/**
 * Consent is valid only for the version this build requires. A record from a
 * different protocol version is treated as absent.
 */
export function isConsented(
  record: ConsentRecord | null | undefined,
  requiredVersion: string = STUDY_CONSENT_VERSION,
): boolean {
  return (
    record !== null &&
    record !== undefined &&
    record.granted &&
    record.revokedAt === null &&
    record.version === requiredVersion
  );
}

export function assertConsented(
  record: ConsentRecord | null | undefined,
  requiredVersion: string = STUDY_CONSENT_VERSION,
): ConsentRecord {
  if (record === null || record === undefined || !isConsented(record, requiredVersion)) {
    throw new ConsentRequiredError();
  }
  return record;
}

export type ConsentedAssignmentInput = AssignmentInput & {
  readonly consent: ConsentRecord | null | undefined;
};

/** Gate: no assignment record is created without valid consent. */
export function createConsentedAssignment(
  input: ConsentedAssignmentInput,
): StudyAssignment {
  assertConsented(input.consent);
  return createAssignment(input);
}
