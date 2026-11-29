-- CreateTable
CREATE TABLE "RelaxSession" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "contentEnc" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RelaxSession_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "RelaxSession_userId_createdAt_idx" ON "RelaxSession"("userId", "createdAt");

-- AddForeignKey
ALTER TABLE "RelaxSession" ADD CONSTRAINT "RelaxSession_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
