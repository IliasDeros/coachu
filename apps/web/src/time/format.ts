import { format } from 'date-fns'
import { tz } from '@date-fns/tz'

/** Dates are dd-MM-yyyy and times 24h, always in the viewer's zone. */
export const formatDate = (iso: string, zone: string) => format(new Date(iso), 'dd-MM-yyyy', { in: tz(zone) })
export const formatTime = (iso: string, zone: string) => format(new Date(iso), 'HH:mm', { in: tz(zone) })
export const formatDateTime = (iso: string, zone: string) => `${formatDate(iso, zone)} ${formatTime(iso, zone)}`
export const formatRange = (startIso: string, endIso: string, zone: string) => `${formatTime(startIso, zone)}–${formatTime(endIso, zone)}`
export const formatLongDay = (iso: string, zone: string) => format(new Date(iso), 'EEEE, dd-MM-yyyy', { in: tz(zone) })
