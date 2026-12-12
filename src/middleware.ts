import { NextRequest, NextResponse } from 'next/server'

// CSRF protection for the API.
//
// The route handlers parse bodies with `request.json()` regardless of
// Content-Type, so a cross-site `text/plain` POST (a CORS "simple request",
// sent without preflight) would otherwise be executed. Requiring
// `application/json` forces a preflight that this server never approves, and
// a present-but-foreign `Origin` header is rejected outright. Non-browser
// clients (e.g. MCP clients) send no `Origin` and are unaffected.

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS'])
const BODY_METHODS = new Set(['POST', 'PUT', 'PATCH'])

function forbidden(message: string) {
  return NextResponse.json({ error: message }, { status: 403 })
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
