import { describe, expect, it } from "vitest";
import {
  ConsentRequiredError,
  STUDY_CONSENT_VERSION,
  assertConsented,
  createConsentedAssignment,
  grantConsent,
  isConsented,
  revokeConsent,
} from "./consent";

const AT = "2026-12-01T09:00:00.000Z";

describe("versioned consent", () => {
  it("is valid only for the required version", () => {
    const record = grantConsent(STUDY_CONSENT_VERSION, AT);
    expect(record.granted).toBe(true);
    expect(record.grantedAt).toBe(AT);
    expect(record.revokedAt).toBeNull();
    expect(isConsented(record)).toBe(true);
    expect(isConsented(record, "study-consent/v2")).toBe(false);
  });

  it("is immutable", () => {
    const record = grantConsent(STUDY_CONSENT_VERSION, AT);
    expect(Object.isFrozen(record)).toBe(true);
  });

  it("keeps the original grant time when revoked", () => {
    const record = grantConsent(STUDY_CONSENT_VERSION, AT);
    const revoked = revokeConsent(record, "2026-12-02T09:00:00.000Z");
    expect(revoked.granted).toBe(false);
    expect(revoked.grantedAt).toBe(AT);
    expect(revoked.revokedAt).toBe("2026-12-02T09:00:00.000Z");
    expect(isConsented(revoked)).toBe(false);
  });

  it("describes an absent record as not consented", () => {
    expect(isConsented(null)).toBe(false);
    expect(isConsented(undefined)).toBe(false);
    expect(() => assertConsented(null)).toThrow(ConsentRequiredError);
  });

  it("gates assignment on valid consent", () => {
    const input = {
      studyId: "study_abc",
      salt: "salt",
      slotIndex: 0,
      assignedAt: AT,
    };
    expect(() =>
      createConsentedAssignment({ ...input, consent: null }),
    ).toThrow(ConsentRequiredError);
    const assignment = createConsentedAssignment({
      ...input,
      consent: grantConsent(STUDY_CONSENT_VERSION, AT),
    });
    expect(assignment.studyId).toBe("study_abc");
  });
});
