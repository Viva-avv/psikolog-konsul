-- Psychologist portal: two-step verification, email verification, password reset, licence verification per
-- service, practice hours & time off, booking acceptance/reschedule/reminders, structured session notes.

-- CreateEnum
CREATE TYPE "DocumentCheckMethod" AS ENUM ('REGISTRY_LOOKUP', 'ISSUER_CONFIRMATION');

-- CreateEnum
CREATE TYPE "IdentityCheckMethod" AS ENUM ('VIDEO_CALL', 'REGISTERED_CONTACT', 'EKYC_PROVIDER');

-- CreateEnum
CREATE TYPE "ServiceType" AS ENUM ('NON_CLINICAL', 'CLINICAL');

-- CreateEnum
CREATE TYPE "ReviewStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED');

-- CreateEnum
CREATE TYPE "AuthTokenType" AS ENUM ('EMAIL_VERIFY', 'PASSWORD_RESET');

-- CreateEnum
CREATE TYPE "NoteStatus" AS ENUM ('DRAFT', 'FINAL');

-- AlterEnum: the old generic "STR" was the HIMPSI registration; "SIPP" stays as the legacy licence.
ALTER TYPE "DocumentType" RENAME VALUE 'STR' TO 'STR_HIMPSI';
ALTER TYPE "DocumentType" ADD VALUE 'SILP';
ALTER TYPE "DocumentType" ADD VALUE 'STR_KKI';
ALTER TYPE "DocumentType" ADD VALUE 'SIP';

-- AlterEnum
ALTER TYPE "ConsentType" ADD VALUE 'COUNSELING_SERVICE';

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "emailVerifiedAt" TIMESTAMP(3),
ADD COLUMN     "recoveryCodeHashes" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN     "totpEnabledAt" TIMESTAMP(3),
ADD COLUMN     "totpLastStep" INTEGER,
ADD COLUMN     "totpSecretEnc" TEXT;

-- AlterTable
ALTER TABLE "PsychologistProfile" ADD COLUMN     "identityCheckMethod" "IdentityCheckMethod",
ADD COLUMN     "identityCheckNote" TEXT,
ADD COLUMN     "identityCheckedAt" TIMESTAMP(3),
ADD COLUMN     "identityCheckedById" UUID,
ADD COLUMN     "practiceHours" JSONB;

-- AlterTable
ALTER TABLE "VerificationDocument" ADD COLUMN     "checkMethod" "DocumentCheckMethod",
ADD COLUMN     "checkedAt" TIMESTAMP(3),
ADD COLUMN     "checkedById" UUID,
ADD COLUMN     "holderName" TEXT,
ADD COLUMN     "issuer" TEXT,
ADD COLUMN     "practicePlace" TEXT;

-- AlterTable
ALTER TABLE "Booking" ADD COLUMN     "acceptedAt" TIMESTAMP(3),
ADD COLUMN     "reminderStage" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "rescheduledAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "SessionNote" ADD COLUMN     "clientSummaryEnc" TEXT,
ADD COLUMN     "finalizedAt" TIMESTAMP(3),
ADD COLUMN     "planEnc" TEXT,
ADD COLUMN     "sharedAt" TIMESTAMP(3),
ADD COLUMN     "status" "NoteStatus" NOT NULL DEFAULT 'DRAFT';

-- CreateTable
CREATE TABLE "AuthToken" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "type" "AuthTokenType" NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "usedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AuthToken_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PsychologistService" (
    "psychologistId" UUID NOT NULL,
    "type" "ServiceType" NOT NULL,
    "status" "ReviewStatus" NOT NULL DEFAULT 'PENDING',
    "reviewNote" TEXT,
    "reviewedById" UUID,
    "reviewedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PsychologistService_pkey" PRIMARY KEY ("psychologistId","type")
);

-- CreateTable
CREATE TABLE "TimeOff" (
    "id" UUID NOT NULL,
    "psychologistId" UUID NOT NULL,
    "startAt" TIMESTAMP(3) NOT NULL,
    "endAt" TIMESTAMP(3) NOT NULL,
    "label" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TimeOff_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ClientRecord" (
    "psychologistId" UUID NOT NULL,
    "clientId" UUID NOT NULL,
    "goalsEnc" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ClientRecord_pkey" PRIMARY KEY ("psychologistId","clientId")
);

-- CreateIndex
CREATE UNIQUE INDEX "AuthToken_tokenHash_key" ON "AuthToken"("tokenHash");

-- CreateIndex
CREATE INDEX "AuthToken_userId_type_idx" ON "AuthToken"("userId", "type");

-- CreateIndex
CREATE INDEX "TimeOff_psychologistId_startAt_idx" ON "TimeOff"("psychologistId", "startAt");

-- AddForeignKey
ALTER TABLE "AuthToken" ADD CONSTRAINT "AuthToken_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PsychologistService" ADD CONSTRAINT "PsychologistService_psychologistId_fkey" FOREIGN KEY ("psychologistId") REFERENCES "PsychologistProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TimeOff" ADD CONSTRAINT "TimeOff_psychologistId_fkey" FOREIGN KEY ("psychologistId") REFERENCES "PsychologistProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ClientRecord" ADD CONSTRAINT "ClientRecord_psychologistId_fkey" FOREIGN KEY ("psychologistId") REFERENCES "PsychologistProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ClientRecord" ADD CONSTRAINT "ClientRecord_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Data: earlier approvals did not check identity, the issuer's registry, or the requested service. Every existing
-- psychologist applies for non-clinical services and is reviewed again under the new rules; documents go back to
-- the review queue. Slots and bookings are kept, but client data stays locked until the new approval.
INSERT INTO "PsychologistService" ("psychologistId", "type") SELECT "id", 'NON_CLINICAL' FROM "PsychologistProfile";
UPDATE "VerificationDocument" SET "status" = 'PENDING' WHERE "status" = 'APPROVED';
UPDATE "PsychologistProfile" SET "verificationStatus" = 'PENDING', "verifiedAt" = NULL WHERE "verificationStatus" = 'VERIFIED';
