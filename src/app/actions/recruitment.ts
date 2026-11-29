"use server";
import { action } from "@/server/action";
import { getSetting } from "@/server/services/settings";
import {
  vacancySchema, vacancyStatusSchema, applicationStatusSchema, screeningSchema, interviewSchema, interviewResultSchema, referenceSchema, hireSchema,
  questionnaireSchema, questionSchema, sendQuestionnaireSchema,
} from "@/modules/recruitment/schemas";
import {
  saveVacancy, setVacancyStatus, changeApplicationStatus, saveScreening, saveInterview, recordInterviewResult, saveReference, hireApplicant,
  saveQuestionnaire, saveQuestion, sendQuestionnaire,
} from "@/modules/recruitment/service";

export const saveVacancyAction = action(vacancySchema, async (i, ctx) => saveVacancy(ctx, i));
export const setVacancyStatusAction = action(vacancyStatusSchema, async (i, ctx) => setVacancyStatus(ctx, i));
export const changeApplicationStatusAction = action(applicationStatusSchema, async (i, ctx) => changeApplicationStatus(ctx, i));
export const saveScreeningAction = action(screeningSchema, async (i, ctx) => saveScreening(ctx, i.id, i.screeningNotes));
export const sendQuestionnaireAction = action(sendQuestionnaireSchema, async (i, ctx) => sendQuestionnaire(ctx, i.id));
export const saveInterviewAction = action(interviewSchema, async (i, ctx) => saveInterview(ctx, i, await getSetting(ctx.orgId, "general.timezone", ctx.activeBranchId)));
export const recordInterviewResultAction = action(interviewResultSchema, async (i, ctx) => recordInterviewResult(ctx, i));
export const saveReferenceAction = action(referenceSchema, async (i, ctx) => saveReference(ctx, i));
export const hireApplicantAction = action(hireSchema, async (i, ctx) => hireApplicant(ctx, i));
export const saveQuestionnaireAction = action(questionnaireSchema, async (i, ctx) => saveQuestionnaire(ctx, i));
export const saveQuestionAction = action(questionSchema, async (i, ctx) => saveQuestion(ctx, i));
