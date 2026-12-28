import { describe, it, expect, beforeEach } from 'vitest'
import { NextRequest } from 'next/server'
import { mockPrisma, resetPrismaMocks } from '@/test/mocks/prisma'
import { GET, PATCH, DELETE } from '../route'

const params = (id: string) => ({ params: Promise.resolve({ id }) })

function patchRequest(body: unknown) {
  return new NextRequest('http://localhost/api/notes/note-1', {
    method: 'PATCH',
    body: JSON.stringify(body),
  })
}

describe('GET /api/notes/[id]', () => {
  beforeEach(() => {
    resetPrismaMocks()
  })

  it('returns 404 when the note does not exist', async () => {
    mockPrisma.note.findUnique.mockResolvedValue(null)

    const response = await GET(
      new NextRequest('http://localhost/api/notes/missing'),
      params('missing')
    )
    const data = await response.json()

    expect(response.status).toBe(404)
    expect(data.error).toBe('Note not found')
    expect(mockPrisma.note.findUnique).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: 'missing' } })
    )
  })
})

describe('PATCH /api/notes/[id]', () => {
  beforeEach(() => {
    resetPrismaMocks()
    // PATCH uses the interactive (callback) form of $transaction.
    mockPrisma.$transaction.mockImplementation((cb: any) => cb(mockPrisma))
    mockPrisma.note.update.mockResolvedValue({ id: 'note-1' })
  })

  it('sets trashedAt to a Date when trashing', async () => {
    const response = await PATCH(patchRequest({ isTrashed: true }), params('note-1'))

    expect(response.status).toBe(200)
    const { where, data } = mockPrisma.note.update.mock.calls[0][0]
    expect(where).toEqual({ id: 'note-1' })
    expect(data.isTrashed).toBe(true)
    expect(data.trashedAt).toBeInstanceOf(Date)
  })

  it('clears trashedAt when restoring', async () => {
    await PATCH(patchRequest({ isTrashed: false }), params('note-1'))

    const { data } = mockPrisma.note.update.mock.calls[0][0]
    expect(data).toEqual({ isTrashed: false, trashedAt: null })
  })

  it('only updates the fields that were sent', async () => {
    await PATCH(patchRequest({ title: 'New title' }), params('note-1'))

    const { data } = mockPrisma.note.update.mock.calls[0][0]
    expect(data).toStrictEqual({ title: 'New title' })
    expect(mockPrisma.checklistItem.deleteMany).not.toHaveBeenCalled()
    expect(mockPrisma.noteLabel.deleteMany).not.toHaveBeenCalled()
  })

  it('passes isArchived through when archiving', async () => {
    await PATCH(patchRequest({ isArchived: true }), params('note-1'))

    const { data } = mockPrisma.note.update.mock.calls[0][0]
    expect(data).toStrictEqual({ isArchived: true })
  })

  it('replaces checklist items and re-indexes their positions', async () => {
    await PATCH(
      patchRequest({
        checklistItems: [
          { id: 'a', text: 'First', isChecked: true, position: 7 },
          { text: 'Second', position: 3 },
          { id: 'c', text: 'Third', isChecked: false, position: 9 },
        ],
      }),
      params('note-1')
    )

    expect(mockPrisma.checklistItem.deleteMany).toHaveBeenCalledWith({
      where: { noteId: 'note-1' },
    })
    expect(mockPrisma.checklistItem.createMany).toHaveBeenCalledTimes(1)
    const { data } = mockPrisma.checklistItem.createMany.mock.calls[0][0]
    expect(data.map((item: any) => item.position)).toEqual([0, 1, 2])
    expect(data.map((item: any) => item.text)).toEqual(['First', 'Second', 'Third'])
    expect(data.every((item: any) => item.noteId === 'note-1')).toBe(true)
    expect(data[1].isChecked).toBe(false)
    expect(
      mockPrisma.checklistItem.deleteMany.mock.invocationCallOrder[0]
    ).toBeLessThan(mockPrisma.checklistItem.createMany.mock.invocationCallOrder[0])
  })

  it('keeps a checklist with a single item', async () => {
    await PATCH(
      patchRequest({ checklistItems: [{ id: 'a', text: 'Only', isChecked: true }] }),
      params('note-1')
    )

    expect(mockPrisma.checklistItem.deleteMany).toHaveBeenCalledWith({
      where: { noteId: 'note-1' },
    })
    expect(mockPrisma.checklistItem.createMany).toHaveBeenCalledWith({
      data: [{ id: 'a', text: 'Only', isChecked: true, position: 0, noteId: 'note-1' }],
    })
  })

  it('clears all checklist items when sent an empty list', async () => {
    await PATCH(patchRequest({ checklistItems: [] }), params('note-1'))

    expect(mockPrisma.checklistItem.deleteMany).toHaveBeenCalledWith({
      where: { noteId: 'note-1' },
    })
    expect(mockPrisma.checklistItem.createMany).not.toHaveBeenCalled()
  })

  it('replaces the note labels with the ones sent', async () => {
    await PATCH(patchRequest({ labelIds: ['l1', 'l2'] }), params('note-1'))

    expect(mockPrisma.noteLabel.deleteMany).toHaveBeenCalledWith({
      where: { noteId: 'note-1' },
    })
    expect(mockPrisma.noteLabel.createMany).toHaveBeenCalledWith({
      data: [
        { noteId: 'note-1', labelId: 'l1' },
        { noteId: 'note-1', labelId: 'l2' },
      ],
    })
    expect(
      mockPrisma.noteLabel.deleteMany.mock.invocationCallOrder[0]
    ).toBeLessThan(mockPrisma.noteLabel.createMany.mock.invocationCallOrder[0])
  })

  it('removes all labels when sent an empty list', async () => {
    await PATCH(patchRequest({ labelIds: [] }), params('note-1'))

    expect(mockPrisma.noteLabel.deleteMany).toHaveBeenCalledWith({
      where: { noteId: 'note-1' },
    })
    expect(mockPrisma.noteLabel.createMany).not.toHaveBeenCalled()
  })
})

describe('DELETE /api/notes/[id]', () => {
  beforeEach(() => {
    resetPrismaMocks()
  })

  it('permanently deletes the note by id', async () => {
    mockPrisma.note.delete.mockResolvedValue({ id: 'note-1' })

    const response = await DELETE(
      new NextRequest('http://localhost/api/notes/note-1', { method: 'DELETE' }),
      params('note-1')
    )
    const data = await response.json()

    expect(response.status).toBe(200)
    expect(data).toEqual({ success: true })
    expect(mockPrisma.note.delete).toHaveBeenCalledWith({ where: { id: 'note-1' } })
  })
})

describe('a note that does not exist', () => {
  beforeEach(() => {
    resetPrismaMocks()
    mockPrisma.$transaction.mockImplementation((cb: any) => cb(mockPrisma))
  })

  it('PATCH returns 404 without writing anything', async () => {
    mockPrisma.note.findUnique.mockResolvedValue(null)

    const response = await PATCH(
      patchRequest({ checklistItems: [{ text: 'A' }], labelIds: ['l1'] }),
      params('note-1')
    )

    expect(response.status).toBe(404)
    expect((await response.json()).error).toBe('Note not found')
    expect(mockPrisma.checklistItem.createMany).not.toHaveBeenCalled()
    expect(mockPrisma.noteLabel.createMany).not.toHaveBeenCalled()
    expect(mockPrisma.note.update).not.toHaveBeenCalled()
  })

  it('DELETE returns 404', async () => {
    mockPrisma.note.delete.mockRejectedValue({ code: 'P2025' })

    const response = await DELETE(
      new NextRequest('http://localhost/api/notes/note-1', { method: 'DELETE' }),
      params('note-1')
    )

    expect(response.status).toBe(404)
    expect((await response.json()).error).toBe('Note not found')
  })
})
