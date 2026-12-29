CREATE TABLE "CompanyEvidence" (
"id" UUID PRIMARY KEY,
"ownerId" UUID NOT NULL,
"companyId" UUID NOT NULL,
"name" TEXT NOT NULL,
"content" BYTEA NOT NULL,
"matchedPage" INTEGER,
UNIQUE ("ownerId","companyId","name"),
FOREIGN KEY ("ownerId","companyId") REFERENCES "Company"("ownerId","id") ON DELETE CASCADE ON UPDATE RESTRICT
);
