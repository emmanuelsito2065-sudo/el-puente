-- Logotipos de la organización y de cada sucursal (aditivo).
ALTER TABLE "Organization" ADD COLUMN "logoKey" TEXT, ADD COLUMN "logoMime" TEXT, ADD COLUMN "logoUpdatedAt" TIMESTAMP(3);
ALTER TABLE "Branch" ADD COLUMN "logoKey" TEXT, ADD COLUMN "logoMime" TEXT, ADD COLUMN "logoUpdatedAt" TIMESTAMP(3);
