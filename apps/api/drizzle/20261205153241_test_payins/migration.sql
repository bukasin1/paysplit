CREATE TABLE "test_payins" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"userId" uuid NOT NULL,
	"adminId" uuid NOT NULL,
	"amount" bigint NOT NULL,
	"providerReference" text NOT NULL UNIQUE,
	"narration" text,
	"createdAt" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "test_payins_createdAt_index" ON "test_payins" ("createdAt");--> statement-breakpoint
ALTER TABLE "test_payins" ADD CONSTRAINT "test_payins_userId_users_id_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id");--> statement-breakpoint
ALTER TABLE "test_payins" ADD CONSTRAINT "test_payins_adminId_users_id_fkey" FOREIGN KEY ("adminId") REFERENCES "users"("id");