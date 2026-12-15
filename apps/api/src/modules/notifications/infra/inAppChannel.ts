import type { Db } from '../../../platform/db'
import type { NotificationChannel, OutgoingMessage } from '../domain/notification'

export class InAppChannel implements NotificationChannel {
  constructor(private db: Db) {}
  async send(message: OutgoingMessage) {
    await this.db.notification.create({
      data: { userId: message.userId, type: message.type, payload: message.payload as object },
    })
  }
}
