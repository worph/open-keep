import { describe, it, expect, beforeEach } from 'vitest'
import { NextRequest } from 'next/server'
import { mockPrisma, resetPrismaMocks } from '@/test/mocks/prisma'
import { PATCH, DELETE } from '../route'

const url = 'http://localhost/api/labels/l1'
const context = { params: Promise.resolve({ id: 'l1' }) }

function rename() {
  return PATCH(
    new NextRequest(url, { method: 'PATCH', body: JSON.stringify({ name: 'Work' }) }),
    context
  )
}

describe('/api/labels/[id]', () => {
  beforeEach(() => {
    resetPrismaMocks()
    mockPrisma.label.findFirst.mockResolvedValue(null)
  })

  it('PATCH returns 404 when the label does not exist', async () => {
    mockPrisma.label.update.mockRejectedValue({ code: 'P2025' })

    const response = await rename()

    expect(response.status).toBe(404)
    expect((await response.json()).error).toBe('Label not found')
  })

  it('PATCH returns 409 when a concurrent request takes the name', async () => {
    mockPrisma.label.update.mockRejectedValue({ code: 'P2002' })

    const response = await rename()

    expect(response.status).toBe(409)
    expect((await response.json()).error).toBe('Label already exists')
  })

  it('DELETE returns 404 when the label does not exist', async () => {
    mockPrisma.label.delete.mockRejectedValue({ code: 'P2025' })

    const response = await DELETE(new NextRequest(url, { method: 'DELETE' }), context)

    expect(response.status).toBe(404)
    expect((await response.json()).error).toBe('Label not found')
  })
})
