CREATE TABLE "app_settings" (
	"key" text PRIMARY KEY,
	"value" jsonb NOT NULL,
	"updatedBy" uuid,
	"updatedAt" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "audit_logs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"actorId" uuid,
	"actorRole" text NOT NULL,
	"action" text NOT NULL,
	"targetType" text,
	"targetId" text,
	"metadata" jsonb,
	"ip" text,
	"createdAt" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "beneficiaries" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"userId" uuid NOT NULL,
	"accountName" text NOT NULL,
	"accountNumber" text NOT NULL,
	"bankCode" text NOT NULL,
	"bankName" text NOT NULL,
	"nickname" text,
	"category" text NOT NULL,
	"narration" text,
	"archivedAt" timestamp with time zone,
	"createdAt" timestamp with time zone DEFAULT now() NOT NULL,
	"updatedAt" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "kyc_verifications" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"userId" uuid NOT NULL,
	"idType" text NOT NULL,
	"idNumberMasked" text NOT NULL,
	"provider" text NOT NULL,
	"providerReference" text,
	"status" text NOT NULL,
	"step" text NOT NULL,
	"matchedName" text,
	"failureReason" text,
	"createdAt" timestamp with time zone DEFAULT now() NOT NULL,
	"updatedAt" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "ledger_accounts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"userId" uuid,
	"walletId" uuid,
	"type" text NOT NULL,
	"currency" text DEFAULT 'NGN' NOT NULL,
	"createdAt" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "ledger_entries" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"transactionId" uuid NOT NULL,
	"accountId" uuid NOT NULL,
	"amount" bigint NOT NULL,
	"currency" text DEFAULT 'NGN' NOT NULL,
	"createdAt" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "ledger_transactions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"userId" uuid,
	"type" text NOT NULL,
	"reference" text NOT NULL UNIQUE,
	"description" text NOT NULL,
	"payinId" uuid,
	"splitItemId" uuid,
	"transferId" uuid,
	"createdAt" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "notifications" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"userId" uuid NOT NULL,
	"type" text NOT NULL,
	"title" text NOT NULL,
	"body" text NOT NULL,
	"link" text,
	"readAt" timestamp with time zone,
	"createdAt" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "payins" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"userId" uuid NOT NULL,
	"salaryAccountId" uuid NOT NULL,
	"provider" text NOT NULL,
	"providerReference" text NOT NULL,
	"amount" bigint NOT NULL,
	"currency" text DEFAULT 'NGN' NOT NULL,
	"senderName" text,
	"narration" text,
	"paidAt" timestamp with time zone NOT NULL,
	"createdAt" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "salary_accounts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"userId" uuid NOT NULL UNIQUE,
	"provider" text NOT NULL,
	"providerReference" text NOT NULL UNIQUE,
	"accountNumber" text NOT NULL,
	"accountName" text NOT NULL,
	"bankName" text NOT NULL,
	"bankCode" text,
	"currency" text DEFAULT 'NGN' NOT NULL,
	"status" text NOT NULL,
	"createdAt" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "split_items" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"runId" uuid NOT NULL,
	"ruleId" uuid NOT NULL,
	"walletId" uuid,
	"beneficiaryId" uuid,
	"rule" jsonb NOT NULL,
	"requestedAmount" bigint NOT NULL,
	"amount" bigint NOT NULL,
	"status" text NOT NULL,
	"reason" text,
	"createdAt" timestamp with time zone DEFAULT now() NOT NULL,
	"updatedAt" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "split_rules" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"userId" uuid NOT NULL,
	"walletId" uuid,
	"beneficiaryId" uuid,
	"method" text NOT NULL,
	"value" bigint NOT NULL,
	"priority" integer NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"deletedAt" timestamp with time zone,
	"createdAt" timestamp with time zone DEFAULT now() NOT NULL,
	"updatedAt" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "split_rules_one_destination" CHECK (num_nonnulls("walletId", "beneficiaryId") = 1),
	CONSTRAINT "split_rules_priority" CHECK ("priority" between 1 and 10),
	CONSTRAINT "split_rules_value" CHECK ("value" > 0)
);
--> statement-breakpoint
CREATE TABLE "split_runs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"userId" uuid NOT NULL,
	"payinId" uuid,
	"trigger" text NOT NULL,
	"idempotencyKey" text NOT NULL UNIQUE,
	"status" text NOT NULL,
	"baseAmount" bigint NOT NULL,
	"availableAmount" bigint NOT NULL,
	"allocatedAmount" bigint NOT NULL,
	"remainderAmount" bigint NOT NULL,
	"createdAt" timestamp with time zone DEFAULT now() NOT NULL,
	"completedAt" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "transfers" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"userId" uuid NOT NULL,
	"beneficiaryId" uuid NOT NULL,
	"splitItemId" uuid,
	"reference" text NOT NULL UNIQUE,
	"provider" text NOT NULL,
	"providerReference" text,
	"amount" bigint NOT NULL,
	"currency" text DEFAULT 'NGN' NOT NULL,
	"narration" text,
	"status" text NOT NULL,
	"failureReason" text,
	"attempts" integer DEFAULT 0 NOT NULL,
	"createdAt" timestamp with time zone DEFAULT now() NOT NULL,
	"updatedAt" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "users" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"email" text NOT NULL UNIQUE,
	"passwordHash" text,
	"emailVerified" boolean DEFAULT false NOT NULL,
	"role" text DEFAULT 'customer' NOT NULL,
	"firstName" text NOT NULL,
	"lastName" text NOT NULL,
	"country" text,
	"phone" text,
	"kycStatus" text DEFAULT 'not_started' NOT NULL,
	"employerName" text,
	"monthlySalary" bigint,
	"expectedPayDay" integer,
	"onboardedAt" timestamp with time zone,
	"notificationPreferences" jsonb DEFAULT '{"email":true,"inApp":true}' NOT NULL,
	"disabledAt" timestamp with time zone,
	"createdAt" timestamp with time zone DEFAULT now() NOT NULL,
	"updatedAt" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "wallets" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"userId" uuid NOT NULL,
	"name" text NOT NULL,
	"category" text NOT NULL,
	"description" text,
	"color" text,
	"targetAmount" bigint,
	"currency" text DEFAULT 'NGN' NOT NULL,
	"archivedAt" timestamp with time zone,
	"createdAt" timestamp with time zone DEFAULT now() NOT NULL,
	"updatedAt" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "webhook_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"provider" text NOT NULL,
	"eventKey" text NOT NULL,
	"eventType" text NOT NULL,
	"payload" jsonb NOT NULL,
	"status" text NOT NULL,
	"error" text,
	"createdAt" timestamp with time zone DEFAULT now() NOT NULL,
	"processedAt" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "email_tokens" (
	"id" text PRIMARY KEY,
	"purpose" text NOT NULL,
	"user_id" text NOT NULL,
	"email" text NOT NULL,
	"fingerprint" text,
	"created_at" timestamp with time zone NOT NULL,
	"expires_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "magic_links" (
	"id" text PRIMARY KEY,
	"email" text NOT NULL,
	"created_at" timestamp with time zone NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"redirect_to" text
);
--> statement-breakpoint
CREATE TABLE "mfa_authenticators" (
	"user_id" text PRIMARY KEY,
	"secret" text NOT NULL,
	"confirmed" boolean NOT NULL,
	"pending_secret" text,
	"last_used_step" integer
);
--> statement-breakpoint
CREATE TABLE "mfa_failures" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "mfa_failures_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"user_id" text NOT NULL,
	"failed_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "mfa_recovery_codes" (
	"user_id" text,
	"code_hash" text,
	CONSTRAINT "mfa_recovery_codes_pkey" PRIMARY KEY("user_id","code_hash")
);
--> statement-breakpoint
CREATE TABLE "oidc_logins" (
	"state" text PRIMARY KEY,
	"provider" text NOT NULL,
	"code_verifier" text NOT NULL,
	"nonce" text,
	"redirect_to" text,
	"link_user_id" text,
	"link_session_id" text,
	"created_at" timestamp with time zone NOT NULL,
	"expires_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "refresh_tokens" (
	"id" text PRIMARY KEY,
	"family_id" text NOT NULL,
	"user_id" text NOT NULL,
	"created_at" timestamp with time zone NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"family_expires_at" timestamp with time zone NOT NULL,
	"used_at" timestamp with time zone,
	"revoked" boolean DEFAULT false NOT NULL,
	"claims" jsonb
);
--> statement-breakpoint
CREATE TABLE "sessions" (
	"id" text PRIMARY KEY,
	"user_id" text NOT NULL,
	"created_at" timestamp with time zone NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"last_active_at" timestamp with time zone NOT NULL,
	"mfa" text,
	"metadata" jsonb
);
--> statement-breakpoint
CREATE INDEX "audit_logs_createdAt_index" ON "audit_logs" ("createdAt");--> statement-breakpoint
CREATE INDEX "audit_logs_actorId_index" ON "audit_logs" ("actorId");--> statement-breakpoint
CREATE INDEX "beneficiaries_userId_index" ON "beneficiaries" ("userId");--> statement-breakpoint
CREATE INDEX "kyc_verifications_userId_createdAt_index" ON "kyc_verifications" ("userId","createdAt");--> statement-breakpoint
CREATE UNIQUE INDEX "ledger_accounts_walletId_index" ON "ledger_accounts" ("walletId");--> statement-breakpoint
CREATE UNIQUE INDEX "ledger_accounts_userId_type_index" ON "ledger_accounts" ("userId","type") WHERE "walletId" is null;--> statement-breakpoint
CREATE INDEX "ledger_entries_accountId_index" ON "ledger_entries" ("accountId");--> statement-breakpoint
CREATE INDEX "ledger_entries_transactionId_index" ON "ledger_entries" ("transactionId");--> statement-breakpoint
CREATE INDEX "ledger_transactions_userId_createdAt_index" ON "ledger_transactions" ("userId","createdAt");--> statement-breakpoint
CREATE INDEX "notifications_userId_createdAt_index" ON "notifications" ("userId","createdAt");--> statement-breakpoint
CREATE UNIQUE INDEX "payins_provider_providerReference_index" ON "payins" ("provider","providerReference");--> statement-breakpoint
CREATE INDEX "payins_userId_createdAt_index" ON "payins" ("userId","createdAt");--> statement-breakpoint
CREATE INDEX "split_items_runId_index" ON "split_items" ("runId");--> statement-breakpoint
CREATE INDEX "split_items_walletId_index" ON "split_items" ("walletId");--> statement-breakpoint
CREATE INDEX "split_items_beneficiaryId_index" ON "split_items" ("beneficiaryId");--> statement-breakpoint
CREATE INDEX "split_rules_userId_index" ON "split_rules" ("userId");--> statement-breakpoint
CREATE UNIQUE INDEX "split_rules_walletId_index" ON "split_rules" ("walletId") WHERE "deletedAt" is null;--> statement-breakpoint
CREATE UNIQUE INDEX "split_rules_beneficiaryId_index" ON "split_rules" ("beneficiaryId") WHERE "deletedAt" is null;--> statement-breakpoint
CREATE INDEX "split_runs_userId_createdAt_index" ON "split_runs" ("userId","createdAt");--> statement-breakpoint
CREATE UNIQUE INDEX "split_runs_payinId_index" ON "split_runs" ("payinId");--> statement-breakpoint
CREATE INDEX "transfers_userId_createdAt_index" ON "transfers" ("userId","createdAt");--> statement-breakpoint
CREATE INDEX "transfers_status_index" ON "transfers" ("status");--> statement-breakpoint
CREATE INDEX "wallets_userId_index" ON "wallets" ("userId");--> statement-breakpoint
CREATE UNIQUE INDEX "webhook_events_provider_eventKey_index" ON "webhook_events" ("provider","eventKey");--> statement-breakpoint
CREATE INDEX "email_tokens_user_id_purpose_idx" ON "email_tokens" ("user_id","purpose");--> statement-breakpoint
CREATE INDEX "email_tokens_expires_at_idx" ON "email_tokens" ("expires_at");--> statement-breakpoint
CREATE INDEX "magic_links_expires_at_idx" ON "magic_links" ("expires_at");--> statement-breakpoint
CREATE INDEX "mfa_failures_user_id_failed_at_idx" ON "mfa_failures" ("user_id","failed_at");--> statement-breakpoint
CREATE INDEX "mfa_failures_failed_at_idx" ON "mfa_failures" ("failed_at");--> statement-breakpoint
CREATE INDEX "oidc_logins_expires_at_idx" ON "oidc_logins" ("expires_at");--> statement-breakpoint
CREATE INDEX "refresh_tokens_family_id_idx" ON "refresh_tokens" ("family_id");--> statement-breakpoint
CREATE INDEX "refresh_tokens_user_id_idx" ON "refresh_tokens" ("user_id");--> statement-breakpoint
CREATE INDEX "refresh_tokens_family_expires_at_idx" ON "refresh_tokens" ("family_expires_at");--> statement-breakpoint
CREATE INDEX "sessions_user_id_idx" ON "sessions" ("user_id");--> statement-breakpoint
CREATE INDEX "sessions_expires_at_idx" ON "sessions" ("expires_at");--> statement-breakpoint
ALTER TABLE "app_settings" ADD CONSTRAINT "app_settings_updatedBy_users_id_fkey" FOREIGN KEY ("updatedBy") REFERENCES "users"("id");--> statement-breakpoint
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_actorId_users_id_fkey" FOREIGN KEY ("actorId") REFERENCES "users"("id");--> statement-breakpoint
ALTER TABLE "beneficiaries" ADD CONSTRAINT "beneficiaries_userId_users_id_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id");--> statement-breakpoint
ALTER TABLE "kyc_verifications" ADD CONSTRAINT "kyc_verifications_userId_users_id_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id");--> statement-breakpoint
ALTER TABLE "ledger_accounts" ADD CONSTRAINT "ledger_accounts_userId_users_id_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id");--> statement-breakpoint
ALTER TABLE "ledger_accounts" ADD CONSTRAINT "ledger_accounts_walletId_wallets_id_fkey" FOREIGN KEY ("walletId") REFERENCES "wallets"("id");--> statement-breakpoint
ALTER TABLE "ledger_entries" ADD CONSTRAINT "ledger_entries_transactionId_ledger_transactions_id_fkey" FOREIGN KEY ("transactionId") REFERENCES "ledger_transactions"("id");--> statement-breakpoint
ALTER TABLE "ledger_entries" ADD CONSTRAINT "ledger_entries_accountId_ledger_accounts_id_fkey" FOREIGN KEY ("accountId") REFERENCES "ledger_accounts"("id");--> statement-breakpoint
ALTER TABLE "ledger_transactions" ADD CONSTRAINT "ledger_transactions_userId_users_id_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id");--> statement-breakpoint
ALTER TABLE "ledger_transactions" ADD CONSTRAINT "ledger_transactions_payinId_payins_id_fkey" FOREIGN KEY ("payinId") REFERENCES "payins"("id");--> statement-breakpoint
ALTER TABLE "ledger_transactions" ADD CONSTRAINT "ledger_transactions_splitItemId_split_items_id_fkey" FOREIGN KEY ("splitItemId") REFERENCES "split_items"("id");--> statement-breakpoint
ALTER TABLE "ledger_transactions" ADD CONSTRAINT "ledger_transactions_transferId_transfers_id_fkey" FOREIGN KEY ("transferId") REFERENCES "transfers"("id");--> statement-breakpoint
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_userId_users_id_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id");--> statement-breakpoint
ALTER TABLE "payins" ADD CONSTRAINT "payins_userId_users_id_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id");--> statement-breakpoint
ALTER TABLE "payins" ADD CONSTRAINT "payins_salaryAccountId_salary_accounts_id_fkey" FOREIGN KEY ("salaryAccountId") REFERENCES "salary_accounts"("id");--> statement-breakpoint
ALTER TABLE "salary_accounts" ADD CONSTRAINT "salary_accounts_userId_users_id_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id");--> statement-breakpoint
ALTER TABLE "split_items" ADD CONSTRAINT "split_items_runId_split_runs_id_fkey" FOREIGN KEY ("runId") REFERENCES "split_runs"("id");--> statement-breakpoint
ALTER TABLE "split_items" ADD CONSTRAINT "split_items_ruleId_split_rules_id_fkey" FOREIGN KEY ("ruleId") REFERENCES "split_rules"("id");--> statement-breakpoint
ALTER TABLE "split_items" ADD CONSTRAINT "split_items_walletId_wallets_id_fkey" FOREIGN KEY ("walletId") REFERENCES "wallets"("id");--> statement-breakpoint
ALTER TABLE "split_items" ADD CONSTRAINT "split_items_beneficiaryId_beneficiaries_id_fkey" FOREIGN KEY ("beneficiaryId") REFERENCES "beneficiaries"("id");--> statement-breakpoint
ALTER TABLE "split_rules" ADD CONSTRAINT "split_rules_userId_users_id_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id");--> statement-breakpoint
ALTER TABLE "split_rules" ADD CONSTRAINT "split_rules_walletId_wallets_id_fkey" FOREIGN KEY ("walletId") REFERENCES "wallets"("id");--> statement-breakpoint
ALTER TABLE "split_rules" ADD CONSTRAINT "split_rules_beneficiaryId_beneficiaries_id_fkey" FOREIGN KEY ("beneficiaryId") REFERENCES "beneficiaries"("id");--> statement-breakpoint
ALTER TABLE "split_runs" ADD CONSTRAINT "split_runs_userId_users_id_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id");--> statement-breakpoint
ALTER TABLE "split_runs" ADD CONSTRAINT "split_runs_payinId_payins_id_fkey" FOREIGN KEY ("payinId") REFERENCES "payins"("id");--> statement-breakpoint
ALTER TABLE "transfers" ADD CONSTRAINT "transfers_userId_users_id_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id");--> statement-breakpoint
ALTER TABLE "transfers" ADD CONSTRAINT "transfers_beneficiaryId_beneficiaries_id_fkey" FOREIGN KEY ("beneficiaryId") REFERENCES "beneficiaries"("id");--> statement-breakpoint
ALTER TABLE "transfers" ADD CONSTRAINT "transfers_splitItemId_split_items_id_fkey" FOREIGN KEY ("splitItemId") REFERENCES "split_items"("id");--> statement-breakpoint
ALTER TABLE "wallets" ADD CONSTRAINT "wallets_userId_users_id_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id");