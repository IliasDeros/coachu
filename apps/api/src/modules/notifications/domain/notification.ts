export type NotificationType = 'SESSION_BOOKED' | 'SESSION_CANCELLED'

export interface OutgoingMessage {
  userId: string
  type: NotificationType
  payload: Record<string, unknown>
}

export interface NotificationView {
  id: string
  type: NotificationType
  payload: Record<string, unknown>
  readAt: Date | null
  createdAt: Date
}

/** Channel port: in-app today; SMS and email become new adapters owned by another team. */
export interface NotificationChannel {
  send(message: OutgoingMessage): Promise<void>
}

export interface NotificationRepository {
  list(userId: string, unreadOnly: boolean): Promise<{ items: NotificationView[]; unreadCount: number }>
  markRead(userId: string, id: string, at: Date): Promise<NotificationView | null>
}
