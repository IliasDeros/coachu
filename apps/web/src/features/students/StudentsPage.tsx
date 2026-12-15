import { useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { useListStudents, useReactivateStudent, useRegisterStudent, useSuspendStudent } from '@/api/generated/endpoints/enrollment/enrollment'
import { Alert } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Table, TD, TH, THead, TR } from '@/components/ui/table'
import { messageForError } from '@/messages/errors'
import { text2 } from '@/messages/strings'

function RegisterStudentDialog({ onClose }: { onClose: () => void }) {
  const queryClient = useQueryClient()
  const [form, setForm] = useState({ name: '', email: '', timezone: '' })
  const [error, setError] = useState<string | null>(null)
  const register = useRegisterStudent({
    mutation: {
      onSuccess: () => { toast.success(text2.students.registered); void queryClient.invalidateQueries(); onClose() },
      onError: (e) => setError((e as { code?: string }).code === 'EMAIL_TAKEN' ? 'A user with this email already exists.' : messageForError(e)),
    },
  })
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogTitle>{text2.students.register}</DialogTitle>
        <DialogDescription>{text2.students.emailNote}</DialogDescription>
        <form
          className="mt-4 space-y-3"
          onSubmit={(e) => { e.preventDefault(); setError(null); register.mutate({ data: { name: form.name, email: form.email, ...(form.timezone ? { timezone: form.timezone } : {}) } }) }}
        >
          <div className="space-y-1"><Label htmlFor="n">{text2.students.name}</Label><Input id="n" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></div>
          <div className="space-y-1"><Label htmlFor="e">{text2.students.email}</Label><Input id="e" type="email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></div>
          <div className="space-y-1"><Label htmlFor="z">{text2.students.zone}</Label><Input id="z" placeholder="America/Toronto" value={form.timezone} onChange={(e) => setForm({ ...form, timezone: e.target.value })} /></div>
          {error && <Alert tone="error">{error}</Alert>}
          <div className="flex justify-end gap-2"><Button type="button" variant="outline" onClick={onClose}>Cancel</Button><Button type="submit" disabled={register.isPending}>{text2.students.register}</Button></div>
        </form>
      </DialogContent>
    </Dialog>
  )
}

export function StudentsPage() {
  const queryClient = useQueryClient()
  const [open, setOpen] = useState(false)
  const { data } = useListStudents()
  const done = { mutation: { onSuccess: () => queryClient.invalidateQueries() } }
  const suspend = useSuspendStudent(done)
  const reactivate = useReactivateStudent(done)
  return (
    <div className="space-y-4">
      <div className="flex justify-end"><Button onClick={() => setOpen(true)}>{text2.students.register}</Button></div>
      <Table>
        <THead><TR><TH>{text2.students.name}</TH><TH>{text2.students.email}</TH><TH>{text2.students.status}</TH><TH /></TR></THead>
        <tbody>
          {data?.map((s) => (
            <TR key={s.id}>
              <TD>{s.name}</TD>
              <TD>{s.email}</TD>
              <TD><Badge tone={s.status === 'ACTIVE' ? 'good' : 'bad'}>{s.status === 'ACTIVE' ? 'Active' : 'Suspended'}</Badge></TD>
              <TD className="text-right">
                {s.status === 'ACTIVE'
                  ? <Button size="sm" variant="outline" onClick={() => suspend.mutate({ id: s.id })}>{text2.students.suspend}</Button>
                  : <Button size="sm" onClick={() => reactivate.mutate({ id: s.id })}>{text2.students.reactivate}</Button>}
              </TD>
            </TR>
          ))}
        </tbody>
      </Table>
      {open && <RegisterStudentDialog onClose={() => setOpen(false)} />}
    </div>
  )
}
