import { describe, expect, it } from 'vitest'
import { messageForError } from './errors'
import { strings } from './strings'

describe('messageForError', () => {
  it('maps every known code to its message', () => {
    const { generic: _g, ...known } = strings.errors
    for (const [code, text] of Object.entries(known)) expect(messageForError({ code })).toBe(text)
  })
  it('falls back to a generic message with the detail', () => {
    expect(messageForError({ code: 'WHO_KNOWS', detail: 'boom' })).toBe('Something went wrong. boom')
    expect(messageForError(null)).toBe('Something went wrong.')
  })
})
