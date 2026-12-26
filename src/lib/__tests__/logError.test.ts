import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Prisma } from '@prisma/client'
import { logError } from '../logError'

describe('logError', () => {
  const consoleError = vi.spyOn(console, 'error')

  beforeEach(() => {
    consoleError.mockReset()
    consoleError.mockImplementation(() => {})
  })

  afterEach(() => {
    consoleError.mockReset()
  })

  it('omits the message and stack of a Prisma validation error', () => {
    const error = new Prisma.PrismaClientValidationError(
      'Invalid invocation: { data: { title: "TITLE_MARKER" } }',
      { clientVersion: 'test' }
    )

    logError('Failed:', error)

    expect(consoleError.mock.calls).toEqual([
      ['Failed:', { name: 'PrismaClientValidationError' }],
    ])
  })

  it('omits the message and stack of a JSON parse error', () => {
    logError('Failed:', new SyntaxError('Unexpected token, "CONTENT_MARKER" is not valid JSON'))

    expect(consoleError.mock.calls).toEqual([['Failed:', { name: 'SyntaxError' }]])
  })

  it('keeps the code and stack of a known Prisma request error', () => {
    const error = new Prisma.PrismaClientKnownRequestError('Foreign key constraint violated', {
      code: 'P2003',
      clientVersion: 'test',
    })

    logError('Failed:', error)

    expect(consoleError).toHaveBeenCalledWith(
      'Failed:',
      { name: 'PrismaClientKnownRequestError', code: 'P2003' },
      error.stack
    )
  })

  it('does not log the value of a thrown non-error', () => {
    logError('Failed:', 'CONTENT_MARKER')

    expect(consoleError.mock.calls).toEqual([['Failed:', { name: 'string' }]])
  })
})
