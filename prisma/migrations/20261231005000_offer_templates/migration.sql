CREATE TABLE "offer_templates" (
    "couponId" TEXT NOT NULL,
    "revision" INTEGER NOT NULL DEFAULT 1,
    "locale" TEXT NOT NULL,
    "subject" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    CONSTRAINT "offer_templates_pkey" PRIMARY KEY ("couponId")
);
