-- =============================================================================
-- Section 11: Chat Thread Preferences & Message Reactions
-- =============================================================================

CREATE TABLE IF NOT EXISTS public.chat_thread_preferences (
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  conversation_id text NOT NULL,
  is_pinned boolean NOT NULL DEFAULT false,
  is_muted boolean NOT NULL DEFAULT false,
  is_marked_unread boolean NOT NULL DEFAULT false,
  chat_theme text NOT NULL DEFAULT 'default',
  label text,
  is_restricted boolean NOT NULL DEFAULT false,
  is_locked boolean NOT NULL DEFAULT false,
  is_blocked boolean NOT NULL DEFAULT false,
  deleted_at timestamptz,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, conversation_id)
);

CREATE TABLE IF NOT EXISTS public.message_reactions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id text NOT NULL,
  message_id text NOT NULL,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  emoji text NOT NULL CHECK (char_length(emoji) BETWEEN 1 AND 16),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (message_id, user_id, emoji)
);

CREATE INDEX IF NOT EXISTS chat_thread_preferences_user_pinned_updated_idx
  ON public.chat_thread_preferences (user_id, is_pinned DESC, updated_at DESC);

CREATE INDEX IF NOT EXISTS message_reactions_conversation_message_idx
  ON public.message_reactions (conversation_id, message_id);

CREATE INDEX IF NOT EXISTS message_reactions_message_user_idx
  ON public.message_reactions (message_id, user_id);

ALTER TABLE public.chat_thread_preferences ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.message_reactions ENABLE ROW LEVEL SECURITY;

-- RLS Policies: public.chat_thread_preferences (strictly owner-only)
DROP POLICY IF EXISTS "chat_thread_preferences_select_own" ON public.chat_thread_preferences;
CREATE POLICY "chat_thread_preferences_select_own"
  ON public.chat_thread_preferences FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "chat_thread_preferences_insert_own" ON public.chat_thread_preferences;
CREATE POLICY "chat_thread_preferences_insert_own"
  ON public.chat_thread_preferences FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "chat_thread_preferences_update_own" ON public.chat_thread_preferences;
CREATE POLICY "chat_thread_preferences_update_own"
  ON public.chat_thread_preferences FOR UPDATE
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "chat_thread_preferences_delete_own" ON public.chat_thread_preferences;
CREATE POLICY "chat_thread_preferences_delete_own"
  ON public.chat_thread_preferences FOR DELETE
  TO authenticated
  USING (auth.uid() = user_id);

-- RLS Policies: public.message_reactions
DROP POLICY IF EXISTS "message_reactions_select_authenticated" ON public.message_reactions;
CREATE POLICY "message_reactions_select_authenticated"
  ON public.message_reactions FOR SELECT
  TO authenticated
  USING (true);

DROP POLICY IF EXISTS "message_reactions_insert_own" ON public.message_reactions;
CREATE POLICY "message_reactions_insert_own"
  ON public.message_reactions FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "message_reactions_update_own" ON public.message_reactions;
CREATE POLICY "message_reactions_update_own"
  ON public.message_reactions FOR UPDATE
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "message_reactions_delete_own" ON public.message_reactions;
CREATE POLICY "message_reactions_delete_own"
  ON public.message_reactions FOR DELETE
  TO authenticated
  USING (auth.uid() = user_id);
