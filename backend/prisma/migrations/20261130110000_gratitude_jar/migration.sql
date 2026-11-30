-- CreateTable
CREATE TABLE "GratitudeNote" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "contentEnc" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "GratitudeNote_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "GratitudeNote_userId_createdAt_idx" ON "GratitudeNote"("userId", "createdAt");

-- AddForeignKey
ALTER TABLE "GratitudeNote" ADD CONSTRAINT "GratitudeNote_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

