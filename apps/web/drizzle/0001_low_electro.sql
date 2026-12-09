CREATE TYPE "public"."billing_frequency" AS ENUM('per_token', 'monthly', 'quarterly');--> statement-breakpoint
CREATE TYPE "public"."customer_class" AS ENUM('residential', 'commercial', 'industrial');--> statement-breakpoint
CREATE TYPE "public"."generator_fuel_type" AS ENUM('diesel', 'petrol', 'lpg', 'cng', 'maintenance_only');--> statement-breakpoint
CREATE TYPE "public"."generator_use" AS ENUM('none', 'backup', 'primary');--> statement-breakpoint
CREATE TYPE "public"."grid_transaction_type" AS ENUM('bill', 'token', 'adjustment');--> statement-breakpoint
CREATE TYPE "public"."meter_type" AS ENUM('prepaid', 'postpaid', 'unmetered');--> statement-breakpoint
CREATE TYPE "public"."tariff_band" AS ENUM('A', 'B', 'C', 'D', 'E');--> statement-breakpoint
CREATE TYPE "public"."tariff_verification_status" AS ENUM('unverified', 'verified');--> statement-breakpoint
CREATE TABLE "discos" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"code" text NOT NULL,
	"name" text NOT NULL,
	"short_name" text NOT NULL,
	"states_served" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "discos_code_unique" UNIQUE("code")
);
--> statement-breakpoint
CREATE TABLE "generator_expenses" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organisation_id" uuid NOT NULL,
	"property_id" uuid NOT NULL,
	"expense_date" date NOT NULL,
	"fuel_type" "generator_fuel_type" NOT NULL,
	"litres" double precision,
	"unit_price_kobo" integer,
	"amount_kobo" integer NOT NULL,
	"currency" text DEFAULT 'NGN' NOT NULL,
	"runtime_hours" double precision,
	"receipt_file_id" uuid,
	"notes" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "grid_transactions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organisation_id" uuid NOT NULL,
	"property_id" uuid NOT NULL,
	"transaction_type" "grid_transaction_type" NOT NULL,
	"amount_kobo" integer NOT NULL,
	"currency" text DEFAULT 'NGN' NOT NULL,
	"kwh" double precision,
	"period_start" date NOT NULL,
	"period_end" date NOT NULL,
	"tariff_snapshot_id" uuid,
	"tariff_breakdown" jsonb,
	"receipt_file_id" uuid,
	"notes" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "grid_transactions_period_order" CHECK ("grid_transactions"."period_end" >= "grid_transactions"."period_start")
);
--> statement-breakpoint
CREATE TABLE "property_energy_profiles" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"property_id" uuid NOT NULL,
	"disco_id" uuid NOT NULL,
	"band" "tariff_band" NOT NULL,
	"customer_class" "customer_class" NOT NULL,
	"meter_type" "meter_type" NOT NULL,
	"billing_frequency" "billing_frequency" NOT NULL,
	"average_supply_hours_per_day" double precision NOT NULL,
	"generator_use" "generator_use" NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "property_energy_profiles_property_id_unique" UNIQUE("property_id")
);
--> statement-breakpoint
CREATE TABLE "receipt_files" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organisation_id" uuid NOT NULL,
	"uploaded_by_user_id" uuid,
	"original_filename" text NOT NULL,
	"mime_type" text NOT NULL,
	"size_bytes" integer NOT NULL,
	"sha256_hex" text NOT NULL,
	"storage_key" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "receipt_files_storage_key_unique" UNIQUE("storage_key")
);
--> statement-breakpoint
CREATE TABLE "tariff_rates" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"disco_id" uuid NOT NULL,
	"band" "tariff_band" NOT NULL,
	"customer_class" "customer_class" NOT NULL,
	"rate_kobo_per_kwh" integer,
	"currency" text DEFAULT 'NGN' NOT NULL,
	"effective_from" date NOT NULL,
	"effective_to" date,
	"source_url" text,
	"verification_status" "tariff_verification_status" NOT NULL,
	"last_reviewed" timestamp with time zone,
	"version" integer NOT NULL,
	"created_by_user_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "tariff_rates_verified_integrity" CHECK (("tariff_rates"."verification_status" = 'unverified' AND "tariff_rates"."rate_kobo_per_kwh" IS NULL) OR ("tariff_rates"."verification_status" = 'verified' AND "tariff_rates"."rate_kobo_per_kwh" > 0 AND "tariff_rates"."source_url" IS NOT NULL)),
	CONSTRAINT "tariff_rates_effective_window" CHECK ("tariff_rates"."effective_to" IS NULL OR "tariff_rates"."effective_to" >= "tariff_rates"."effective_from")
);
--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "is_platform_admin" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "generator_expenses" ADD CONSTRAINT "generator_expenses_organisation_id_organisations_id_fk" FOREIGN KEY ("organisation_id") REFERENCES "public"."organisations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "generator_expenses" ADD CONSTRAINT "generator_expenses_property_id_properties_id_fk" FOREIGN KEY ("property_id") REFERENCES "public"."properties"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "generator_expenses" ADD CONSTRAINT "generator_expenses_receipt_file_id_receipt_files_id_fk" FOREIGN KEY ("receipt_file_id") REFERENCES "public"."receipt_files"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "grid_transactions" ADD CONSTRAINT "grid_transactions_organisation_id_organisations_id_fk" FOREIGN KEY ("organisation_id") REFERENCES "public"."organisations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "grid_transactions" ADD CONSTRAINT "grid_transactions_property_id_properties_id_fk" FOREIGN KEY ("property_id") REFERENCES "public"."properties"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "grid_transactions" ADD CONSTRAINT "grid_transactions_tariff_snapshot_id_tariff_rates_id_fk" FOREIGN KEY ("tariff_snapshot_id") REFERENCES "public"."tariff_rates"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "grid_transactions" ADD CONSTRAINT "grid_transactions_receipt_file_id_receipt_files_id_fk" FOREIGN KEY ("receipt_file_id") REFERENCES "public"."receipt_files"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "property_energy_profiles" ADD CONSTRAINT "property_energy_profiles_property_id_properties_id_fk" FOREIGN KEY ("property_id") REFERENCES "public"."properties"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "property_energy_profiles" ADD CONSTRAINT "property_energy_profiles_disco_id_discos_id_fk" FOREIGN KEY ("disco_id") REFERENCES "public"."discos"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "receipt_files" ADD CONSTRAINT "receipt_files_organisation_id_organisations_id_fk" FOREIGN KEY ("organisation_id") REFERENCES "public"."organisations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "receipt_files" ADD CONSTRAINT "receipt_files_uploaded_by_user_id_users_id_fk" FOREIGN KEY ("uploaded_by_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tariff_rates" ADD CONSTRAINT "tariff_rates_disco_id_discos_id_fk" FOREIGN KEY ("disco_id") REFERENCES "public"."discos"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tariff_rates" ADD CONSTRAINT "tariff_rates_created_by_user_id_users_id_fk" FOREIGN KEY ("created_by_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "generator_expenses_property_date_idx" ON "generator_expenses" USING btree ("property_id","expense_date");--> statement-breakpoint
CREATE INDEX "generator_expenses_organisation_idx" ON "generator_expenses" USING btree ("organisation_id");--> statement-breakpoint
CREATE INDEX "grid_transactions_property_period_idx" ON "grid_transactions" USING btree ("property_id","period_start");--> statement-breakpoint
CREATE INDEX "grid_transactions_organisation_idx" ON "grid_transactions" USING btree ("organisation_id");--> statement-breakpoint
CREATE INDEX "property_energy_profiles_disco_idx" ON "property_energy_profiles" USING btree ("disco_id");--> statement-breakpoint
CREATE INDEX "receipt_files_organisation_idx" ON "receipt_files" USING btree ("organisation_id");--> statement-breakpoint
CREATE INDEX "receipt_files_uploaded_by_idx" ON "receipt_files" USING btree ("uploaded_by_user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "tariff_rates_slot_version_unique" ON "tariff_rates" USING btree ("disco_id","band","customer_class","version");--> statement-breakpoint
CREATE INDEX "tariff_rates_lookup_idx" ON "tariff_rates" USING btree ("disco_id","band","customer_class","effective_from");--> statement-breakpoint
CREATE TRIGGER "discos_set_updated_at" BEFORE UPDATE ON "discos" FOR EACH ROW EXECUTE FUNCTION "public"."set_updated_at"();--> statement-breakpoint
CREATE TRIGGER "property_energy_profiles_set_updated_at" BEFORE UPDATE ON "property_energy_profiles" FOR EACH ROW EXECUTE FUNCTION "public"."set_updated_at"();--> statement-breakpoint
CREATE TRIGGER "receipt_files_set_updated_at" BEFORE UPDATE ON "receipt_files" FOR EACH ROW EXECUTE FUNCTION "public"."set_updated_at"();--> statement-breakpoint
CREATE TRIGGER "grid_transactions_set_updated_at" BEFORE UPDATE ON "grid_transactions" FOR EACH ROW EXECUTE FUNCTION "public"."set_updated_at"();--> statement-breakpoint
CREATE TRIGGER "generator_expenses_set_updated_at" BEFORE UPDATE ON "generator_expenses" FOR EACH ROW EXECUTE FUNCTION "public"."set_updated_at"();--> statement-breakpoint
CREATE OR REPLACE FUNCTION "public"."prevent_tariff_rates_mutation"()
RETURNS TRIGGER AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'tariff_rates rows are immutable snapshots and cannot be deleted';
  END IF;

  -- Allow only FK ON DELETE SET NULL scrubbing of created_by_user_id when an admin deletes their personal account
  IF TG_OP = 'UPDATE'
     AND OLD.created_by_user_id IS NOT NULL
     AND NEW.created_by_user_id IS NULL
     AND NEW.id = OLD.id
     AND NEW.disco_id = OLD.disco_id
     AND NEW.band = OLD.band
     AND NEW.customer_class = OLD.customer_class
     AND NEW.rate_kobo_per_kwh IS NOT DISTINCT FROM OLD.rate_kobo_per_kwh
     AND NEW.currency = OLD.currency
     AND NEW.effective_from = OLD.effective_from
     AND NEW.effective_to IS NOT DISTINCT FROM OLD.effective_to
     AND NEW.source_url IS NOT DISTINCT FROM OLD.source_url
     AND NEW.verification_status = OLD.verification_status
     AND NEW.last_reviewed IS NOT DISTINCT FROM OLD.last_reviewed
     AND NEW.version = OLD.version
     AND NEW.created_at = OLD.created_at
  THEN
    NEW.updated_at = now();
    RETURN NEW;
  END IF;

  RAISE EXCEPTION 'tariff_rates rows are immutable snapshots; insert a new version instead';
END;
$$ LANGUAGE plpgsql;--> statement-breakpoint
CREATE TRIGGER "tariff_rates_immutable" BEFORE UPDATE OR DELETE ON "tariff_rates" FOR EACH ROW EXECUTE FUNCTION "public"."prevent_tariff_rates_mutation"();
