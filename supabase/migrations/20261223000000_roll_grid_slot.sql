-- Where a roll sits among the photos on its owner's profile: its place in the
-- combined list (0 = first). Null means "not moved yet", and the app spreads
-- those out on its own. Only the owner can change it (the existing update policy).
alter table public.rolls add column grid_slot integer check (grid_slot >= 0 and grid_slot < 100000);
