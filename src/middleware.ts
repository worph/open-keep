import { NextRequest, NextResponse } from 'next/server'

// Host allowlist and CSRF protection for the API.
//
// The API has no authentication, so a page on an attacker's domain that is
// re-pointed at this server (DNS rebinding) would be same-origin with it and
// could read and change every note. Such requests carry the attacker's domain
// in `Host`, so only known names are served, for every method. IP literals are
// safe to allow because they involve no DNS lookup.
//
// The route handlers parse bodies with `request.json()` regardless of
// Content-Type, so a cross-site `text/plain` POST (a CORS "simple request",
// sent without preflight) would otherwise be executed. Requiring
// `application/json` forces a preflight that this server never approves, and
// a present-but-foreign `Origin` header is rejected outright. Non-browser
// clients (e.g. MCP clients) send no `Origin` and are unaffected.

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS'])
const BODY_METHODS = new Set(['POST', 'PUT', 'PATCH'])

const DEFAULT_HOSTNAMES = ['localhost', 'openkeep']
const IPV4_LITERAL = /^\d{1,3}(\.\d{1,3}){3}$/
const IPV6_LITERAL = /^\[[0-9a-f:.]+\]$/

function forbidden(message: string) {
  return NextResponse.json({ error: message }, { status: 403 })
}

function toHostname(host: string): string {
  return host.trim().toLowerCase().replace(/:\d+$/, '')
}

// Checks `Host` only: page scripts can set `X-Forwarded-Host`, but not `Host`.
function isAllowedHost(request: NextRequest): boolean {
  const hostname = toHostname(request.headers.get('host') ?? '')
  if (!hostname) return false
  if (IPV4_LITERAL.test(hostname) || IPV6_LITERAL.test(hostname)) return true
  const extra = (process.env.OPENKEEP_ALLOWED_HOSTS ?? '').split(',').map(toHostname)
  return DEFAULT_HOSTNAMES.includes(hostname) || extra.includes(hostname)
}

function isSameOrigin(request: NextRequest, origin: string): boolean {
  let originHost: string
  try {
    originHost = new URL(origin).host
  } catch {
    return false // includes the opaque origin "null"
  }
  const hosts = [
    request.headers.get('x-forwarded-host')?.split(',')[0]?.trim(),
    request.headers.get('host'),
    request.nextUrl.host,
  ]
  return hosts.some((h) => !!h && h.toLowerCase() === originHost.toLowerCase())
}

export function middleware(request: NextRequest) {
  if (!isAllowedHost(request)) {
    return forbidden('Host not allowed; add it to OPENKEEP_ALLOWED_HOSTS')
  }

  const method = request.method.toUpperCase()
  if (SAFE_METHODS.has(method)) {
    return NextResponse.next()
  }

  const origin = request.headers.get('origin')
  if (origin !== null && !isSameOrigin(request, origin)) {
    return forbidden('Cross-origin request rejected')
  }

  if (BODY_METHODS.has(method)) {
    const mediaType = (request.headers.get('content-type') ?? '').split(';')[0].trim().toLowerCase()
    if (mediaType !== 'application/json') {
      return NextResponse.json({ error: 'Content-Type must be application/json' }, { status: 415 })
    }
  }

  return NextResponse.next()
}

export const config = {
  matcher: '/api/:path*',
}
