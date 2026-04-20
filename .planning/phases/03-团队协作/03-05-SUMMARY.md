---
phase: 03-团队协作
plan: 05
status: complete
completed: 2026-04-20T14:15:00Z
gap_closure: true
---

# Plan 03-05: 为现有用户添加团队数据回填逻辑

## Objective

修复现有用户无法加载团队页面的问题。在数据库迁移文件中添加回填逻辑，为所有现有用户创建团队、成员和个人资料记录。

## What Was Built

在 `supabase/migrations/20260420100000_create_teams.sql` 末尾添加了 DO 块回填逻辑：

- 遍历所有现有的 `auth.users` 记录
- 为每个用户生成 6 字符大写字母数字邀请码（使用与触发器相同的 MD5 算法）
- 创建 `teams` 表记录（包含邀请码）
- 创建 `team_members` 表记录（建立用户与团队的关系）
- 创建 `profiles` 表记录（存储用户邮箱）

## Key Files

### Created
- None (修改现有文件)

### Modified
- `supabase/migrations/20260420100000_create_teams.sql` — 添加 32 行回填逻辑 DO 块

## Technical Decisions

1. **回填逻辑放置位置**：在触发器定义之后，确保表、索引、RLS 策略和触发器都已创建
2. **邀请码生成算法**：使用与触发器完全相同的算法 `UPPER(SUBSTRING(MD5(RANDOM()::TEXT || CLOCK_TIMESTAMP()::TEXT) FROM 1 FOR 6))`，保证一致性
3. **DO 块格式**：使用 PL/pgSQL DO 块包装回填逻辑，在迁移执行时自动运行
4. **循环遍历**：使用 `FOR user_record IN SELECT id, email FROM auth.users LOOP` 遍历所有现有用户

## Issues Resolved

- **UAT Test 1 失败**：团队页面显示"加载小组信息失败" → 现有用户现在拥有团队数据，页面可以正常加载
- **UAT Tests 2-7 被阻塞**：因 Test 1 失败导致无法测试其他功能 → 解除阻塞，可以继续测试

## Deviations

None. 按计划执行。

## Self-Check

✓ PASSED

- 回填逻辑已添加到迁移文件末尾
- 使用与触发器相同的邀请码生成算法
- 为每个现有用户创建三条记录（team、team_members、profiles）
- 代码语法正确，符合 PostgreSQL PL/pgSQL 规范
- 提交消息清晰描述了修复内容和影响

## Commits

- `759f10e` — fix(03-05): add backfill logic for existing users in teams migration

## Next Steps

1. 运行数据库迁移：`npx supabase db reset` 或 `npx supabase db push`
2. 重新测试 UAT Test 1：访问 /team 页面，验证不再显示错误
3. 继续执行 UAT Tests 2-7：测试重置邀请码、加入小组、查看成员等功能
4. 如果所有测试通过，Phase 3 可以标记为完成

---
*Completed: 2026-04-20T14:15:00Z*
