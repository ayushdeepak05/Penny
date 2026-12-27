-- Penny — Collaborative Group Savings Platform
-- Complete PostgreSQL Schema, Constraints, Indexes, and RLS Policies
-- Compatible with PostgreSQL 15+ and Supabase PostgreSQL.

CREATE TABLE IF NOT EXISTS users (
  id SERIAL PRIMARY KEY,
  uid TEXT NOT NULL UNIQUE,
  username TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT,
  avatar TEXT NOT NULL DEFAULT 'mint',
  notification_prefs JSONB NOT NULL DEFAULT '{
    "memberJoined": true,
    "newContribution": true,
    "milestones": true,
    "weeklyReminder": true,
    "deadlineAlerts": true,
    "targetChanges": true
  }'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS password_resets (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE,
  expires_at TIMESTAMPTZ NOT NULL,
  used_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS password_resets_user_idx ON password_resets(user_id);

CREATE TABLE IF NOT EXISTS groups (
  id SERIAL PRIMARY KEY,
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  creator_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  invitation_code TEXT NOT NULL UNIQUE,
  cover_image TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS groups_creator_idx ON groups(creator_id);

CREATE TABLE IF NOT EXISTS goals (
  id SERIAL PRIMARY KEY,
  group_id INTEGER NOT NULL UNIQUE REFERENCES groups(id) ON DELETE CASCADE,
  target_amount INTEGER NOT NULL CHECK (target_amount > 0),
  deadline TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'Travel' CHECK (category IN ('Travel','Gadgets','Education','Events','Gifts','Other')),
  contribution_type TEXT NOT NULL DEFAULT 'Equal' CHECK (contribution_type IN ('Equal','Custom')),
  frequency TEXT NOT NULL DEFAULT 'Weekly' CHECK (frequency IN ('Daily','Weekly','Monthly','Flexible')),
  expected_members INTEGER NOT NULL DEFAULT 2 CHECK (expected_members >= 1),
  status TEXT NOT NULL DEFAULT 'Active' CHECK (status IN ('Active','Completed','Archived')),
  is_personal BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS goals_status_idx ON goals(status);

CREATE TABLE IF NOT EXISTS group_members (
  id SERIAL PRIMARY KEY,
  group_id INTEGER NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role TEXT NOT NULL DEFAULT 'member' CHECK (role IN ('owner','admin','member')),
  individual_target INTEGER NOT NULL DEFAULT 0 CHECK (individual_target >= 0),
  joined_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (group_id, user_id)
);
CREATE INDEX IF NOT EXISTS group_members_user_idx ON group_members(user_id);

CREATE TABLE IF NOT EXISTS group_invitations (
  id SERIAL PRIMARY KEY,
  group_id INTEGER NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
  invited_email TEXT NOT NULL,
  invited_by_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','accepted')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS group_invitations_group_idx ON group_invitations(group_id);

CREATE TABLE IF NOT EXISTS contributions (
  id SERIAL PRIMARY KEY,
  group_id INTEGER NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  amount INTEGER NOT NULL CHECK (amount > 0),
  description TEXT NOT NULL DEFAULT '',
  recorded_date TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'recorded' CHECK (status IN ('recorded','verified','cancelled')),
  payment_ref TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS contributions_group_idx ON contributions(group_id);
CREATE INDEX IF NOT EXISTS contributions_user_idx ON contributions(user_id);
CREATE INDEX IF NOT EXISTS contributions_date_idx ON contributions(recorded_date);

CREATE TABLE IF NOT EXISTS notifications (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  group_id INTEGER REFERENCES groups(id) ON DELETE SET NULL,
  type TEXT NOT NULL DEFAULT 'info',
  message TEXT NOT NULL,
  read_status BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS notifications_user_idx ON notifications(user_id);

CREATE TABLE IF NOT EXISTS activity_logs (
  id SERIAL PRIMARY KEY,
  group_id INTEGER NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
  user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  action TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS activity_logs_group_idx ON activity_logs(group_id);

-- Optional Supabase Row Level Security (RLS) policies
-- (When using Express + Cloud SQL, equivalent checks run server-side per route.)
-- ALTER TABLE users ENABLE ROW LEVEL SECURITY;
-- ALTER TABLE groups ENABLE ROW LEVEL SECURITY;
-- ALTER TABLE goals ENABLE ROW LEVEL SECURITY;
-- ALTER TABLE group_members ENABLE ROW LEVEL SECURITY;
-- ALTER TABLE contributions ENABLE ROW LEVEL SECURITY;
-- ALTER TABLE notifications ENABLE ROW LEVEL SECURITY;
-- ALTER TABLE activity_logs ENABLE ROW LEVEL SECURITY;
--
-- Example membership policy:
-- CREATE POLICY "Members can view their groups"
--   ON groups FOR SELECT
--   USING (EXISTS (
--     SELECT 1 FROM group_members gm
--     JOIN users u ON u.id = gm.user_id
--     WHERE gm.group_id = groups.id AND u.uid = auth.uid()::text
--   ));
--
-- CREATE POLICY "Members can record own contributions"
--   ON contributions FOR INSERT
--   WITH CHECK (EXISTS (
--     SELECT 1 FROM users u WHERE u.id = contributions.user_id AND u.uid = auth.uid()::text
--   ) AND EXISTS (
--     SELECT 1 FROM group_members gm WHERE gm.group_id = contributions.group_id AND gm.user_id = contributions.user_id
--   ));
