import {
  pgTable,
  text,
  integer,
  boolean,
  timestamp,
  uuid,
  jsonb,
  index,
} from 'drizzle-orm/pg-core';

export const candidateProfiles = pgTable('candidate_profiles', {
  userId: text('user_id').primaryKey(),
  fullName: text('full_name'),
  degree: text('degree'),
  stream: text('stream'),
  graduationYear: text('graduation_year'),
  hometown: text('hometown'),
  state: text('state'),
  targetExam: text('target_exam').default('IBPS PO'),
  preferredBank: text('preferred_bank'),
  careerStatus: text('career_status').default('fresher'),
  gapOrWorkDetails: text('gap_or_work_details'),
  hobbies: text('hobbies'),
  resumeHighlights: text('resume_highlights'),
  languagePref: text('language_pref').default('english'),
  sessionMode: text('session_mode').default('full'),
  boardTemperament: text('board_temperament').default('standard'),
  isPaid: boolean('is_paid').notNull().default(false),
  drillCredits: integer('drill_credits').notNull().default(1),
  fullMockCredits: integer('full_mock_credits').notNull().default(0),
  pendingEvaluations: integer('pending_evaluations').notNull().default(0),
  dossierCallsToday: integer('dossier_calls_today').notNull().default(0),
  dossierWindowDate: text('dossier_window_date'),
  creditsExpiresAt: timestamp('credits_expires_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
});

export const interviewAttempts = pgTable(
  'interview_attempts',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: text('user_id').notNull(),
    targetExam: text('target_exam').notNull(),
    sessionMode: text('session_mode').notNull(),
    drillSeat: integer('drill_seat'),
    overallScore: integer('overall_score').notNull(),
    verdict: text('verdict').notNull(),
    reportJson: jsonb('report_json'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('interview_attempts_user_created_idx').on(table.userId, table.createdAt),
  ]
);

export const paymentOrders = pgTable(
  'payment_orders',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    razorpayOrderId: text('razorpay_order_id').notNull().unique(),
    razorpayPaymentId: text('razorpay_payment_id').unique(),
    userId: text('user_id').notNull(),
    packId: text('pack_id').notNull(),
    amountPaise: integer('amount_paise').notNull(),
    currency: text('currency').notNull().default('INR'),
    status: text('status').notNull().default('created'),
    source: text('source'),
    creditedAt: timestamp('credited_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('payment_orders_user_created_idx').on(table.userId, table.createdAt),
  ]
);

export const interviewSessions = pgTable(
  'interview_sessions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: text('user_id').notNull(),
    sessionMode: text('session_mode').notNull(),
    drillSeat: integer('drill_seat'),
    model: text('model'),
    isByok: boolean('is_byok').notNull().default(false),
    status: text('status').notNull().default('started'),
    endReason: text('end_reason'),
    errorMessage: text('error_message'),
    durationSec: integer('duration_sec'),
    turnCount: integer('turn_count'),
    attemptId: uuid('attempt_id'),
    startedAt: timestamp('started_at', { withTimezone: true }).defaultNow().notNull(),
    endedAt: timestamp('ended_at', { withTimezone: true }),
  },
  (table) => [
    index('interview_sessions_user_started_idx').on(table.userId, table.startedAt),
    index('interview_sessions_status_started_idx').on(table.status, table.startedAt),
  ]
);

export const freeTrialClaims = pgTable(
  'free_trial_claims',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    anonId: text('anon_id').notNull().unique(),
    ipHash: text('ip_hash'),
    deviceHash: text('device_hash'),
    userId: text('user_id'),
    sessionId: uuid('session_id'),
    status: text('status').notNull().default('started'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('free_trial_claims_ip_hash_idx').on(table.ipHash),
    index('free_trial_claims_device_hash_idx').on(table.deviceHash),
    index('free_trial_claims_user_id_idx').on(table.userId),
  ]
);

export type CandidateProfileRow = typeof candidateProfiles.$inferSelect;
export type NewCandidateProfileRow = typeof candidateProfiles.$inferInsert;
export type InterviewAttemptRow = typeof interviewAttempts.$inferSelect;
export type InterviewSessionRow = typeof interviewSessions.$inferSelect;
export type NewInterviewSessionRow = typeof interviewSessions.$inferInsert;
export type PaymentOrderRow = typeof paymentOrders.$inferSelect;
export type NewPaymentOrderRow = typeof paymentOrders.$inferInsert;
export type FreeTrialClaimRow = typeof freeTrialClaims.$inferSelect;
export type NewFreeTrialClaimRow = typeof freeTrialClaims.$inferInsert;
