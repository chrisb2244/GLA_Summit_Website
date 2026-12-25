-- Add 2027 to the summit_year enum.
--
-- Kept in its own migration: a value added by ALTER TYPE ... ADD VALUE cannot
-- be used until the transaction that added it commits, so anything that
-- references '2027' (e.g. the ticket sequence row) lives in a later migration.
ALTER TYPE public.summit_year ADD VALUE IF NOT EXISTS '2027';
