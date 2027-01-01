-- =============================================================================
-- Section 10: WebRTC Voice & Video Call Sessions over Supabase Realtime
-- =============================================================================

CREATE TABLE IF NOT EXISTS public.chat_call_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id text NOT NULL,
  caller_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  callee_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  call_type text NOT NULL CHECK (call_type IN ('voice', 'video')),
  status text NOT NULL DEFAULT 'ringing'
    CHECK (status IN ('ringing', 'accepted', 'declined', 'missed', 'ended', 'failed')),
  started_at timestamptz NOT NULL DEFAULT now(),
  answered_at timestamptz,
  ended_at timestamptz,
  duration_seconds integer NOT NULL DEFAULT 0 CHECK (duration_seconds >= 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (caller_id <> callee_id)
);

CREATE INDEX IF NOT EXISTS chat_call_sessions_caller_created_idx
  ON public.chat_call_sessions (caller_id, created_at DESC);

CREATE INDEX IF NOT EXISTS chat_call_sessions_callee_status_created_idx
  ON public.chat_call_sessions (callee_id, status, created_at DESC);

CREATE INDEX IF NOT EXISTS chat_call_sessions_conversation_created_idx
  ON public.chat_call_sessions (conversation_id, created_at DESC);

ALTER TABLE public.chat_call_sessions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "chat_call_sessions_select_participant" ON public.chat_call_sessions;
CREATE POLICY "chat_call_sessions_select_participant"
  ON public.chat_call_sessions FOR SELECT
  TO authenticated
  USING (auth.uid() = caller_id OR auth.uid() = callee_id);

DROP POLICY IF EXISTS "chat_call_sessions_insert_caller" ON public.chat_call_sessions;
CREATE POLICY "chat_call_sessions_insert_caller"
  ON public.chat_call_sessions FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = caller_id AND caller_id <> callee_id);

DROP POLICY IF EXISTS "chat_call_sessions_update_participant" ON public.chat_call_sessions;
CREATE POLICY "chat_call_sessions_update_participant"
  ON public.chat_call_sessions FOR UPDATE
  TO authenticated
  USING (auth.uid() = caller_id OR auth.uid() = callee_id)
  WITH CHECK (auth.uid() = caller_id OR auth.uid() = callee_id);
