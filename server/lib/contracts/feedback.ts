import { z } from 'zod'

// "Feedback on the app" from helpers (lib/app-feedback.ts).
export const FeedbackKindEnum = z.enum(['problem', 'idea', 'praise'])
export type FeedbackKind = z.infer<typeof FeedbackKindEnum>
export const DeviceClassEnum = z.enum(['phone', 'tablet', 'desktop'])
export type DeviceClass = z.infer<typeof DeviceClassEnum>

export const FEEDBACK_MAX_CHARS = 1000

// Staff: POST /api/feedback/app
export const CreateAppFeedbackSchema = z.object({
  kind: FeedbackKindEnum,
  message: z.string().trim().min(1).max(FEEDBACK_MAX_CHARS),
  // The page it was sent from, without query or hash.
  path: z.string().regex(/^\/[\w\-/[\]]*$/).max(200),
  appVersion: z.string().trim().min(1).max(40),
  deviceClass: DeviceClassEnum,
  // The error message it was sent from, if any.
  errorCode: z.string().regex(/^[A-Z0-9_]{1,60}$/).nullable().default(null),
})
export type CreateAppFeedback = z.infer<typeof CreateAppFeedbackSchema>

// Admin: GET /api/admin/feedback, newest first.
export const AppFeedbackSchema = z.object({
  id: z.string().uuid(),
  kind: FeedbackKindEnum,
  message: z.string(),
  path: z.string(),
  appVersion: z.string(),
  deviceClass: DeviceClassEnum,
  errorCode: z.string().nullable(),
  role: z.string(),
  // null once the helper's account was deleted.
  username: z.string().nullable(),
  eventName: z.string().nullable(),
  createdAt: z.string().datetime(),
  doneAt: z.string().datetime().nullable(),
})
export type AppFeedback = z.infer<typeof AppFeedbackSchema>
export const AppFeedbackListSchema = z.object({ items: z.array(AppFeedbackSchema) })
export type AppFeedbackList = z.infer<typeof AppFeedbackListSchema>

// Admin: POST /api/admin/feedback/:id/done — done, or open again.
export const SetFeedbackDoneSchema = z.object({ done: z.boolean() })
