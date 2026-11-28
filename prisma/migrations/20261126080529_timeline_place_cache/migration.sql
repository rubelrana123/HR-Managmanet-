-- CreateTable
CREATE TABLE "place_cache" (
    "key" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "address" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "place_cache_pkey" PRIMARY KEY ("key")
);
