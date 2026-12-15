CREATE EXTENSION IF NOT EXISTS btree_gist;

-- A block must have a positive length.
ALTER TABLE "AvailabilityBlock"
  ADD CONSTRAINT block_positive_length CHECK ("endsAt" > "startsAt");

-- A coach's live blocks never overlap. [) ranges: touching blocks are fine.
ALTER TABLE "AvailabilityBlock"
  ADD CONSTRAINT availability_no_overlap
  EXCLUDE USING gist ("coachId" WITH =, tstzrange("startsAt", "endsAt", '[)') WITH &&)
  WHERE ("deletedAt" IS NULL);

-- At most one active booking per block (cancelled ones free the slot).
CREATE UNIQUE INDEX booking_one_active_per_block
  ON "Booking" ("blockId") WHERE "status" = 'BOOKED';
