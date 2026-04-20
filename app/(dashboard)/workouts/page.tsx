import { getWorkouts } from '@/lib/actions/workouts'
import { getTeamMembers } from '@/lib/actions/teams'
import { WorkoutCard } from '@/components/workout-card'
import { MemberFilter } from '@/components/member-filter'
import Link from 'next/link'
import { Button } from '@/components/ui/button'
import { Plus } from 'lucide-react'
import { createClient } from '@/lib/supabase/server'

interface WorkoutsPageProps {
  searchParams: Promise<{
    startDate?: string
    endDate?: string
    userId?: string
  }>
}

export default async function WorkoutsPage({
  searchParams,
}: WorkoutsPageProps) {
  // 获取当前用户
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  if (!user) {
    return <div className="container py-8">未登录</div>
  }

  // Next.js 15+ searchParams 是 Promise
  const params = await searchParams

  // 获取训练记录 (支持 userId 筛选)
  const result = await getWorkouts({
    startDate: params.startDate,
    endDate: params.endDate,
    userId: params.userId,
  })

  // 获取小组成员 (用于筛选器)
  const membersResult = await getTeamMembers()

  if ('error' in result) {
    return (
      <div className="container py-8">
        <p className="text-red-500">{result.error}</p>
      </div>
    )
  }

  const workouts = result.data
  const members = 'error' in membersResult ? [] : membersResult.data

  return (
    <div className="container max-w-4xl py-8">
      <div className="flex items-center justify-between mb-8">
        <div>
          <h1 className="text-3xl font-bold">训练历史</h1>
          <p className="text-gray-600 mt-2">
            共 {workouts.length} 次训练
          </p>
        </div>

        <Button asChild>
          <Link href="/workouts/new">
            <Plus className="h-4 w-4 mr-2" />
            记录训练
          </Link>
        </Button>
      </div>

      {/* 成员筛选器 */}
      {members.length > 1 && (
        <div className="mb-6">
          <MemberFilter members={members} currentUserId={user.id} />
        </div>
      )}

      {/* TODO: 日期筛选器 - v1 暂时省略,v2 添加 */}

      {workouts.length === 0 ? (
        <div className="text-center py-12 border rounded-lg bg-gray-50">
          <p className="text-gray-600 mb-4">还没有训练记录</p>
          <Button asChild>
            <Link href="/workouts/new">开始记录第一次训练</Link>
          </Button>
        </div>
      ) : (
        <div className="space-y-4">
          {workouts.map((workout) => (
            <WorkoutCard key={workout.id} workout={workout} showUser={!params.userId} />
          ))}
        </div>
      )}
    </div>
  )
}
