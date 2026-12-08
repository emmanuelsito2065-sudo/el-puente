-- Sección 2 Personas: organigrama, reclutamiento en 10 pasos, capacitación, horarios partidos y cobertura, autoevaluación (solo aditivo).
-- CreateEnum
CREATE TYPE "TrainingPlanStatus" AS ENUM ('IN_PROGRESS', 'COMPLETED', 'CANCELLED');

-- AlterTable
ALTER TABLE "Application" ADD COLUMN     "formNotes" TEXT,
ADD COLUMN     "formQuestionnaireId" TEXT,
ADD COLUMN     "formResult" TEXT,
ADD COLUMN     "formReviewedAt" TIMESTAMP(3),
ADD COLUMN     "screeningPassed" BOOLEAN,
ADD COLUMN     "source" TEXT NOT NULL DEFAULT 'PUBLIC',
ADD COLUMN     "thankedAt" TIMESTAMP(3),
ADD COLUMN     "trialContract" BOOLEAN,
ADD COLUMN     "trialDuration" TEXT,
ADD COLUMN     "trialMode" TEXT,
ADD COLUMN     "trialNotes" TEXT;

-- AlterTable
ALTER TABLE "Branch" ADD COLUMN     "closeTime" TEXT,
ADD COLUMN     "middayTime" TEXT,
ADD COLUMN     "minStaff" INTEGER NOT NULL DEFAULT 1,
ADD COLUMN     "openTime" TEXT;

-- AlterTable
ALTER TABLE "Evaluation" ADD COLUMN     "kind" TEXT NOT NULL DEFAULT 'MANAGER';

-- AlterTable
ALTER TABLE "EvaluationCriterion" ADD COLUMN     "isGeneral" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "scaleGuide" JSONB;

-- AlterTable
ALTER TABLE "Procedure" ADD COLUMN     "commonMistakes" TEXT,
ADD COLUMN     "expectedResult" TEXT;

-- AlterTable
ALTER TABLE "Questionnaire" ADD COLUMN     "formUrl" TEXT,
ADD COLUMN     "positionId" TEXT;

-- AlterTable
ALTER TABLE "Shift" ADD COLUMN     "kind" TEXT NOT NULL DEFAULT 'NORMAL',
ADD COLUMN     "secondEndTime" TEXT,
ADD COLUMN     "secondStartTime" TEXT;

-- AlterTable
ALTER TABLE "ShiftAssignment" ADD COLUMN     "coversEmployeeId" TEXT,
ADD COLUMN     "groupId" TEXT;

-- CreateTable
CREATE TABLE "TrainingMaterial" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "branchId" TEXT,
    "positionId" TEXT NOT NULL,
    "responsibilityId" TEXT,
    "procedureId" TEXT,
    "documentId" TEXT,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "kind" TEXT NOT NULL DEFAULT 'DOCUMENT',
    "audience" TEXT NOT NULL DEFAULT 'EMPLOYEE',
    "url" TEXT,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "archivedAt" TIMESTAMP(3),

    CONSTRAINT "TrainingMaterial_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TrainingPlan" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "branchId" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "positionId" TEXT,
    "applicationId" TEXT,
    "trainerEmployeeId" TEXT,
    "startDate" DATE NOT NULL,
    "endDate" DATE NOT NULL,
    "goal" TEXT,
    "status" "TrainingPlanStatus" NOT NULL DEFAULT 'IN_PROGRESS',
    "finalResult" TEXT,
    "finalNotes" TEXT,
    "evaluatedAt" TIMESTAMP(3),
    "evaluatedById" TEXT,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TrainingPlan_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TrainingPlanItem" (
    "id" TEXT NOT NULL,
    "planId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "responsibilityId" TEXT,
    "week" INTEGER NOT NULL DEFAULT 1,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "doneAt" TIMESTAMP(3),
    "doneById" TEXT,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TrainingPlanItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RecruitmentStep" (
    "id" TEXT NOT NULL,
    "vacancyId" TEXT NOT NULL,
    "step" INTEGER NOT NULL,
    "data" JSONB NOT NULL,
    "completedAt" TIMESTAMP(3),
    "completedById" TEXT,
    "updatedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "RecruitmentStep_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CoverageRule" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "branchId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "positionIds" TEXT[],
    "minMorning" INTEGER NOT NULL DEFAULT 1,
    "minAfternoon" INTEGER NOT NULL DEFAULT 1,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CoverageRule_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "TrainingMaterial_organizationId_positionId_idx" ON "TrainingMaterial"("organizationId", "positionId");

-- CreateIndex
CREATE INDEX "TrainingPlan_organizationId_branchId_employeeId_idx" ON "TrainingPlan"("organizationId", "branchId", "employeeId");

-- CreateIndex
CREATE UNIQUE INDEX "RecruitmentStep_vacancyId_step_key" ON "RecruitmentStep"("vacancyId", "step");

-- CreateIndex
CREATE INDEX "CoverageRule_organizationId_branchId_idx" ON "CoverageRule"("organizationId", "branchId");

-- AddForeignKey
ALTER TABLE "TrainingPlanItem" ADD CONSTRAINT "TrainingPlanItem_planId_fkey" FOREIGN KEY ("planId") REFERENCES "TrainingPlan"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RecruitmentStep" ADD CONSTRAINT "RecruitmentStep_vacancyId_fkey" FOREIGN KEY ("vacancyId") REFERENCES "JobVacancy"("id") ON DELETE CASCADE ON UPDATE CASCADE;

