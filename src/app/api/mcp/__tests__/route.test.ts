import { describe, it, expect, beforeEach, vi } from 'vitest'
import { NextRequest } from 'next/server'
import { mockPrisma, resetPrismaMocks } from '@/test/mocks/prisma'
import { POST, GET } from '../route'
import { INVALID_REQUEST, METHOD_NOT_FOUND, INVALID_PARAMS, INTERNAL_ERROR } from '../errors'

function rpc(body: unknown, url = 'http://localhost/api/mcp') {
  return new NextRequest(url, {
    method: 'POST',
    body: typeof body === 'string' ? body : JSON.stringify(body),
  })
}

describe('POST /api/mcp', () => {
  beforeEach(() => {
    resetPrismaMocks()
  })

  it('returns 400 INVALID_REQUEST for invalid JSON', async () => {
    const response = await POST(rpc('{not json'))
    const data = await response.json()

    expect(response.status).toBe(400)
    expect(data).toEqual({
      jsonrpc: '2.0',
      id: null,
      error: { code: INVALID_REQUEST, message: 'Invalid JSON' },
    })
  })

  it('returns 400 INVALID_REQUEST when method is missing', async () => {
    const response = await POST(rpc({ jsonrpc: '2.0', id: 7 }))
    const data = await response.json()

    expect(response.status).toBe(400)
    expect(data.id).toBe(7)
    expect(data.error.code).toBe(INVALID_REQUEST)
  })

  it('returns 400 INVALID_REQUEST when jsonrpc is not 2.0', async () => {
    const response = await POST(rpc({ jsonrpc: '1.0', id: 1, method: 'tools/list' }))
    const data = await response.json()

    expect(response.status).toBe(400)
    expect(data.error.code).toBe(INVALID_REQUEST)
  })

  it('returns 204 with no body for notifications', async () => {
    const response = await POST(rpc({ jsonrpc: '2.0', method: 'notifications/initialized' }))

    expect(response.status).toBe(204)
    expect(await response.text()).toBe('')
  })

  it('answers initialize with the protocol version, capabilities and server info', async () => {
    const response = await POST(rpc({ jsonrpc: '2.0', id: 10, method: 'initialize', params: {} }))
    const data = await response.json()

    expect(response.status).toBe(200)
    expect(data).toEqual({
      jsonrpc: '2.0',
      id: 10,
      result: {
        protocolVersion: '2025-03-26',
        capabilities: { tools: { listChanged: false } },
        serverInfo: { name: 'open-keep', version: '1.0.0' },
      },
    })
  })

  it('lists every MCP tool with an input schema', async () => {
    const response = await POST(rpc({ jsonrpc: '2.0', id: 11, method: 'tools/list' }))
    const data = await response.json()

    expect(data.id).toBe(11)
    const names = data.result.tools.map((t: { name: string }) => t.name)
    expect(names.sort()).toEqual(
      [
        'list_notes',
        'get_note',
        'create_note',
        'update_note',
        'delete_note',
        'archive_note',
        'trash_note',
        'list_labels',
        'create_label',
        'delete_label',
      ].sort()
    )
    for (const tool of data.result.tools) {
      expect(tool.inputSchema.type).toBe('object')
    }
  })

  it('returns METHOD_NOT_FOUND for an unknown method', async () => {
    const response = await POST(rpc({ jsonrpc: '2.0', id: 2, method: 'bogus' }))
    const data = await response.json()

    expect(data).toEqual({
      jsonrpc: '2.0',
      id: 2,
      error: { code: METHOD_NOT_FOUND, message: 'Method not found: bogus' },
    })
  })

  it('returns METHOD_NOT_FOUND for an unknown tool', async () => {
    const response = await POST(
      rpc({ jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: 'nope', arguments: {} } })
    )
    const data = await response.json()

    expect(data.id).toBe(3)
    expect(data.error).toEqual({ code: METHOD_NOT_FOUND, message: 'Unknown tool: nope' })
  })

  it('returns the tool result for a successful tools/call', async () => {
    mockPrisma.label.findMany.mockResolvedValue([{ id: 'l1', name: 'Work' }])

    const response = await POST(
      rpc({ jsonrpc: '2.0', id: 4, method: 'tools/call', params: { name: 'list_labels' } })
    )
    const data = await response.json()

    expect(response.status).toBe(200)
    expect(data.jsonrpc).toBe('2.0')
    expect(data.id).toBe(4)
    expect(data.error).toBeUndefined()
    expect(JSON.parse(data.result.content[0].text)).toEqual([{ id: 'l1', name: 'Work' }])
  })

  it('maps a tool McpError to its JSON-RPC error code', async () => {
    mockPrisma.note.delete.mockRejectedValue({ code: 'P2025' })

    const response = await POST(
      rpc({ jsonrpc: '2.0', id: 5, method: 'tools/call', params: { name: 'delete_note', arguments: { id: 'x' } } })
    )
    const data = await response.json()

    expect(data.error).toEqual({ code: INVALID_PARAMS, message: 'Note not found: x' })
  })

  it('maps unexpected errors to a generic INTERNAL_ERROR', async () => {
    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
    mockPrisma.label.findMany.mockRejectedValue(new Error('secret db detail'))

    const response = await POST(
      rpc({ jsonrpc: '2.0', id: 6, method: 'tools/call', params: { name: 'list_labels' } })
    )
    const data = await response.json()

    expect(data.error).toEqual({ code: INTERNAL_ERROR, message: 'Internal error' })
    consoleSpy.mockRestore()
  })

  it('returns a plain JSON response when the sessionId is unknown', async () => {
    const response = await POST(
      rpc({ jsonrpc: '2.0', id: 12, method: 'initialize' }, 'http://localhost/api/mcp?sessionId=unknown')
    )

    expect(response.status).toBe(200)
    expect((await response.json()).id).toBe(12)
  })
})

describe('GET /api/mcp (SSE)', () => {
  it('announces the POST endpoint and delivers POST responses on the stream', async () => {
    const response = await GET(new NextRequest('http://localhost/api/mcp'))
    expect(response.status).toBe(200)
    expect(response.headers.get('Content-Type')).toBe('text/event-stream')

    const reader = response.body!.getReader()
    const decoder = new TextDecoder()
    try {
      const first = decoder.decode((await reader.read()).value)
      const match = first.match(/^event: endpoint\ndata: (http:\/\/localhost\/api\/mcp\?sessionId=([\w-]+))\n\n$/)
      expect(match).not.toBeNull()
      const postUrl = match![1]

      const postResponse = await POST(rpc({ jsonrpc: '2.0', id: 20, method: 'initialize' }, postUrl))
      expect(postResponse.status).toBe(202)
      expect(await postResponse.text()).toBe('')

      const second = decoder.decode((await reader.read()).value)
      expect(second.startsWith('event: message\ndata: ')).toBe(true)
      expect(second.endsWith('\n\n')).toBe(true)
      const payload = JSON.parse(second.slice('event: message\ndata: '.length).trim())
      expect(payload.id).toBe(20)
      expect(payload.result.protocolVersion).toBe('2025-03-26')
    } finally {
      await reader.cancel()
    }
  })
})

describe('POST /api/mcp with a JSON body that is not an object', () => {
  it.each(['null', '42', '"text"'])('returns 400 INVALID_REQUEST for %s', async (body) => {
    const response = await POST(rpc(body))

    expect(response.status).toBe(400)
    expect(await response.json()).toEqual({
      jsonrpc: '2.0',
      id: null,
      error: { code: INVALID_REQUEST, message: 'Invalid JSON-RPC request' },
    })
  })
})
