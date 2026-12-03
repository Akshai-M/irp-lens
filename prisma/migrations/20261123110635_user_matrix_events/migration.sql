-- CreateEnum
CREATE TYPE "LoginOutcome" AS ENUM ('SUCCESS', 'NOT_FOUND', 'UNAVAILABLE', 'NOT_CONFIGURED', 'INVALID_EMAIL');

-- CreateEnum
CREATE TYPE "ReportEventKind" AS ENUM ('ATTEMPT_OPEN', 'DOWNLOAD', 'REFETCH', 'MENTOR_CLICK');

-- AlterTable
ALTER TABLE "ReportView" ADD COLUMN     "activeSeconds" INTEGER NOT NULL DEFAULT 0;

-- CreateTable
CREATE TABLE "Enrolment" (
    "uid" TEXT NOT NULL,
    "yog" INTEGER NOT NULL,
    "irpUser" BOOLEAN NOT NULL,
    "enrollmentPlan" TEXT,
    "studentId" TEXT,
    "importedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Enrolment_pkey" PRIMARY KEY ("uid")
);

-- CreateTable
CREATE TABLE "LoginEvent" (
    "id" TEXT NOT NULL,
    "email" TEXT,
    "outcome" "LoginOutcome" NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "LoginEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ReportEvent" (
    "id" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "kind" "ReportEventKind" NOT NULL,
    "trackId" TEXT,
    "attemptId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ReportEvent_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Enrolment_studentId_idx" ON "Enrolment"("studentId");

-- CreateIndex
CREATE INDEX "Enrolment_enrollmentPlan_idx" ON "Enrolment"("enrollmentPlan");

-- CreateIndex
CREATE INDEX "LoginEvent_createdAt_idx" ON "LoginEvent"("createdAt");

-- CreateIndex
CREATE INDEX "LoginEvent_outcome_idx" ON "LoginEvent"("outcome");

-- CreateIndex
CREATE INDEX "ReportEvent_kind_idx" ON "ReportEvent"("kind");

-- CreateIndex
CREATE INDEX "ReportEvent_createdAt_idx" ON "ReportEvent"("createdAt");

-- CreateIndex
CREATE INDEX "ReportEvent_studentId_idx" ON "ReportEvent"("studentId");

-- AddForeignKey
ALTER TABLE "Enrolment" ADD CONSTRAINT "Enrolment_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "Student"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ReportEvent" ADD CONSTRAINT "ReportEvent_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "Student"("id") ON DELETE CASCADE ON UPDATE CASCADE;
