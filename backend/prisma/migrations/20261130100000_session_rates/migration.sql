-- Layanan & Tarif (independent psychologists): per-service × mode × duration rates set by the psychologist,
-- a platform fee set by the admin and added to the client's bill, and price snapshots on every booking.

-- CreateTable
CREATE TABLE "SessionRate" (
    "id" UUID NOT NULL,
    "psychologistId" UUID NOT NULL,
    "service" "ServiceType" NOT NULL,
    "mode" "SessionMode" NOT NULL,
    "durationMinutes" INTEGER NOT NULL,
    "price" INTEGER NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SessionRate_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PlatformSettings" (
    "id" INTEGER NOT NULL DEFAULT 1,
    "feePercentBps" INTEGER NOT NULL DEFAULT 0,
    "feeFlat" INTEGER NOT NULL DEFAULT 0,
    "updatedById" UUID,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PlatformSettings_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "SessionRate_psychologistId_service_mode_durationMinutes_key" ON "SessionRate"("psychologistId", "service", "mode", "durationMinutes");

-- AddForeignKey
ALTER TABLE "SessionRate" ADD CONSTRAINT "SessionRate_psychologistId_service_fkey" FOREIGN KEY ("psychologistId", "service") REFERENCES "PsychologistService"("psychologistId", "type") ON DELETE CASCADE ON UPDATE CASCADE;

-- AlterTable
ALTER TABLE "Booking" ADD COLUMN     "platformFee" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "rateId" UUID,
ADD COLUMN     "service" "ServiceType",
ADD COLUMN     "sessionFee" INTEGER NOT NULL DEFAULT 0;

-- AddForeignKey
ALTER TABLE "Booking" ADD CONSTRAINT "Booking_rateId_fkey" FOREIGN KEY ("rateId") REFERENCES "SessionRate"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Data: no platform fee until the admin sets one.
INSERT INTO "PlatformSettings" ("id", "feePercentBps", "feeFlat", "updatedAt") VALUES (1, 0, 0, CURRENT_TIMESTAMP);

-- Data: the old single price per session becomes a 60-minute video and chat rate for every service already requested.
INSERT INTO "SessionRate" ("id", "psychologistId", "service", "mode", "durationMinutes", "price", "updatedAt")
SELECT gen_random_uuid(), s."psychologistId", s."type", m.mode::"SessionMode", 60, p."pricePerSession", CURRENT_TIMESTAMP
FROM "PsychologistService" s
JOIN "PsychologistProfile" p ON p."id" = s."psychologistId"
CROSS JOIN (VALUES ('VIDEO'), ('CHAT')) AS m(mode);

-- Data: existing bookings had no platform fee, so the whole price was the session fee.
UPDATE "Booking" SET "sessionFee" = "price", "platformFee" = 0;

-- AlterTable
ALTER TABLE "PsychologistProfile" DROP COLUMN "pricePerSession";
