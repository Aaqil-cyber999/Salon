-- New shops created through self-signup start in 'pending' and become
-- bookable only after a platform admin approves them.
ALTER TYPE "shop_status" ADD VALUE IF NOT EXISTS 'pending';--> statement-breakpoint
