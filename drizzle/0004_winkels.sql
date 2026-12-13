ALTER TABLE "shopping_history" ADD COLUMN "store_id" uuid;--> statement-breakpoint
ALTER TABLE "shopping_items" ADD COLUMN "store_id" uuid;--> statement-breakpoint
ALTER TABLE "stores" ADD COLUMN "for_shopping" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "stores" ADD COLUMN "sort" integer DEFAULT 100 NOT NULL;--> statement-breakpoint
ALTER TABLE "shopping_history" ADD CONSTRAINT "shopping_history_store_id_stores_id_fk" FOREIGN KEY ("store_id") REFERENCES "public"."stores"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "shopping_items" ADD CONSTRAINT "shopping_items_store_id_stores_id_fk" FOREIGN KEY ("store_id") REFERENCES "public"."stores"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
UPDATE "stores" SET "for_shopping" = true WHERE "category_id" = 'boodschappen' OR "key" IN ('kruidvat', 'action', 'hema', 'apotheek');
