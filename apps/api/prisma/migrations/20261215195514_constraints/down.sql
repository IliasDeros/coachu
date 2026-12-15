-- Manual rollback (Prisma does not run this file).
DROP INDEX IF EXISTS booking_one_active_per_block;
ALTER TABLE "AvailabilityBlock" DROP CONSTRAINT IF EXISTS availability_no_overlap;
ALTER TABLE "AvailabilityBlock" DROP CONSTRAINT IF EXISTS block_positive_length;
