'use server'

import { createClient } from '@/lib/supabase/server'
import { revalidatePath } from 'next/cache'
import { inviteCodeSchema } from '@/lib/validations/teams'

/**
 * 获取当前用户所属的小组信息
 *
 * @returns { data: Team } 或 { error: string }
 */
export async function getMyTeam() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { error: 'Unauthorized' }

  // RLS 自动过滤用户所属小组
  const { data: membership, error: membershipError } = await supabase
    .from('team_members')
    .select('team_id')
    .eq('user_id', user.id)
    .single()

  if (membershipError || !membership) {
    console.error('getMyTeam membership error:', membershipError)
    return { error: '未找到小组' }
  }

  const { data, error } = await supabase
    .from('teams')
    .select('*')
    .eq('id', membership.team_id)
    .single()

  if (error) return { error: '获取小组信息失败' }
  return { data }
}

/**
 * 重置当前用户小组的邀请码
 *
 * 生成新的 6 位字母数字邀请码,更新数据库
 *
 * @returns { success: true, inviteCode: string } 或 { error: string }
 */
export async function resetInviteCode() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { error: 'Unauthorized' }

  // 生成新邀请码
  const inviteCode = generateInviteCode()

  // 获取用户所属小组
  const { data: membership } = await supabase
    .from('team_members')
    .select('team_id')
    .eq('user_id', user.id)
    .single()

  if (!membership) return { error: '未找到小组' }

  // 更新邀请码 (RLS 自动验证权限)
  const { error } = await supabase
    .from('teams')
    .update({
      invite_code: inviteCode,
      updated_at: new Date().toISOString()
    })
    .eq('id', membership.team_id)

  if (error) return { error: '重置邀请码失败' }

  revalidatePath('/team')
  return { success: true, inviteCode }
}

/**
 * 通过邀请码加入小组
 *
 * 流程:
 * 1. 验证邀请码格式
 * 2. 查找邀请码对应的小组
 * 3. 删除用户当前小组成员关系 (单小组模式)
 * 4. 添加到新小组
 *
 * @param inviteCode - 6 位字母数字邀请码
 * @returns { success: true } 或 { error: string }
 */
export async function joinTeam(inviteCode: string) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { error: 'Unauthorized' }

  // 验证邀请码格式
  const validated = inviteCodeSchema.safeParse({ inviteCode: inviteCode.toUpperCase() })
  if (!validated.success) {
    return { error: validated.error.errors[0].message }
  }

  // 查找邀请码对应的小组
  const { data: team, error: teamError } = await supabase
    .from('teams')
    .select('id')
    .eq('invite_code', validated.data.inviteCode)
    .single()

  if (teamError || !team) return { error: '邀请码无效' }

  // 删除用户当前小组成员关系 (单小组模式)
  await supabase
    .from('team_members')
    .delete()
    .eq('user_id', user.id)

  // 添加到新小组 (RLS 自动验证 user_id)
  const { error: joinError } = await supabase
    .from('team_members')
    .insert({
      team_id: team.id,
      user_id: user.id
    })

  if (joinError) return { error: '加入小组失败' }

  revalidatePath('/team')
  revalidatePath('/workouts')
  return { success: true }
}

/**
 * 获取当前用户所属小组的成员列表
 *
 * 使用 profiles 表 join 查询邮箱,不使用 admin API
 *
 * @returns { data: TeamMemberWithEmail[] } 或 { error: string }
 */
export async function getTeamMembers() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { error: 'Unauthorized' }

  // 获取用户所属小组
  const { data: membership, error: membershipError } = await supabase
    .from('team_members')
    .select('team_id')
    .eq('user_id', user.id)
    .single()

  if (membershipError) {
    console.error('getTeamMembers - membership query error:', membershipError)
    console.error('getTeamMembers - user.id:', user.id)
    return { error: '查询小组失败: ' + JSON.stringify(membershipError) }
  }

  if (!membership) return { error: '未找到小组' }

  // RLS 自动过滤小组成员,join profiles 表获取邮箱
  const { data, error } = await supabase
    .from('team_members')
    .select(`
      id,
      team_id,
      user_id,
      role,
      joined_at,
      profiles(email)
    `)
    .eq('team_id', membership.team_id)
    .order('joined_at', { ascending: true })

  if (error) {
    console.error('getTeamMembers error:', error)
    return { error: '获取成员列表失败' }
  }

  // 调试：查看原始数据结构
  console.log('getTeamMembers raw data:', JSON.stringify(data, null, 2))

  // 展平 profiles 数据结构，处理 profiles 可能为 null 的情况
  const membersWithEmail = data.map(member => ({
    id: member.id,
    team_id: member.team_id,
    user_id: member.user_id,
    role: member.role,
    joined_at: member.joined_at,
    email: (member.profiles as any)?.email || 'unknown@example.com'
  }))

  console.log('getTeamMembers processed:', JSON.stringify(membersWithEmail, null, 2))

  return { data: membersWithEmail }
}

/**
 * 生成 6 位字母数字邀请码
 *
 * 使用 crypto.randomBytes 生成随机字符
 *
 * @returns 6 位大写字母数字字符串 (如 ABC123)
 */
function generateInviteCode(): string {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'
  let code = ''
  const randomBytes = crypto.getRandomValues(new Uint8Array(6))

  for (let i = 0; i < 6; i++) {
    code += chars[randomBytes[i] % chars.length]
  }

  return code
}
