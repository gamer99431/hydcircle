-- =============================================================================
-- Section 9: Story Views Tracking for Instagram Unseen-to-Gray Story Rings
-- =============================================================================

CREATE TABLE IF NOT EXISTS public.story_views (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  story_id uuid NOT NULL,
  viewer_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  viewed_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (story_id, viewer_id)
);

CREATE INDEX IF NOT EXISTS story_views_viewer_viewed_at_idx
  ON public.story_views (viewer_id, viewed_at DESC);

CREATE INDEX IF NOT EXISTS story_views_story_id_idx
  ON public.story_views (story_id);

ALTER TABLE public.story_views ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "story_views_select_own" ON public.story_views;
CREATE POLICY "story_views_select_own"
  ON public.story_views FOR SELECT
  TO authenticated
  USING (auth.uid() = viewer_id);

DROP POLICY IF EXISTS "story_views_insert_own" ON public.story_views;
CREATE POLICY "story_views_insert_own"
  ON public.story_views FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = viewer_id);

-- Required so PostgREST upsert (ON CONFLICT (story_id, viewer_id) DO UPDATE)
-- succeeds when a user re-views a story.
DROP POLICY IF EXISTS "story_views_update_own" ON public.story_views;
CREATE POLICY "story_views_update_own"
  ON public.story_views FOR UPDATE
  TO authenticated
  USING (auth.uid() = viewer_id)
  WITH CHECK (auth.uid() = viewer_id);
