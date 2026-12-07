ALTER TABLE "Collection"
ADD COLUMN "nameEn" TEXT,
ADD COLUMN "introEn" TEXT,
ADD COLUMN "isPublished" BOOLEAN NOT NULL DEFAULT false;

CREATE INDEX "Collection_isPublished_sort_idx" ON "Collection"("isPublished", "sort");
