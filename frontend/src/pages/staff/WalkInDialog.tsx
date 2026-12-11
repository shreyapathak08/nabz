import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { UserPlus } from 'lucide-react'
import { useEffect, useState, type FormEvent } from 'react'
import { useToast } from '../../components/Toast'
import { Button, Dialog, Field, Input, Notice, Segmented, Textarea, cn } from '../../components/ui'
import { ApiError, api, type QueueItem } from '../../lib/api'
import { formatTime, isValidPhone, normalisePhone } from '../../lib/format'

type Gender = 'Female' | 'Male' | 'Other'

/** Fits a walk-in into the current slot if free, else the next free one today. */
export function WalkInDialog({
  open,
  onClose,
  defaultDoctorId,
  onAdded,
}: {
  open: boolean
  onClose: () => void
  defaultDoctorId?: number
  onAdded: (item: QueueItem) => void
}) {
  const toast = useToast()
  const qc = useQueryClient()
  const doctors = useQuery({ queryKey: ['staff-doctors'], queryFn: api.staffDoctors, enabled: open })
  const [doctorId, setDoctorId] = useState<number | undefined>(defaultDoctorId)
  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')
  const [age, setAge] = useState('')
  const [gender, setGender] = useState<Gender>()
  const [reason, setReason] = useState('')
  const [errors, setErrors] = useState<Record<string, string>>({})

  useEffect(() => {
    if (open) {
      setDoctorId(defaultDoctorId ?? doctors.data?.[0]?.id)
      setName('')
      setPhone('')
      setAge('')
      setGender(undefined)
      setReason('')
      setErrors({})
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])

  useEffect(() => {
    if (open && !doctorId && doctors.data?.length) setDoctorId(doctors.data[0].id)
  }, [open, doctorId, doctors.data])

  const add = useMutation({
    mutationFn: () =>
      api.walkIn(doctorId!, {
        name: name.trim(),
        phone: normalisePhone(phone),
        age: age ? Number(age) : undefined,
        gender,
        reason: reason.trim(),
      }),
    onSuccess: (item) => {
      qc.invalidateQueries({ queryKey: ['queue'] })
      toast(`Walk-in added: token #${item.tokenNo} at ${formatTime(item.slotStart)}`, 'success')
      onAdded(item)
      onClose()
    },
  })

  function submit(e: FormEvent) {
    e.preventDefault()
    const errs: Record<string, string> = {}
    if (!doctorId) errs.doctor = 'Choose a doctor'
    if (name.trim().length < 2) errs.name = 'Enter the patient’s name'
    if (!isValidPhone(phone)) errs.phone = 'Enter a valid 10-digit mobile number'
    if (age && (Number(age) > 120 || Number(age) < 0)) errs.age = '0–120'
    if (reason.trim().length < 3) errs.reason = 'Add a short reason for the visit'
    setErrors(errs)
    if (Object.keys(errs).length === 0) add.mutate()
  }

  return (
    <Dialog open={open} onClose={onClose} title="Add walk-in" wide>
      <form onSubmit={submit} className="space-y-4" noValidate>
        <div className="space-y-1.5">
          <span id="walkin-doctor" className="block text-sm font-semibold">
            Doctor
          </span>
          <div role="radiogroup" aria-labelledby="walkin-doctor" className="grid gap-2 sm:grid-cols-3">
            {doctors.data?.map((d) => (
              <button
                key={d.id}
                type="button"
                role="radio"
                aria-checked={d.id === doctorId}
                onClick={() => setDoctorId(d.id)}
                className={cn(
                  'rounded-xl border px-3 py-2.5 text-left transition-colors',
                  d.id === doctorId ? 'border-sage-700 bg-sage-700 text-white' : 'border-line bg-white hover:bg-sage-50',
                )}
              >
                <span className="block truncate text-sm font-semibold">{d.name}</span>
                <span className={cn('block text-xs', d.id === doctorId ? 'text-sage-100' : 'text-stone')}>{d.speciality}</span>
              </button>
            ))}
          </div>
          {errors.doctor && <p className="text-[13px] font-medium text-urgent">{errors.doctor}</p>}
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Name" error={errors.name}>
            {(id, d) => <Input id={id} aria-describedby={d} invalid={!!errors.name} value={name} onChange={(e) => setName(e.target.value)} />}
          </Field>
          <Field label="Mobile" error={errors.phone}>
            {(id, d) => (
              <Input
                id={id}
                aria-describedby={d}
                invalid={!!errors.phone}
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                inputMode="numeric"
                placeholder="10 digits"
              />
            )}
          </Field>
        </div>
        <div className="grid grid-cols-[96px_1fr] gap-3">
          <Field label="Age" error={errors.age}>
            {(id, d) => (
              <Input
                id={id}
                aria-describedby={d}
                invalid={!!errors.age}
                value={age}
                onChange={(e) => setAge(e.target.value.replace(/\D/g, '').slice(0, 3))}
                inputMode="numeric"
              />
            )}
          </Field>
          <div className="space-y-1.5">
            <span id="walkin-gender" className="block text-sm font-semibold">
              Gender
            </span>
            <Segmented<Gender>
              labelledBy="walkin-gender"
              value={gender}
              onChange={setGender}
              options={[
                { value: 'Female', label: 'Female' },
                { value: 'Male', label: 'Male' },
                { value: 'Other', label: 'Other' },
              ]}
            />
          </div>
        </div>
        <Field label="Reason for visit" error={errors.reason}>
          {(id, d) => (
            <Textarea
              id={id}
              aria-describedby={d}
              invalid={!!errors.reason}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              rows={3}
              placeholder="What the patient told you, in their words"
            />
          )}
        </Field>
        {add.isError && <Notice tone="error">{add.error instanceof ApiError ? add.error.message : 'Could not add walk-in'}</Notice>}
        <Button type="submit" size="lg" block loading={add.isPending} icon={<UserPlus className="size-5" />}>
          Add to queue
        </Button>
      </form>
    </Dialog>
  )
}
