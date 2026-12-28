-- Custom migration (drizzle-kit generate --custom): the first tenant, which
-- owns every existing row. Its id is DEFAULT_TENANT_ID in schema-tenant.ts.
INSERT INTO "tenants" ("id", "slug", "name", "kind") VALUES ('00000000-0000-4000-8000-000000000001', 'main', 'Main', 'club') ON CONFLICT ("id") DO NOTHING;
