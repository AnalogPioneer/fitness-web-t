-- Migration: Create teams, team_members, and profiles tables with RLS policies
-- Purpose: Enable team collaboration with invite codes and member management
-- Phase: 03-团队协作, Plan: 01

-- ============================================================================
-- TABLE DEFINITIONS
-- ============================================================================

-- Teams table: Training groups with unique invite codes
CREATE TABLE teams (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  invite_code TEXT UNIQUE NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Team members table: Many-to-many relationship between users and teams
CREATE TABLE team_members (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  team_id UUID NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role TEXT DEFAULT 'member',
  joined_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(team_id, user_id)
);

-- Profiles table: Store user email to avoid admin API usage
CREATE TABLE profiles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE UNIQUE,
  email TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================================
-- INDEXES FOR QUERY OPTIMIZATION
-- ============================================================================

-- Optimize queries for user's teams
CREATE INDEX idx_team_members_user ON team_members(user_id);

-- Optimize queries for team member lists
CREATE INDEX idx_team_members_team ON team_members(team_id);

-- Optimize invite code lookups
CREATE UNIQUE INDEX idx_teams_invite_code ON teams(invite_code);

-- Optimize profile lookups by user_id
CREATE INDEX idx_profiles_user ON profiles(user_id);

-- ============================================================================
-- ROW LEVEL SECURITY (RLS) POLICIES
-- ============================================================================

-- Enable RLS on all tables to enforce team data isolation
ALTER TABLE teams ENABLE ROW LEVEL SECURITY;
ALTER TABLE team_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;

-- Teams: Users can view teams they belong to
CREATE POLICY "Users can view own team"
  ON teams FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM team_members
      WHERE team_members.team_id = teams.id
      AND team_members.user_id = auth.uid()
    )
  );

-- Teams: Users can update their own team's invite code
CREATE POLICY "Users can update own team"
  ON teams FOR UPDATE
  USING (
    EXISTS (
      SELECT 1 FROM team_members
      WHERE team_members.team_id = teams.id
      AND team_members.user_id = auth.uid()
    )
  );

-- Team members: Users can view members of their teams
CREATE POLICY "Users can view team members"
  ON team_members FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM team_members tm
      WHERE tm.team_id = team_members.team_id
      AND tm.user_id = auth.uid()
    )
  );

-- Team members: Users can join teams
CREATE POLICY "Users can join teams"
  ON team_members FOR INSERT
  WITH CHECK (auth.uid() = user_id);

-- Profiles: Users can view their own profile and team members' profiles
CREATE POLICY "Users can view team member profiles"
  ON profiles FOR SELECT
  USING (
    auth.uid() = user_id OR
    EXISTS (
      SELECT 1 FROM team_members tm1
      JOIN team_members tm2 ON tm1.team_id = tm2.team_id
      WHERE tm1.user_id = auth.uid()
      AND tm2.user_id = profiles.user_id
    )
  );

-- ============================================================================
-- TRIGGERS AND FUNCTIONS
-- ============================================================================

-- Function: Auto-create team and profile for new users
CREATE OR REPLACE FUNCTION auto_create_team_and_profile_for_new_user()
RETURNS TRIGGER AS $$
DECLARE
  new_team_id UUID;
  new_invite_code TEXT;
BEGIN
  -- Generate 6-character alphanumeric invite code
  new_invite_code := UPPER(SUBSTRING(MD5(RANDOM()::TEXT || CLOCK_TIMESTAMP()::TEXT) FROM 1 FOR 6));

  -- Create new team with generated invite code
  INSERT INTO teams (invite_code)
  VALUES (new_invite_code)
  RETURNING id INTO new_team_id;

  -- Add user to the new team
  INSERT INTO team_members (team_id, user_id)
  VALUES (new_team_id, NEW.id);

  -- Create profile with user email
  INSERT INTO profiles (user_id, email)
  VALUES (NEW.id, NEW.email);

  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Trigger: Execute auto-create function after user registration
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION auto_create_team_and_profile_for_new_user();

-- ============================================================================
-- BACKFILL FOR EXISTING USERS
-- ============================================================================
-- Purpose: Create team, team_members, and profiles records for users who
-- registered before this migration ran (trigger only fires for new users)

DO $$
DECLARE
  user_record RECORD;
  new_team_id UUID;
  new_invite_code TEXT;
BEGIN
  FOR user_record IN SELECT id, email FROM auth.users LOOP
    -- Generate 6-character alphanumeric invite code (same algorithm as trigger)
    new_invite_code := UPPER(SUBSTRING(MD5(RANDOM()::TEXT || CLOCK_TIMESTAMP()::TEXT) FROM 1 FOR 6));

    -- Create team with generated invite code
    INSERT INTO teams (invite_code)
    VALUES (new_invite_code)
    RETURNING id INTO new_team_id;

    -- Create team membership
    INSERT INTO team_members (team_id, user_id)
    VALUES (new_team_id, user_record.id);

    -- Create profile with user email
    INSERT INTO profiles (user_id, email)
    VALUES (user_record.id, user_record.email);
  END LOOP;
END $$;
