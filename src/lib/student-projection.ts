import type { Prisma } from "@prisma/client";

/**
 * STRICT client-safe student projection.
 * Encrypted PII (`phoneEncrypted`, `emailEncrypted`) and blind indexes
 * (`phoneHash`, `emailHash`) are explicitly excluded so raw or encrypted
 * contacts can NEVER leave the server.
 */
export const STUDENT_SAFE_SELECT = {
  id: true,
  studentCode: true,
  fullName: true,
  city: true,
  state: true,
  board: true,
  percentage: true,
  programInterest: true,
  campus: true,
  intakeYear: true,
  leadSource: true,
  utmCampaign: true,
  stage: true,
  priority: true,
  leadScore: true,
  slaDueAt: true,
  nextFollowUpAt: true,
  lastContactedAt: true,
  notes: true,
  phoneMasked: true,
  emailMasked: true,
  consentStatus: true,
  consentCapturedAt: true,
  consentChannel: true,
  consentPurpose: true,
  retentionExpiresAt: true,
  erasureRequestedAt: true,
  assignedToId: true,
  createdAt: true,
  updatedAt: true,
  assignedTo: {
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      teamName: true,
    },
  },
} satisfies Prisma.StudentSelect;

export type SafeStudent = Prisma.StudentGetPayload<{
  select: typeof STUDENT_SAFE_SELECT;
}>;
