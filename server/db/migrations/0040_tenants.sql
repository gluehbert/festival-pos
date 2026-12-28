CREATE TABLE "tenants" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"slug" varchar(40) NOT NULL,
	"name" text NOT NULL,
	"kind" text DEFAULT 'club' NOT NULL,
	"status" text DEFAULT 'active' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "tenants_slug_unique" UNIQUE("slug"),
	CONSTRAINT "tenants_kind_chk" CHECK ("tenants"."kind" IN ('club','gastro')),
	CONSTRAINT "tenants_status_chk" CHECK ("tenants"."status" IN ('active','suspended'))
);
