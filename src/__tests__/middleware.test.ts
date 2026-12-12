import { describe, it, expect } from 'vitest'
import { NextRequest } from 'next/server'
import { middleware } from '../middleware'

function req(method: string, headers: Record<string, string> = {}) {
  return new NextRequest('http://openkeep:9847/api/import', {
    method,
    headers: { host: 'openkeep:9847', ...headers },
    body: method === 'GET' || method === 'DELETE' ? undefined : '{"notes":[]}',
  })
}

const passes = (res: Response) => res.headers.get('x-middleware-next') === '1'

describe('API CSRF middleware', () => {
  it('allows GET without checks', () => {
    expect(passes(middleware(req('GET', { origin: 'https://evil.example' })))).toBe(true)
  })

  it('rejects text/plain POST (CORS simple request)', () => {
    const res = middleware(req('POST', { 'content-type': 'text/plain' }))
    expect(res.status).toBe(415)
  })

  it('rejects a POST with a foreign Origin', () => {
    const res = middleware(
      req('POST', { 'content-type': 'application/json', origin: 'https://evil.example' })
    )
    expect(res.status).toBe(403)
  })

  it('rejects a DELETE with a foreign Origin', () => {
    const res = middleware(req('DELETE', { origin: 'https://evil.example' }))
    expect(res.status).toBe(403)
  })

  it('allows same-origin JSON POST', () => {
    const res = middleware(
      req('POST', { 'content-type': 'application/json; charset=utf-8', origin: 'http://openkeep:9847' })
    )
    expect(passes(res)).toBe(true)
  })

  it('allows JSON POST without Origin (non-browser MCP clients)', () => {
    expect(passes(middleware(req('POST', { 'content-type': 'application/json' })))).toBe(true)
  })

  it('allows DELETE without Origin', () => {
    expect(passes(middleware(req('DELETE')))).toBe(true)
  })
})
