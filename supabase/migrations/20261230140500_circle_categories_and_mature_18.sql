-- =============================================================================
-- Section 8: Create Circle (180-Char Description, 24 Categories Max 3) &
--            DB/RPC Hard-Filtered Mature (18+) Controls
-- =============================================================================

-- 1. Extend public.circles with 180-char description, up to 3 categories, and 18+ flag
ALTER TABLE public.circles
  ADD COLUMN IF NOT EXISTS description text DEFAULT '';

ALTER TABLE public.circles
  ADD COLUMN IF NOT EXISTS categories text[] NOT NULL DEFAULT '{}';

ALTER TABLE public.circles
  ADD COLUMN IF NOT EXISTS is_mature boolean NOT NULL DEFAULT false;

DO $$
DECLARE
  v_constraint record;
BEGIN
  -- Ensure clean defaults on description and legacy single-category column
  ALTER TABLE public.circles
    ALTER COLUMN description SET DEFAULT '';

  IF EXISTS (
    SELECT 1
      FROM information_schema.columns
     WHERE table_schema = 'public'
       AND table_name = 'circles'
       AND column_name = 'category'
  ) THEN
    ALTER TABLE public.circles
      ALTER COLUMN category SET DEFAULT 'Neighborhood & Local';

    -- Drop legacy 6-category check constraint so all 24 categories can be stored
    FOR v_constraint IN
      SELECT c.conname
        FROM pg_constraint c
        JOIN pg_class t ON t.oid = c.conrelid
        JOIN pg_namespace n ON n.oid = t.relnamespace
       WHERE n.nspname = 'public'
         AND t.relname = 'circles'
         AND c.contype = 'c'
         AND pg_get_constraintdef(c.oid) ILIKE '%category%'
         AND pg_get_constraintdef(c.oid) NOT ILIKE '%categories%'
    LOOP
      EXECUTE format(
        'ALTER TABLE public.circles DROP CONSTRAINT IF EXISTS %I',
        v_constraint.conname
      );
    END LOOP;

    -- Backfill empty categories[] from legacy category column
    UPDATE public.circles
       SET categories = ARRAY[btrim(category)]
     WHERE coalesce(cardinality(categories), 0) = 0
       AND coalesce(btrim(category), '') <> '';
  END IF;

  -- Clamp existing rows before applying strict <= 180 and <= 3 constraints
  UPDATE public.circles
     SET description = left(coalesce(description, ''), 180)
   WHERE char_length(coalesce(description, '')) > 180;

  UPDATE public.circles
     SET categories = categories[1:3]
   WHERE cardinality(categories) > 3;

  -- Drop any existing description length constraints (including legacy <= 400 check)
  FOR v_constraint IN
    SELECT c.conname
      FROM pg_constraint c
      JOIN pg_class t ON t.oid = c.conrelid
      JOIN pg_namespace n ON n.oid = t.relnamespace
     WHERE n.nspname = 'public'
       AND t.relname = 'circles'
       AND c.contype = 'c'
       AND pg_get_constraintdef(c.oid) ILIKE '%description%'
  LOOP
    EXECUTE format(
      'ALTER TABLE public.circles DROP CONSTRAINT IF EXISTS %I',
      v_constraint.conname
    );
  END LOOP;

  ALTER TABLE public.circles
    DROP CONSTRAINT IF EXISTS circles_description_max_180_chk;
  ALTER TABLE public.circles
    ADD CONSTRAINT circles_description_max_180_chk
    CHECK (char_length(coalesce(description, '')) <= 180);

  ALTER TABLE public.circles
    DROP CONSTRAINT IF EXISTS circles_categories_max_3_chk;
  ALTER TABLE public.circles
    ADD CONSTRAINT circles_categories_max_3_chk
    CHECK (cardinality(categories) <= 3);
END
$$;

CREATE INDEX IF NOT EXISTS circles_categories_gin_idx
  ON public.circles USING gin (categories);

CREATE INDEX IF NOT EXISTS circles_city_slug_is_mature_idx
  ON public.circles (city_slug, is_mature);

-- 2. Extend public.profiles with Mature (18+) preferences & age confirmation timestamp
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS show_mature_content boolean NOT NULL DEFAULT false;

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS blur_mature_media boolean NOT NULL DEFAULT true;

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS mature_age_confirmed_at timestamptz;

-- 3. Server-enforced hard-filtered RPC: public.get_safe_circles
CREATE OR REPLACE FUNCTION public.get_safe_circles(
  p_city_slug text DEFAULT 'hyderabad',
  p_include_mature boolean DEFAULT false
)
RETURNS SETOF public.circles
LANGUAGE plpgsql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_city text := lower(coalesce(nullif(btrim(p_city_slug), ''), 'hyderabad'));
  v_user_allows_mature boolean := false;
BEGIN
  IF v_uid IS NOT NULL THEN
    SELECT coalesce(p.show_mature_content, false)
      INTO v_user_allows_mature
      FROM public.profiles p
     WHERE p.id = v_uid;
  END IF;

  RETURN QUERY
  SELECT c.*
    FROM public.circles c
   WHERE c.city_slug = v_city
     AND (
       coalesce(c.is_mature, false) = false
       OR (
         coalesce(p_include_mature, false) = true
         AND coalesce(v_user_allows_mature, false) = true
       )
     )
   ORDER BY c.member_count DESC, c.created_at DESC;
END;
$$;

REVOKE ALL ON FUNCTION public.get_safe_circles(text, boolean) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_safe_circles(text, boolean) TO authenticated, service_role;
