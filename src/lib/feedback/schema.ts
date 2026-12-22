import { z } from "zod";
import {
  DESCRIPTION_MAX,
  FEEDBACK_STATUSES,
  TITLE_MAX,
  USER_STORY_MAX,
  isFeedbackCategorySlug,
  isFeedbackPageSlug,
} from "./constants";

/** What `POST /api/feedback` accepts. */
export const feedbackCreateSchema = z.object({
  page: z.string().refine(isFeedbackPageSlug, "Page inconnue."),
  category: z.string().refine(isFeedbackCategorySlug, "Catégorie inconnue."),
  title: z.string().trim().min(1, "Le titre est requis.").max(TITLE_MAX),
  description: z.string().trim().min(1, "La description est requise.").max(DESCRIPTION_MAX),
});

/** What the admin sends when accepting (or retrying): the reworded ticket. */
export const feedbackAcceptSchema = z.object({
  title: z.string().trim().min(1, "Le titre est requis.").max(TITLE_MAX),
  userStory: z.string().trim().min(1, "La user story est requise.").max(USER_STORY_MAX),
});

/** The admin list's filters, from the query string; anything unknown is dropped. */
export const feedbackFiltersSchema = z.object({
  status: z.enum(FEEDBACK_STATUSES).catch("pending"),
  page: z.string().refine(isFeedbackPageSlug).optional().catch(undefined),
  category: z.string().refine(isFeedbackCategorySlug).optional().catch(undefined),
});

export type FeedbackFilters = z.infer<typeof feedbackFiltersSchema>;
