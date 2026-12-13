CREATE TABLE "home_devices" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text,
	"room" text,
	"hidden" boolean DEFAULT false NOT NULL,
	"favorite" boolean DEFAULT false NOT NULL,
	"sort" integer DEFAULT 100 NOT NULL
);
--> statement-breakpoint
CREATE TABLE "home_settings" (
	"key" text PRIMARY KEY NOT NULL,
	"value" jsonb NOT NULL
);
