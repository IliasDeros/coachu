export function browserZone(): string {
  return Intl.DateTimeFormat().resolvedOptions().timeZone
}

export function allZones(): string[] {
  return (Intl as unknown as { supportedValuesOf: (k: string) => string[] }).supportedValuesOf('timeZone')
}

export function cityOf(zone: string): string {
  return zone.split('/').pop()!.replace(/_/g, ' ')
}
