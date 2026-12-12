import { describe, it, expect, beforeEach, vi } from 'vitest'
import { NextRequest } from 'next/server'
import { mockPrisma, resetPrismaMocks } from '@/test/mocks/prisma'
import { POST } from '../route'

function importRequest(body: unknown) {
  return new NextRequest('http://localhost/api/import', {
    method: 'POST',
    body: JSON.stringify(body),
  })
}

const checklistNote = {
  title: 'Groceries',
  content: '',
  type: 'checklist',
  color: 'blue',
  isPinned: true,
  isArchived: false,
  isTrashed: true,
  trashedAt: '2023-11-14T22:13:20.000Z',
  position: 0,
  createdAt: '2023-01-01T00:00:00.000Z',
  updatedAt: '2023-11-14T22:13:20.000Z',
  checklistItems: [
    { text: 'Milk', isChecked: true, position: 0 },
    { text: 'Eggs', isChecked: false, position: 1 },
  ],
}

const textNote = {
  title: 'Plain',
  content: 'Hello',
  type: 'note',
  color: 'default',
  isPinned: false,
  isArchived: true,
  isTrashed: false,
  trashedAt: null,
  position: 1,
  createdAt: '2022-05-05T10:00:00.000Z',
  updatedAt: '2022-06-06T12:00:00.000Z',
  checklistItems: [],
}

describe('POST /api/import', () => {
  beforeEach(() => {
    resetPrismaMocks()
    mockPrisma.note.deleteMany.mockReturnValue('delete-notes')
    mockPrisma.label.deleteMany.mockReturnValue('delete-labels')
    mockPrisma.note.create.mockImplementation((args) => ({ op: 'create', args }))
    vi.spyOn(console, 'error').mockImplementation(() => {})
  })

  it('returns 400 and wipes nothing when notes is not an array', async () => {
    const response = await POST(importRequest({ notes: 'nope' }))
    const data = await response.json()

    expect(response.status).toBe(400)
    expect(data.error).toBe('Invalid payload: notes must be an array')
    expect(mockPrisma.note.deleteMany).not.toHaveBeenCalled()
    expect(mockPrisma.label.deleteMany).not.toHaveBeenCalled()
    expect(mockPrisma.$transaction).not.toHaveBeenCalled()
  })

  it('wipes and recreates notes inside a single transaction', async () => {
    const response = await POST(importRequest({ notes: [checklistNote, textNote] }))
    const data = await response.json()

    expect(response.status).toBe(200)
    expect(data).toEqual({ success: true, count: 2 })

    expect(mockPrisma.$transaction).toHaveBeenCalledTimes(1)
    const ops = mockPrisma.$transaction.mock.calls[0][0]
    expect(Array.isArray(ops)).toBe(true)
    expect(ops).toHaveLength(4)
    expect(ops[0]).toBe('delete-notes')
    expect(ops[1]).toBe('delete-labels')
    expect(ops[2].op).toBe('create')
    expect(ops[3].op).toBe('create')
    expect(mockPrisma.note.create).toHaveBeenCalledTimes(2)
  })

  it('converts dates and nests checklist items in create data', async () => {
    await POST(importRequest({ notes: [checklistNote, textNote] }))

    const first = mockPrisma.note.create.mock.calls[0][0].data
    expect(first.title).toBe('Groceries')
    expect(first.type).toBe('checklist')
    expect(first.color).toBe('blue')
    expect(first.isPinned).toBe(true)
    expect(first.isTrashed).toBe(true)
    expect(first.position).toBe(0)
    expect(first.trashedAt).toBeInstanceOf(Date)
    expect(first.trashedAt.toISOString()).toBe('2023-11-14T22:13:20.000Z')
    expect(first.createdAt).toBeInstanceOf(Date)
    expect(first.createdAt.toISOString()).toBe('2023-01-01T00:00:00.000Z')
    expect(first.updatedAt).toBeInstanceOf(Date)
    expect(first.updatedAt.toISOString()).toBe('2023-11-14T22:13:20.000Z')
    expect(first.checklistItems).toEqual({
      create: [
        { text: 'Milk', isChecked: true, position: 0 },
        { text: 'Eggs', isChecked: false, position: 1 },
      ],
    })

    const second = mockPrisma.note.create.mock.calls[1][0].data
    expect(second.content).toBe('Hello')
    expect(second.isArchived).toBe(true)
    expect(second.trashedAt).toBeNull()
    expect(second.createdAt.toISOString()).toBe('2022-05-05T10:00:00.000Z')
    expect(second.updatedAt.toISOString()).toBe('2022-06-06T12:00:00.000Z')
    expect(second.checklistItems).toBeUndefined()
  })

  it('returns 500 when the transaction fails', async () => {
    mockPrisma.$transaction.mockRejectedValue(new Error('boom'))

    const response = await POST(importRequest({ notes: [textNote] }))
    const data = await response.json()

    expect(response.status).toBe(500)
    expect(data.error).toBe('Failed to import notes')
  })
})
