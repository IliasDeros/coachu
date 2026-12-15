import type { Db } from '../../../platform/db'
import type { NotificationRepository, NotificationView } from '../domain/notification'

type Row = { id: string; type: 'SESSION_BOOKED' | 'SESSION_CANCELLED'; payload: unknown; readAt: Date | null; createdAt: Date }
const toView = (r: Row): NotificationView => ({ id: r.id, type: r.type, payload: r.payload as Record<string, unknown>, readAt: r.readAt, createdAt: r.createdAt })

export class PrismaNotificationRepository implements NotificationRepository {
  constructor(private db: Db) {}

  async list(userId: string, unreadOnly: boolean) {
    const [rows, unreadCount] = await Promise.all([
      this.db.notification.findMany({ where: { userId, ...(unreadOnly ? { readAt: null } : {}) }, orderBy: { createdAt: 'desc' } }),
      this.db.notification.count({ where: { userId, readAt: null } }),
    ])
    return { items: rows.map(toView), unreadCount }
  }

  async markRead(userId: string, id: string, at: Date) {
    const row = await this.db.notification.findFirst({ where: { id, userId } })
    if (!row) return null
    if (row.readAt) return toView(row) // idempotent
    return toView(await this.db.notification.update({ where: { id }, data: { readAt: at } }))
  }
}
