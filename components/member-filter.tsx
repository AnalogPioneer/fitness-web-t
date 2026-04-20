'use client'

import { useRouter, useSearchParams } from 'next/navigation'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import type { TeamMemberWithEmail } from '@/lib/types/teams'

interface MemberFilterProps {
  members: TeamMemberWithEmail[]
  currentUserId: string
}

export function MemberFilter({ members, currentUserId }: MemberFilterProps) {
  const router = useRouter()
  const searchParams = useSearchParams()
  const selectedUserId = searchParams.get('userId') || ''

  function handleChange(value: string | null) {
    const userId = value || ''
    const params = new URLSearchParams(searchParams.toString())

    if (userId === '') {
      params.delete('userId')
    } else {
      params.set('userId', userId)
    }

    router.push(`/workouts?${params.toString()}`)
  }

  // 获取当前选中成员的显示文本
  const getSelectedLabel = () => {
    if (!selectedUserId) return '所有成员'
    const member = members.find(m => m.user_id === selectedUserId)
    if (!member) return '所有成员'
    return member.email + (member.user_id === currentUserId ? ' (我)' : '')
  }

  return (
    <div className="flex items-center gap-2">
      <span className="text-sm text-gray-600">查看成员:</span>
      <Select value={selectedUserId} onValueChange={handleChange}>
        <SelectTrigger className="w-[200px]">
          <SelectValue placeholder="所有成员">
            {getSelectedLabel()}
          </SelectValue>
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="">所有成员</SelectItem>
          {members.map((member) => (
            <SelectItem key={member.user_id} value={member.user_id}>
              {member.email}
              {member.user_id === currentUserId && ' (我)'}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  )
}
