-- DropIndex
DROP INDEX "Enrolment_enrollmentPlan_idx";

-- AlterTable
ALTER TABLE "Enrolment" DROP COLUMN "enrollmentPlan",
DROP COLUMN "irpUser";
