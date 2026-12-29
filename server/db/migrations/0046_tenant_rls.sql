-- Row level security per tenant (multi-tenant phase 4). Written by hand via
-- `drizzle-kit generate --custom`: drizzle-kit cannot express FORCE ROW LEVEL
-- SECURITY. While a transaction has set app.tenant_id (server/lib/tenant.ts
-- inTenant), only that tenant's rows are visible and writable. Unset, the
-- policy lets everything through, so sign-in lookups, the platform, the sweep
-- and migrations keep working. FORCE makes the policies apply to the table
-- owner, which is the role the app connects with.
ALTER TABLE "audit_log" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "audit_log" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "audit_log_tenant" ON "audit_log" USING ("tenant_id" = coalesce(nullif(current_setting('app.tenant_id', true), '')::uuid, "tenant_id")) WITH CHECK ("tenant_id" = coalesce(nullif(current_setting('app.tenant_id', true), '')::uuid, "tenant_id"));--> statement-breakpoint
ALTER TABLE "cash_sessions" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "cash_sessions" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "cash_sessions_tenant" ON "cash_sessions" USING ("tenant_id" = coalesce(nullif(current_setting('app.tenant_id', true), '')::uuid, "tenant_id")) WITH CHECK ("tenant_id" = coalesce(nullif(current_setting('app.tenant_id', true), '')::uuid, "tenant_id"));--> statement-breakpoint
ALTER TABLE "deposit_returns" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "deposit_returns" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "deposit_returns_tenant" ON "deposit_returns" USING ("tenant_id" = coalesce(nullif(current_setting('app.tenant_id', true), '')::uuid, "tenant_id")) WITH CHECK ("tenant_id" = coalesce(nullif(current_setting('app.tenant_id', true), '')::uuid, "tenant_id"));--> statement-breakpoint
ALTER TABLE "event_assets" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "event_assets" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "event_assets_tenant" ON "event_assets" USING ("tenant_id" = coalesce(nullif(current_setting('app.tenant_id', true), '')::uuid, "tenant_id")) WITH CHECK ("tenant_id" = coalesce(nullif(current_setting('app.tenant_id', true), '')::uuid, "tenant_id"));--> statement-breakpoint
ALTER TABLE "event_setup" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "event_setup" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "event_setup_tenant" ON "event_setup" USING ("tenant_id" = coalesce(nullif(current_setting('app.tenant_id', true), '')::uuid, "tenant_id")) WITH CHECK ("tenant_id" = coalesce(nullif(current_setting('app.tenant_id', true), '')::uuid, "tenant_id"));--> statement-breakpoint
ALTER TABLE "events" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "events" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "events_tenant" ON "events" USING ("tenant_id" = coalesce(nullif(current_setting('app.tenant_id', true), '')::uuid, "tenant_id")) WITH CHECK ("tenant_id" = coalesce(nullif(current_setting('app.tenant_id', true), '')::uuid, "tenant_id"));--> statement-breakpoint
ALTER TABLE "guest_scans" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "guest_scans" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "guest_scans_tenant" ON "guest_scans" USING ("tenant_id" = coalesce(nullif(current_setting('app.tenant_id', true), '')::uuid, "tenant_id")) WITH CHECK ("tenant_id" = coalesce(nullif(current_setting('app.tenant_id', true), '')::uuid, "tenant_id"));--> statement-breakpoint
ALTER TABLE "guest_sessions" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "guest_sessions" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "guest_sessions_tenant" ON "guest_sessions" USING ("tenant_id" = coalesce(nullif(current_setting('app.tenant_id', true), '')::uuid, "tenant_id")) WITH CHECK ("tenant_id" = coalesce(nullif(current_setting('app.tenant_id', true), '')::uuid, "tenant_id"));--> statement-breakpoint
ALTER TABLE "menu_items" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "menu_items" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "menu_items_tenant" ON "menu_items" USING ("tenant_id" = coalesce(nullif(current_setting('app.tenant_id', true), '')::uuid, "tenant_id")) WITH CHECK ("tenant_id" = coalesce(nullif(current_setting('app.tenant_id', true), '')::uuid, "tenant_id"));--> statement-breakpoint
ALTER TABLE "order_items" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "order_items" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "order_items_tenant" ON "order_items" USING ("tenant_id" = coalesce(nullif(current_setting('app.tenant_id', true), '')::uuid, "tenant_id")) WITH CHECK ("tenant_id" = coalesce(nullif(current_setting('app.tenant_id', true), '')::uuid, "tenant_id"));--> statement-breakpoint
ALTER TABLE "orders" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "orders" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "orders_tenant" ON "orders" USING ("tenant_id" = coalesce(nullif(current_setting('app.tenant_id', true), '')::uuid, "tenant_id")) WITH CHECK ("tenant_id" = coalesce(nullif(current_setting('app.tenant_id', true), '')::uuid, "tenant_id"));--> statement-breakpoint
ALTER TABLE "payment_items" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "payment_items" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "payment_items_tenant" ON "payment_items" USING ("tenant_id" = coalesce(nullif(current_setting('app.tenant_id', true), '')::uuid, "tenant_id")) WITH CHECK ("tenant_id" = coalesce(nullif(current_setting('app.tenant_id', true), '')::uuid, "tenant_id"));--> statement-breakpoint
ALTER TABLE "payment_locks" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "payment_locks" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "payment_locks_tenant" ON "payment_locks" USING ("tenant_id" = coalesce(nullif(current_setting('app.tenant_id', true), '')::uuid, "tenant_id")) WITH CHECK ("tenant_id" = coalesce(nullif(current_setting('app.tenant_id', true), '')::uuid, "tenant_id"));--> statement-breakpoint
ALTER TABLE "payments" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "payments" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "payments_tenant" ON "payments" USING ("tenant_id" = coalesce(nullif(current_setting('app.tenant_id', true), '')::uuid, "tenant_id")) WITH CHECK ("tenant_id" = coalesce(nullif(current_setting('app.tenant_id', true), '')::uuid, "tenant_id"));--> statement-breakpoint
ALTER TABLE "price_rules" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "price_rules" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "price_rules_tenant" ON "price_rules" USING ("tenant_id" = coalesce(nullif(current_setting('app.tenant_id', true), '')::uuid, "tenant_id")) WITH CHECK ("tenant_id" = coalesce(nullif(current_setting('app.tenant_id', true), '')::uuid, "tenant_id"));--> statement-breakpoint
ALTER TABLE "production_lanes" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "production_lanes" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "production_lanes_tenant" ON "production_lanes" USING ("tenant_id" = coalesce(nullif(current_setting('app.tenant_id', true), '')::uuid, "tenant_id")) WITH CHECK ("tenant_id" = coalesce(nullif(current_setting('app.tenant_id', true), '')::uuid, "tenant_id"));--> statement-breakpoint
ALTER TABLE "refunds" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "refunds" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "refunds_tenant" ON "refunds" USING ("tenant_id" = coalesce(nullif(current_setting('app.tenant_id', true), '')::uuid, "tenant_id")) WITH CHECK ("tenant_id" = coalesce(nullif(current_setting('app.tenant_id', true), '')::uuid, "tenant_id"));--> statement-breakpoint
ALTER TABLE "staff" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "staff" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "staff_tenant" ON "staff" USING ("tenant_id" = coalesce(nullif(current_setting('app.tenant_id', true), '')::uuid, "tenant_id")) WITH CHECK ("tenant_id" = coalesce(nullif(current_setting('app.tenant_id', true), '')::uuid, "tenant_id"));--> statement-breakpoint
ALTER TABLE "staff_join_requests" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "staff_join_requests" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "staff_join_requests_tenant" ON "staff_join_requests" USING ("tenant_id" = coalesce(nullif(current_setting('app.tenant_id', true), '')::uuid, "tenant_id")) WITH CHECK ("tenant_id" = coalesce(nullif(current_setting('app.tenant_id', true), '')::uuid, "tenant_id"));--> statement-breakpoint
ALTER TABLE "staff_passkeys" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "staff_passkeys" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "staff_passkeys_tenant" ON "staff_passkeys" USING ("tenant_id" = coalesce(nullif(current_setting('app.tenant_id', true), '')::uuid, "tenant_id")) WITH CHECK ("tenant_id" = coalesce(nullif(current_setting('app.tenant_id', true), '')::uuid, "tenant_id"));--> statement-breakpoint
ALTER TABLE "station_buzzers" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "station_buzzers" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "station_buzzers_tenant" ON "station_buzzers" USING ("tenant_id" = coalesce(nullif(current_setting('app.tenant_id', true), '')::uuid, "tenant_id")) WITH CHECK ("tenant_id" = coalesce(nullif(current_setting('app.tenant_id', true), '')::uuid, "tenant_id"));--> statement-breakpoint
ALTER TABLE "station_lane_settings" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "station_lane_settings" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "station_lane_settings_tenant" ON "station_lane_settings" USING ("tenant_id" = coalesce(nullif(current_setting('app.tenant_id', true), '')::uuid, "tenant_id")) WITH CHECK ("tenant_id" = coalesce(nullif(current_setting('app.tenant_id', true), '')::uuid, "tenant_id"));--> statement-breakpoint
ALTER TABLE "table_assignments" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "table_assignments" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "table_assignments_tenant" ON "table_assignments" USING ("tenant_id" = coalesce(nullif(current_setting('app.tenant_id', true), '')::uuid, "tenant_id")) WITH CHECK ("tenant_id" = coalesce(nullif(current_setting('app.tenant_id', true), '')::uuid, "tenant_id"));--> statement-breakpoint
ALTER TABLE "table_checks" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "table_checks" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "table_checks_tenant" ON "table_checks" USING ("tenant_id" = coalesce(nullif(current_setting('app.tenant_id', true), '')::uuid, "tenant_id")) WITH CHECK ("tenant_id" = coalesce(nullif(current_setting('app.tenant_id', true), '')::uuid, "tenant_id"));--> statement-breakpoint
ALTER TABLE "waiter_calls" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "waiter_calls" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "waiter_calls_tenant" ON "waiter_calls" USING ("tenant_id" = coalesce(nullif(current_setting('app.tenant_id', true), '')::uuid, "tenant_id")) WITH CHECK ("tenant_id" = coalesce(nullif(current_setting('app.tenant_id', true), '')::uuid, "tenant_id"));
