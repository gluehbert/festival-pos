ALTER TABLE "events" DROP CONSTRAINT "events_pin_code_unique";--> statement-breakpoint
DROP INDEX "events_only_one_active";--> statement-breakpoint
DROP INDEX "staff_username_uq";--> statement-breakpoint
CREATE UNIQUE INDEX "events_one_active_per_tenant" ON "events" USING btree ("tenant_id") WHERE "events"."is_active" = true;--> statement-breakpoint
CREATE UNIQUE INDEX "events_tenant_pin_uq" ON "events" USING btree ("tenant_id","pin_code");--> statement-breakpoint
CREATE UNIQUE INDEX "staff_username_uq" ON "staff" USING btree ("tenant_id","username") WHERE "staff"."event_id" IS NULL;--> statement-breakpoint
ALTER TABLE "events" ADD CONSTRAINT "events_id_tenant_uq" UNIQUE("id","tenant_id");--> statement-breakpoint
ALTER TABLE "orders" ADD CONSTRAINT "orders_id_tenant_uq" UNIQUE("id","tenant_id");--> statement-breakpoint
ALTER TABLE "payments" ADD CONSTRAINT "payments_id_tenant_uq" UNIQUE("id","tenant_id");--> statement-breakpoint
ALTER TABLE "staff" ADD CONSTRAINT "staff_id_tenant_uq" UNIQUE("id","tenant_id");