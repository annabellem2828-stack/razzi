-- A roll video can be added without sound: the owner taps the speaker on it when making the roll.
alter table public.roll_photos add column silent boolean not null default false;
