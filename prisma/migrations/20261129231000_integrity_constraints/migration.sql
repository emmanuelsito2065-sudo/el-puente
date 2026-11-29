-- Restricciones de integridad adicionales (no expresables en Prisma Schema)

-- Finanzas: los importes de cada transacción deben cuadrar
ALTER TABLE "FinancialTransaction"
  ADD CONSTRAINT "tx_total_matches" CHECK ("total" = "subtotal" + "taxAmount"),
  ADD CONSTRAINT "tx_negative_only_reversal" CHECK ("isReversal" OR ("total" >= 0 AND "subtotal" >= 0 AND "taxAmount" >= 0)),
  ADD CONSTRAINT "tx_cash_requires_account" CHECK (NOT "affectsCash" OR "accountId" IS NOT NULL),
  ADD CONSTRAINT "tx_transfer_accounts" CHECK ("kind" <> 'TRANSFER' OR ("counterAccountId" IS NOT NULL AND "counterAccountId" <> "accountId")),
  ADD CONSTRAINT "tx_self_approval" CHECK ("approvedById" IS NULL OR "approvedById" <> "createdById");

ALTER TABLE "FinancialTransactionLine"
  ADD CONSTRAINT "line_total_matches" CHECK ("total" = "base" + "taxAmount"),
  ADD CONSTRAINT "line_rate_range" CHECK ("taxRate" >= 0 AND "taxRate" < 1);

ALTER TABLE "TaxConfiguration"
  ADD CONSTRAINT "tax_rate_range" CHECK ("rate" >= 0 AND "rate" < 1),
  ADD CONSTRAINT "tax_rate_treatment" CHECK ("treatment" = 'TAXED' OR "rate" = 0);

ALTER TABLE "FinancialObligation"
  ADD CONSTRAINT "obl_amounts" CHECK ("totalAmount" > 0 AND "paidAmount" >= 0 AND "paidAmount" <= "totalAmount"),
  ADD CONSTRAINT "obl_dates" CHECK ("dueDate" >= "issueDate");

ALTER TABLE "ObligationPayment" ADD CONSTRAINT "oblpay_positive" CHECK ("amount" > 0);
ALTER TABLE "BudgetLine" ADD CONSTRAINT "budget_month" CHECK ("month" BETWEEN 1 AND 12), ADD CONSTRAINT "budget_amount" CHECK ("amount" >= 0);
ALTER TABLE "MonthlyClosing" ADD CONSTRAINT "closing_month" CHECK ("month" BETWEEN 1 AND 12);
ALTER TABLE "BonusAward" ADD CONSTRAINT "bonus_self_approval" CHECK ("approvedById" IS NULL OR "approvedById" <> "createdById"),
  ADD CONSTRAINT "bonus_amount" CHECK ("finalAmount" >= 0 AND "calculatedAmount" >= 0);
ALTER TABLE "BonusPlan" ADD CONSTRAINT "bonus_plan_period" CHECK ("periodEnd" >= "periodStart");

-- Recursos humanos / horarios
ALTER TABLE "Employee" ADD CONSTRAINT "emp_salary" CHECK ("salary" IS NULL OR "salary" >= 0);
ALTER TABLE "ShiftAssignment" ADD CONSTRAINT "shift_range" CHECK ("endAt" > "startAt");
ALTER TABLE "DayOff" ADD CONSTRAINT "dayoff_range" CHECK ("endDate" >= "startDate");
ALTER TABLE "Evaluation" ADD CONSTRAINT "eval_period" CHECK ("periodEnd" >= "periodStart");
ALTER TABLE "EvaluationResult" ADD CONSTRAINT "eval_score" CHECK ("score" >= 1 AND "score" <= 5);
ALTER TABLE "InterviewScore" ADD CONSTRAINT "interview_score" CHECK ("score" BETWEEN 1 AND 5);
ALTER TABLE "JobVacancy" ADD CONSTRAINT "vac_salary" CHECK ("salaryMin" IS NULL OR "salaryMax" IS NULL OR "salaryMax" >= "salaryMin");

-- Estrategia / riesgos (escalas 1-5)
ALTER TABLE "SwotItem" ADD CONSTRAINT "swot_impact" CHECK ("impact" BETWEEN 1 AND 5);
ALTER TABLE "PestelFactor" ADD CONSTRAINT "pestel_scales" CHECK ("impact" BETWEEN 1 AND 5 AND "probability" BETWEEN 1 AND 5);
ALTER TABLE "Risk" ADD CONSTRAINT "risk_scales" CHECK ("impact" BETWEEN 1 AND 5 AND "probability" BETWEEN 1 AND 5);
ALTER TABLE "SupplierEvaluation" ADD CONSTRAINT "supplier_eval_scales" CHECK ("quality" BETWEEN 1 AND 5 AND "punctuality" BETWEEN 1 AND 5 AND "price" BETWEEN 1 AND 5 AND "service" BETWEEN 1 AND 5);
ALTER TABLE "Task" ADD CONSTRAINT "task_progress" CHECK ("progress" BETWEEN 0 AND 100);
ALTER TABLE "Meeting" ADD CONSTRAINT "meeting_range" CHECK ("endsAt" > "startsAt");
ALTER TABLE "CalendarEvent" ADD CONSTRAINT "event_range" CHECK ("endsAt" >= "startsAt");
ALTER TABLE "MaintenancePlan" ADD CONSTRAINT "plan_freq" CHECK ("frequencyDays" > 0);

-- Unicidad de códigos corporativos (branchId NULL no participa del UNIQUE compuesto)
CREATE UNIQUE INDEX "procedure_corporate_code" ON "Procedure" ("organizationId", "code") WHERE "branchId" IS NULL;
-- Una sola excepción por sucursal para cada procedimiento corporativo
CREATE UNIQUE INDEX "procedure_override_once" ON "Procedure" ("baseProcedureId", "branchId") WHERE "baseProcedureId" IS NOT NULL;

-- Historial laboral y auditoría: solo inserción (protección contra borrado/edición silenciosa)
CREATE OR REPLACE FUNCTION forbid_mutation() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'La tabla % es de solo inserción (historial protegido)', TG_TABLE_NAME;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER audit_log_immutable BEFORE UPDATE OR DELETE ON "AuditLog" FOR EACH ROW EXECUTE FUNCTION forbid_mutation();
CREATE TRIGGER employee_history_immutable BEFORE UPDATE OR DELETE ON "EmployeeHistory" FOR EACH ROW EXECUTE FUNCTION forbid_mutation();
CREATE TRIGGER setting_history_immutable BEFORE UPDATE OR DELETE ON "SettingHistory" FOR EACH ROW EXECUTE FUNCTION forbid_mutation();
CREATE TRIGGER recruitment_event_immutable BEFORE UPDATE OR DELETE ON "RecruitmentEvent" FOR EACH ROW EXECUTE FUNCTION forbid_mutation();

-- Transacciones aprobadas: inmutables en sus campos económicos (las correcciones son reversos)
CREATE OR REPLACE FUNCTION protect_approved_tx() RETURNS trigger AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    IF OLD."status" = 'APPROVED' THEN
      RAISE EXCEPTION 'No se puede eliminar una transacción aprobada (use un reverso)';
    END IF;
    RETURN OLD;
  END IF;
  IF OLD."status" = 'APPROVED' AND (
      NEW."total" IS DISTINCT FROM OLD."total" OR NEW."subtotal" IS DISTINCT FROM OLD."subtotal" OR
      NEW."taxAmount" IS DISTINCT FROM OLD."taxAmount" OR NEW."date" IS DISTINCT FROM OLD."date" OR
      NEW."kind" IS DISTINCT FROM OLD."kind" OR NEW."branchId" IS DISTINCT FROM OLD."branchId" OR
      NEW."accountId" IS DISTINCT FROM OLD."accountId" OR NEW."status" IS DISTINCT FROM OLD."status" OR
      NEW."affectsCash" IS DISTINCT FROM OLD."affectsCash") THEN
    RAISE EXCEPTION 'Transacción aprobada: los datos económicos no se pueden modificar (use un reverso o ajuste)';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER financial_tx_protect BEFORE UPDATE OR DELETE ON "FinancialTransaction" FOR EACH ROW EXECUTE FUNCTION protect_approved_tx();

CREATE OR REPLACE FUNCTION protect_approved_tx_lines() RETURNS trigger AS $$
DECLARE st TEXT;
BEGIN
  SELECT "status" INTO st FROM "FinancialTransaction" WHERE "id" = COALESCE(OLD."transactionId", NEW."transactionId");
  IF st = 'APPROVED' THEN
    RAISE EXCEPTION 'Las partidas de una transacción aprobada no se pueden modificar';
  END IF;
  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER financial_tx_lines_protect BEFORE UPDATE OR DELETE ON "FinancialTransactionLine" FOR EACH ROW EXECUTE FUNCTION protect_approved_tx_lines();
