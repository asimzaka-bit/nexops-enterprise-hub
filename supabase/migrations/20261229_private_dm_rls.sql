-- ============================================================================
-- NexOps Enterprise Hub — Strict Private 1-on-1 Direct Message Schema & RLS
-- Aligns public.team_chat_messages and private user chat state keys with
-- participant-only Row-Level Security (zero open/public fallback policies).
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.team_chat_messages (
  id TEXT PRIMARY KEY,
  room_id TEXT NOT NULL,
  room_type TEXT NOT NULL CHECK (room_type IN ('channel', 'dm')),
  room_label TEXT NOT NULL,
  sender_id TEXT NOT NULL,
  sender_name TEXT NOT NULL,
  sender_email TEXT NOT NULL,
  receiver_email TEXT,
  sender_role TEXT NOT NULL,
  sender_department TEXT NOT NULL,
  body TEXT NOT NULL,
  meet_invite JSONB,
  read_by JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT dm_requires_distinct_receiver CHECK (
    (room_type = 'channel' AND receiver_email IS NULL)
    OR (
      room_type = 'dm'
      AND receiver_email IS NOT NULL
      AND lower(trim(receiver_email)) <> lower(trim(sender_email))
      AND room_id = (
        'dm:' ||
        LEAST(lower(trim(sender_email)), lower(trim(receiver_email))) ||
        '|' ||
        GREATEST(lower(trim(sender_email)), lower(trim(receiver_email)))
      )
    )
  )
);

CREATE INDEX IF NOT EXISTS idx_team_chat_messages_room_created
  ON public.team_chat_messages (room_id, created_at ASC);

CREATE INDEX IF NOT EXISTS idx_team_chat_messages_participants
  ON public.team_chat_messages (lower(sender_email), lower(receiver_email), created_at ASC);

-- Enforce strict Row-Level Security (no open/public fallback policies)
ALTER TABLE public.team_chat_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.team_chat_messages FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Allow all team_chat_messages" ON public.team_chat_messages;
DROP POLICY IF EXISTS "Public read team_chat_messages" ON public.team_chat_messages;
DROP POLICY IF EXISTS "Enable read access for all users" ON public.team_chat_messages;
DROP POLICY IF EXISTS "team_chat_messages_select_strict" ON public.team_chat_messages;
DROP POLICY IF EXISTS "team_chat_messages_insert_strict" ON public.team_chat_messages;
DROP POLICY IF EXISTS "team_chat_messages_update_strict" ON public.team_chat_messages;
DROP POLICY IF EXISTS "team_chat_messages_delete_strict" ON public.team_chat_messages;

-- SELECT: Authenticated participants only for DMs; authenticated members only for channels
CREATE POLICY "team_chat_messages_select_strict"
  ON public.team_chat_messages
  FOR SELECT
  TO authenticated
  USING (
    (
      room_type = 'dm'
      AND (
        lower(sender_email) = lower(COALESCE(auth.jwt() ->> 'email', ''))
        OR lower(receiver_email) = lower(COALESCE(auth.jwt() ->> 'email', ''))
      )
    )
    OR (
      room_type = 'channel'
      AND NOT room_id LIKE 'dm:%'
      AND COALESCE(auth.jwt() ->> 'email', '') <> ''
    )
  );

-- INSERT: Sender must match authenticated JWT email; DM room_id must match both participants
CREATE POLICY "team_chat_messages_insert_strict"
  ON public.team_chat_messages
  FOR INSERT
  TO authenticated
  WITH CHECK (
    lower(sender_email) = lower(COALESCE(auth.jwt() ->> 'email', ''))
    AND (
      (
        room_type = 'dm'
        AND receiver_email IS NOT NULL
        AND lower(receiver_email) <> lower(sender_email)
        AND room_id = (
          'dm:' ||
          LEAST(lower(trim(sender_email)), lower(trim(receiver_email))) ||
          '|' ||
          GREATEST(lower(trim(sender_email)), lower(trim(receiver_email)))
        )
      )
      OR (
        room_type = 'channel'
        AND receiver_email IS NULL
        AND NOT room_id LIKE 'dm:%'
      )
    )
  );

-- UPDATE: DM participants only (sender or receiver); prevents participant reassignment/leakage
CREATE POLICY "team_chat_messages_update_strict"
  ON public.team_chat_messages
  FOR UPDATE
  TO authenticated
  USING (
    (
      room_type = 'dm'
      AND (
        lower(sender_email) = lower(COALESCE(auth.jwt() ->> 'email', ''))
        OR lower(receiver_email) = lower(COALESCE(auth.jwt() ->> 'email', ''))
      )
    )
    OR (
      room_type = 'channel'
      AND NOT room_id LIKE 'dm:%'
      AND COALESCE(auth.jwt() ->> 'email', '') <> ''
    )
  )
  WITH CHECK (
    (
      room_type = 'dm'
      AND receiver_email IS NOT NULL
      AND (
        lower(sender_email) = lower(COALESCE(auth.jwt() ->> 'email', ''))
        OR lower(receiver_email) = lower(COALESCE(auth.jwt() ->> 'email', ''))
      )
      AND room_id = (
        'dm:' ||
        LEAST(lower(trim(sender_email)), lower(trim(receiver_email))) ||
        '|' ||
        GREATEST(lower(trim(sender_email)), lower(trim(receiver_email)))
      )
    )
    OR (
      room_type = 'channel'
      AND receiver_email IS NULL
      AND NOT room_id LIKE 'dm:%'
      AND COALESCE(auth.jwt() ->> 'email', '') <> ''
    )
  );

-- DELETE: DM rows restricted strictly to sender or receiver; channel rows restricted to sender
CREATE POLICY "team_chat_messages_delete_strict"
  ON public.team_chat_messages
  FOR DELETE
  TO authenticated
  USING (
    (
      room_type = 'dm'
      AND (
        lower(sender_email) = lower(COALESCE(auth.jwt() ->> 'email', ''))
        OR lower(receiver_email) = lower(COALESCE(auth.jwt() ->> 'email', ''))
      )
    )
    OR (
      room_type = 'channel'
      AND lower(sender_email) = lower(COALESCE(auth.jwt() ->> 'email', ''))
    )
  );

-- Restrict private per-user chat keys inside public.nexops_system_state
-- Removes the legacy open policy so private nexops_user_chats:* rows cannot leak across users.
DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'nexops_system_state'
  ) THEN
    EXECUTE 'ALTER TABLE public.nexops_system_state ENABLE ROW LEVEL SECURITY';
    EXECUTE 'DROP POLICY IF EXISTS "Allow all nexops_system_state" ON public.nexops_system_state';
    EXECUTE 'DROP POLICY IF EXISTS "nexops_system_state_strict_private_chats" ON public.nexops_system_state';
    EXECUTE 'DROP POLICY IF EXISTS "nexops_system_state_non_private_read" ON public.nexops_system_state';
    EXECUTE 'DROP POLICY IF EXISTS "nexops_system_state_non_private_write" ON public.nexops_system_state';

    EXECUTE $p$
      CREATE POLICY "nexops_system_state_strict_private_chats"
        ON public.nexops_system_state
        FOR ALL
        TO authenticated
        USING (
          state_key = ('nexops_user_chats:' || lower(COALESCE(auth.jwt() ->> 'email', '')))
          OR state_key = ('nexops_user_mails:' || lower(COALESCE(auth.jwt() ->> 'email', '')))
        )
        WITH CHECK (
          state_key = ('nexops_user_chats:' || lower(COALESCE(auth.jwt() ->> 'email', '')))
          OR state_key = ('nexops_user_mails:' || lower(COALESCE(auth.jwt() ->> 'email', '')))
        )
    $p$;

    EXECUTE $p$
      CREATE POLICY "nexops_system_state_non_private_read"
        ON public.nexops_system_state
        FOR SELECT
        TO authenticated
        USING (
          NOT state_key LIKE 'nexops_user_chats:%'
          AND NOT state_key LIKE 'nexops_user_mails:%'
          AND COALESCE(auth.jwt() ->> 'email', '') <> ''
        )
    $p$;

    EXECUTE $p$
      CREATE POLICY "nexops_system_state_non_private_write"
        ON public.nexops_system_state
        FOR ALL
        TO authenticated
        USING (
          NOT state_key LIKE 'nexops_user_chats:%'
          AND NOT state_key LIKE 'nexops_user_mails:%'
          AND COALESCE(auth.jwt() ->> 'email', '') <> ''
        )
        WITH CHECK (
          NOT state_key LIKE 'nexops_user_chats:%'
          AND NOT state_key LIKE 'nexops_user_mails:%'
          AND COALESCE(auth.jwt() ->> 'email', '') <> ''
        )
    $p$;
  END IF;
END $$;

-- Enable Supabase Realtime replication for team_chat_messages
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    BEGIN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.team_chat_messages;
    EXCEPTION WHEN duplicate_object THEN
      NULL;
    END;
  END IF;
END $$;
