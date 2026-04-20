-- ============================================================================
-- 为现有用户补充团队数据
-- ============================================================================
-- 目的：为在团队功能上线前注册的用户创建 profiles、teams 和 team_members 记录
-- 阶段：03-团队协作

DO $$
DECLARE
  user_record RECORD;
  new_team_id UUID;
  new_invite_code TEXT;
BEGIN
  FOR user_record IN SELECT id, email FROM auth.users LOOP
    -- 1. 创建 profile（如果不存在）
    INSERT INTO profiles (user_id, email)
    VALUES (user_record.id, user_record.email)
    ON CONFLICT (user_id) DO NOTHING;

    -- 2. 为没有团队的用户创建团队
    IF NOT EXISTS (SELECT 1 FROM team_members WHERE user_id = user_record.id) THEN
      -- 生成 6 位邀请码
      new_invite_code := UPPER(SUBSTRING(MD5(RANDOM()::TEXT || CLOCK_TIMESTAMP()::TEXT) FROM 1 FOR 6));

      -- 创建团队
      INSERT INTO teams (invite_code)
      VALUES (new_invite_code)
      RETURNING id INTO new_team_id;

      -- 创建团队成员关系
      INSERT INTO team_members (team_id, user_id)
      VALUES (new_team_id, user_record.id);
    END IF;
  END LOOP;
END $$;
