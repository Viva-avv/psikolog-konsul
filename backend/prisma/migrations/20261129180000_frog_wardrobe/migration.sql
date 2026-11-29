-- CreateTable
CREATE TABLE "FrogWardrobe" (
    "userId" UUID NOT NULL,
    "seeds" INTEGER NOT NULL DEFAULT 0,
    "items" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "outfit" JSONB NOT NULL,
    "giftOn" DATE,
    "checkInRewardOn" DATE,
    "journalRewardOn" DATE,
    "relaxRewardOn" DATE,
    "relaxRewards" INTEGER NOT NULL DEFAULT 0,
    "lastVisitOn" DATE,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "FrogWardrobe_pkey" PRIMARY KEY ("userId")
);

-- AddForeignKey
ALTER TABLE "FrogWardrobe" ADD CONSTRAINT "FrogWardrobe_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
