'use server'

import { createClient } from '@/lib/supabase/server'
import { workoutSchema } from '@/lib/validations/workouts'
import { revalidatePath } from 'next/cache'
import type { WorkoutInput } from '@/lib/types/workouts'

/**
 * 创建训练记录 Server Action
 *
 * 流程:
 * 1. 验证用户登录状态
 * 2. 验证输入数据 (Zod)
 * 3. 插入 workout 记录
 * 4. 循环插入 exercises 和 sets
 * 5. 刷新缓存
 *
 * @param data - 训练数据 (包含 exercises 和 sets)
 * @returns { success: true, workoutId: string } 或 { error: string }
 */
export async function createWorkout(data: WorkoutInput) {
  const supabase = await createClient()

  // 1. 获取认证用户
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { error: 'Unauthorized' }

  // 2. 验证输入数据
  const validated = workoutSchema.safeParse(data)
  if (!validated.success) {
    return { error: validated.error.errors[0].message }
  }

  // 3. 插入 workout 记录
  const { data: workout, error: workoutError } = await supabase
    .from('workouts')
    .insert({
      user_id: user.id,
      date: validated.data.date.toISOString(),
      notes: validated.data.notes || null,
    })
    .select()
    .single()

  if (workoutError) return { error: '创建训练记录失败' }

  // 4. 循环插入 exercises 和 sets
  for (const [exerciseIndex, exercise] of validated.data.exercises.entries()) {
    const { data: ex, error: exError } = await supabase
      .from('exercises')
      .insert({
        workout_id: workout.id,
        name: exercise.name,
        rest_seconds: exercise.restSeconds,
        order_index: exerciseIndex,
      })
      .select()
      .single()

    if (exError) continue // 跳过失败的 exercise,继续插入其他

    // 插入该 exercise 的所有 sets
    const setsToInsert = exercise.sets.map((set, setIndex) => ({
      exercise_id: ex.id,
      reps: set.reps,
      weight: set.weight,
      order_index: setIndex,
    }))

    await supabase.from('sets').insert(setsToInsert)
  }

  // 5. 刷新缓存并返回
  revalidatePath('/workouts')
  return { success: true, workoutId: workout.id }
}

/**
 * 获取训练记录列表 Server Action
 *
 * 支持日期范围筛选和用户筛选,RLS 自动过滤可见数据 (自己 + 小组成员)
 *
 * @param filters - 可选的筛选条件 (日期范围, 用户 ID)
 * @returns { data: Workout[] } 或 { error: string }
 */
export async function getWorkouts(filters?: { startDate?: string; endDate?: string; userId?: string }) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { error: 'Unauthorized' }

  let query = supabase
    .from('workouts')
    .select(`
      *,
      profiles(email)
    `)
    .order('date', { ascending: false })

  // 应用日期筛选
  if (filters?.startDate) {
    query = query.gte('date', filters.startDate)
  }
  if (filters?.endDate) {
    query = query.lte('date', filters.endDate)
  }

  // 应用用户筛选
  if (filters?.userId) {
    query = query.eq('user_id', filters.userId)
  }

  console.log('getWorkouts filters:', filters)
  console.log('getWorkouts current user:', user.id)

  const { data, error } = await query

  if (error) {
    console.error('getWorkouts error:', error)
    return { error: '获取训练记录失败' }
  }

  console.log('getWorkouts raw data count:', data.length)
  console.log('getWorkouts raw data:', JSON.stringify(data, null, 2))

  // 展平 profiles 数据结构，处理 profiles 可能为 null 的情况
  const workoutsWithEmail = data.map(workout => ({
    ...workout,
    user_email: workout.profiles?.email || 'unknown@example.com',
    profiles: undefined
  }))

  return { data: workoutsWithEmail }
}

/**
 * 获取单个训练记录详情 Server Action
 *
 * 使用嵌套查询一次性获取 workout + exercises + sets
 *
 * @param workoutId - 训练记录 ID
 * @returns { data: WorkoutWithDetails } 或 { error: string }
 */
export async function getWorkout(workoutId: string) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { error: 'Unauthorized' }

  const { data, error } = await supabase
    .from('workouts')
    .select(`
      *,
      exercises (
        *,
        sets (*)
      )
    `)
    .eq('id', workoutId)
    .single()

  if (error) return { error: '获取训练详情失败' }
  return { data }
}

/**
 * 更新训练记录 Server Action
 *
 * 策略: 删除旧的 exercises 和 sets,重新插入新数据
 * (简化实现,避免复杂的 diff 逻辑)
 *
 * @param workoutId - 训练记录 ID
 * @param data - 新的训练数据
 * @returns { success: true } 或 { error: string }
 */
export async function updateWorkout(workoutId: string, data: WorkoutInput) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { error: 'Unauthorized' }

  // 验证输入
  const validated = workoutSchema.safeParse(data)
  if (!validated.success) {
    return { error: validated.error.errors[0].message }
  }

  // 1. 更新 workout 基本信息
  const { error: updateError } = await supabase
    .from('workouts')
    .update({
      date: validated.data.date.toISOString(),
      notes: validated.data.notes || null,
      updated_at: new Date().toISOString(),
    })
    .eq('id', workoutId)

  if (updateError) return { error: '更新训练记录失败' }

  // 2. 删除旧的 exercises (CASCADE 会自动删除 sets)
  await supabase.from('exercises').delete().eq('workout_id', workoutId)

  // 3. 重新插入 exercises 和 sets (复用 createWorkout 的逻辑)
  for (const [exerciseIndex, exercise] of validated.data.exercises.entries()) {
    const { data: ex, error: exError } = await supabase
      .from('exercises')
      .insert({
        workout_id: workoutId,
        name: exercise.name,
        rest_seconds: exercise.restSeconds,
        order_index: exerciseIndex,
      })
      .select()
      .single()

    if (exError) continue

    const setsToInsert = exercise.sets.map((set, setIndex) => ({
      exercise_id: ex.id,
      reps: set.reps,
      weight: set.weight,
      order_index: setIndex,
    }))

    await supabase.from('sets').insert(setsToInsert)
  }

  revalidatePath('/workouts')
  revalidatePath(`/workouts/${workoutId}`)
  return { success: true }
}

/**
 * 删除训练记录 Server Action
 *
 * CASCADE 自动删除关联的 exercises 和 sets
 *
 * @param workoutId - 训练记录 ID
 * @returns { success: true } 或 { error: string }
 */
export async function deleteWorkout(workoutId: string) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { error: 'Unauthorized' }

  const { error } = await supabase
    .from('workouts')
    .delete()
    .eq('id', workoutId)

  if (error) return { error: '删除训练记录失败' }

  revalidatePath('/workouts')
  return { success: true }
}
