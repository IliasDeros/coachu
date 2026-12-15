import * as DialogPrimitive from '@radix-ui/react-dialog'
import * as AlertPrimitive from '@radix-ui/react-alert-dialog'
import * as React from 'react'
import { cn } from '@/lib/utils'
import { buttonVariantsFor } from './dialogButtons'

const overlay = 'fixed inset-0 z-40 bg-black/40'
const content = 'fixed left-1/2 top-1/2 z-50 w-[92vw] max-w-md -translate-x-1/2 -translate-y-1/2 rounded-lg bg-white p-5 shadow-xl max-h-[90vh] overflow-y-auto'

export const Dialog = DialogPrimitive.Root
export const DialogTrigger = DialogPrimitive.Trigger
export const DialogClose = DialogPrimitive.Close
export function DialogContent({ className, children, ...p }: React.ComponentProps<typeof DialogPrimitive.Content>) {
  return (
    <DialogPrimitive.Portal>
      <DialogPrimitive.Overlay className={overlay} />
      <DialogPrimitive.Content className={cn(content, className)} {...p}>
        {children}
      </DialogPrimitive.Content>
    </DialogPrimitive.Portal>
  )
}
export const DialogTitle = ({ className, ...p }: React.ComponentProps<typeof DialogPrimitive.Title>) => (
  <DialogPrimitive.Title className={cn('text-lg font-semibold', className)} {...p} />
)
export const DialogDescription = ({ className, ...p }: React.ComponentProps<typeof DialogPrimitive.Description>) => (
  <DialogPrimitive.Description className={cn('mt-1 text-sm text-muted-foreground', className)} {...p} />
)

export const AlertDialog = AlertPrimitive.Root
export const AlertDialogTrigger = AlertPrimitive.Trigger
export function AlertDialogContent({ className, children, ...p }: React.ComponentProps<typeof AlertPrimitive.Content>) {
  return (
    <AlertPrimitive.Portal>
      <AlertPrimitive.Overlay className={overlay} />
      <AlertPrimitive.Content className={cn(content, className)} {...p}>
        {children}
      </AlertPrimitive.Content>
    </AlertPrimitive.Portal>
  )
}
export const AlertDialogTitle = ({ className, ...p }: React.ComponentProps<typeof AlertPrimitive.Title>) => (
  <AlertPrimitive.Title className={cn('text-lg font-semibold', className)} {...p} />
)
export const AlertDialogDescription = ({ className, ...p }: React.ComponentProps<typeof AlertPrimitive.Description>) => (
  <AlertPrimitive.Description className={cn('mt-1 text-sm text-muted-foreground', className)} {...p} />
)
export const AlertDialogCancel = ({ className, ...p }: React.ComponentProps<typeof AlertPrimitive.Cancel>) => (
  <AlertPrimitive.Cancel className={cn(buttonVariantsFor('outline'), className)} {...p} />
)
export const AlertDialogAction = ({ className, ...p }: React.ComponentProps<typeof AlertPrimitive.Action>) => (
  <AlertPrimitive.Action className={cn(buttonVariantsFor('destructive'), className)} {...p} />
)
