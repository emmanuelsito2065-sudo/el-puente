"use server";
import { action } from "@/server/action";
import { getSetting } from "@/server/services/settings";
import {
  vacancySchema, vacancyStatusSchema, applicationStatusSchema, screeningSchema, interviewSchema, interviewResultSchema, referenceSchema, hireSchema,
  questionnaireSchema, questionSchema, sendQuestionnaireSchema,
  privacyNoticeSchema, step1Schema, step2Schema, step3Schema, step10Schema, screeningDecisionSchema, formResultSchema, thankSchema, trialSchema, manualApplicationSchema,
} from "@/modules/recruitment/schemas";
import { saveRecruitmentStep, screeningDecision, recordFormResult, thankCandidate, saveTrial, addManualApplication, selectCandidate, savePrivacyNotice } from "@/modules/recruitment/steps";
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

// Reclutamiento 10 pasos
export const saveStep1Action = action(step1Schema, async (i, ctx) => saveRecruitmentStep(ctx, { ...i, step: 1 }));
export const saveStep2Action = action(step2Schema, async (i, ctx) => saveRecruitmentStep(ctx, { ...i, step: 2 }));
export const saveStep3Action = action(step3Schema, async (i, ctx) => saveRecruitmentStep(ctx, { ...i, step: 3 }));
export const saveStep10Action = action(step10Schema, async (i, ctx) => saveRecruitmentStep(ctx, { ...i, step: 10 }));
export const screeningDecisionAction = action(screeningDecisionSchema, async (i, ctx) => screeningDecision(ctx, i));
export const formResultAction = action(formResultSchema, async (i, ctx) => recordFormResult(ctx, i));
export const thankCandidateAction = action(thankSchema, async (i, ctx) => thankCandidate(ctx, i));
export const saveTrialAction = action(trialSchema, async (i, ctx) => saveTrial(ctx, i));
export const addManualApplicationAction = action(manualApplicationSchema, async (i, ctx) => addManualApplication(ctx, i));
export const selectCandidateAction = action(sendQuestionnaireSchema, async (i, ctx) => selectCandidate(ctx, i.id));
export const savePrivacyNoticeAction = action(privacyNoticeSchema, async (i, ctx) => savePrivacyNotice(ctx, i.value, i.reason));
