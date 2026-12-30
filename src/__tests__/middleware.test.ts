import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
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
  it('allows GET from any Origin on an allowed host', () => {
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

describe('API host allowlist (DNS rebinding)', () => {
  beforeEach(() => {
    vi.stubEnv('OPENKEEP_ALLOWED_HOSTS', '')
  })

  afterEach(() => {
    vi.unstubAllEnvs()
  })

  it.each(['GET', 'POST', 'DELETE'])('rejects a same-origin %s on an unknown host', (method) => {
    const res = middleware(
      req(method, {
        host: 'attacker.example:9847',
        origin: 'http://attacker.example:9847',
        'content-type': 'application/json',
      })
    )
    expect(res.status).toBe(403)
  })

  it('does not trust X-Forwarded-Host, which page scripts can set', () => {
    const res = middleware(
      req('GET', { host: 'attacker.example:9847', 'x-forwarded-host': 'localhost:9847' })
    )
    expect(res.status).toBe(403)
  })

  it.each(['', 'localhost.attacker.example', '127.0.0.1.attacker.example', 'openkeep.attacker.example'])(
    'rejects host "%s"',
    (host) => {
      expect(middleware(req('GET', { host })).status).toBe(403)
    }
  )

  it.each(['localhost:9847', 'LOCALHOST', 'openkeep:9847', '127.0.0.1:9847', '192.168.1.20', '[::1]:9847'])(
    'allows host %s by default',
    (host) => {
      expect(passes(middleware(req('GET', { host })))).toBe(true)
    }
  )

  it('allows only the extra names listed in OPENKEEP_ALLOWED_HOSTS', () => {
    vi.stubEnv('OPENKEEP_ALLOWED_HOSTS', 'notes.example.com, NAS.local:9847')
    expect(passes(middleware(req('GET', { host: 'notes.example.com' })))).toBe(true)
    expect(passes(middleware(req('GET', { host: 'nas.local:9847' })))).toBe(true)
    expect(middleware(req('GET', { host: 'attacker.example' })).status).toBe(403)
  })
})
