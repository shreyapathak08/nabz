import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Ban, Check, DoorOpen, LogIn, RotateCcw } from 'lucide-react'
import { useToast } from '../../components/Toast'
import { Button, cn } from '../../components/ui'
import { ApiError, api, type AppointmentStatus, type QueueItem } from '../../lib/api'

interface Action {
  to: AppointmentStatus
  label: string
  icon: React.ReactNode
  variant: 'primary' | 'secondary' | 'outline' | 'danger' | 'clay'
}

/** The next sensible step for each status, so front desk usually needs one tap. */
export function actionsFor(status: AppointmentStatus): { primary?: Action; secondary: Action[] } {
  switch (status) {
    case 'BOOKED':
      return {
        primary: { to: 'CHECKED_IN', label: 'Check in', icon: <LogIn className="size-4" />, variant: 'primary' },
        secondary: [{ to: 'NO_SHOW', label: 'No-show', icon: <Ban className="size-4" />, variant: 'outline' }],
      }
    case 'CHECKED_IN':
      return {
        primary: { to: 'IN_CONSULTATION', label: 'Call in', icon: <DoorOpen className="size-4" />, variant: 'clay' },
        secondary: [{ to: 'NO_SHOW', label: 'No-show', icon: <Ban className="size-4" />, variant: 'outline' }],
      }
    case 'IN_CONSULTATION':
      return {
        primary: { to: 'DONE', label: 'Done', icon: <Check className="size-4" />, variant: 'primary' },
        secondary: [{ to: 'CHECKED_IN', label: 'Back to waiting', icon: <RotateCcw className="size-4" />, variant: 'outline' }],
      }
    case 'NO_SHOW':
      return { secondary: [{ to: 'CHECKED_IN', label: 'Arrived late', icon: <LogIn className="size-4" />, variant: 'outline' }] }
    case 'DONE':
      return { secondary: [{ to: 'IN_CONSULTATION', label: 'Reopen', icon: <RotateCcw className="size-4" />, variant: 'outline' }] }
    default:
      return { secondary: [] }
  }
}

export function useSetStatus() {
  const qc = useQueryClient()
  const toast = useToast()
  return useMutation({
    mutationFn: ({ id, to }: { id: number; to: AppointmentStatus }) => api.setStatus(id, to),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['queue'] })
      qc.invalidateQueries({ queryKey: ['appointment'] })
    },
    onError: (e) => toast(e instanceof ApiError ? e.message : 'Could not update status', 'error'),
  })
}

export function StatusActions({ item, compact, className }: { item: QueueItem; compact?: boolean; className?: string }) {
  const { primary, secondary } = actionsFor(item.status)
  const set = useSetStatus()
  const busy = set.isPending && set.variables?.id === item.id

  if (compact) {
    if (!primary) return null
    return (
      <Button
        size="sm"
        variant={primary.variant}
        icon={primary.icon}
        loading={busy}
        onClick={(e) => {
          e.stopPropagation()
          set.mutate({ id: item.id, to: primary.to })
        }}
        className={cn('shrink-0', className)}
      >
        {primary.label}
      </Button>
    )
  }

  return (
    <div className={cn('flex flex-wrap gap-2', className)}>
      {primary && (
        <Button variant={primary.variant} icon={primary.icon} loading={busy && set.variables?.to === primary.to} onClick={() => set.mutate({ id: item.id, to: primary.to })}>
          {primary.label}
        </Button>
      )}
      {secondary.map((a) => (
        <Button key={a.to} variant={a.variant} icon={a.icon} loading={busy && set.variables?.to === a.to} onClick={() => set.mutate({ id: item.id, to: a.to })}>
          {a.label}
        </Button>
      ))}
    </div>
  )
}
