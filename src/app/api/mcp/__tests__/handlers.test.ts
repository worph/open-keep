import { describe, it, expect, beforeEach } from 'vitest'
import { mockPrisma, resetPrismaMocks } from '@/test/mocks/prisma'
import { handleToolCall } from '../handlers'
import { McpError, INVALID_PARAMS, METHOD_NOT_FOUND } from '../errors'

function parseResult(result: { content: { type: string; text: string }[] }) {
  expect(result.content[0].type).toBe('text')
  return JSON.parse(result.content[0].text)
}

const existingNote = { id: 'note-1', title: 'Old', content: '', checklistItems: [], labels: [] }

describe('handleToolCall', () => {
  beforeEach(() => {
    resetPrismaMocks()
    // update_note uses an interactive transaction: run the callback with the mock as tx
    mockPrisma.$transaction.mockImplementation((arg: any) =>
      typeof arg === 'function' ? arg(mockPrisma) : Promise.all(arg)
    )
  })

  describe('list_notes', () => {
    it('only treats boolean true as a filter flag', async () => {
      mockPrisma.note.findMany.mockResolvedValue([])

      await handleToolCall('list_notes', { archived: 'true', trashed: 1 })

      const { where } = mockPrisma.note.findMany.mock.calls[0][0]
      expect(where.isArchived).toBe(false)
      expect(where.isTrashed).toBe(false)
    })

    it('applies archived, label and search filters', async () => {
      mockPrisma.note.findMany.mockResolvedValue([])

      await handleToolCall('list_notes', { archived: true, labelId: 'l1', search: 'foo' })

      const { where } = mockPrisma.note.findMany.mock.calls[0][0]
      expect(where).toEqual({
        isArchived: true,
        isTrashed: false,
        labels: { some: { labelId: 'l1' } },
        OR: [{ title: { contains: 'foo' } }, { content: { contains: 'foo' } }],
      })
    })
  })

  describe('get_note', () => {
    it('looks up the note by id and returns it', async () => {
      mockPrisma.note.findUnique.mockResolvedValue(existingNote)

      const result = await handleToolCall('get_note', { id: 'note-1' })

      expect(mockPrisma.note.findUnique).toHaveBeenCalledWith(
        expect.objectContaining({ where: { id: 'note-1' } })
      )
      expect(parseResult(result)).toEqual(existingNote)
    })

    it('rejects with INVALID_PARAMS when the note does not exist', async () => {
      mockPrisma.note.findUnique.mockResolvedValue(null)

      await expect(handleToolCall('get_note', { id: 'missing' })).rejects.toMatchObject({
        code: INVALID_PARAMS,
        message: 'Note not found: missing',
      })
    })
  })

  describe('create_note', () => {
    it('places the note before the lowest existing position and creates nested items and labels', async () => {
      mockPrisma.note.findFirst.mockResolvedValue({ position: 5 })
      mockPrisma.note.create.mockResolvedValue({ id: 'new-note' })

      const result = await handleToolCall('create_note', {
        title: 'T',
        content: 'C',
        type: 'checklist',
        color: 'blue',
        isPinned: true,
        checklistItems: [{ text: 'a', isChecked: true }, { text: 'b' }],
        labelIds: ['l1', 'l2'],
      })

      expect(mockPrisma.note.create.mock.calls[0][0].data).toEqual({
        title: 'T',
        content: 'C',
        type: 'checklist',
        color: 'blue',
        isPinned: true,
        position: 4,
        checklistItems: {
          create: [
            { text: 'a', isChecked: true, position: 0 },
            { text: 'b', isChecked: false, position: 1 },
          ],
        },
        labels: { create: [{ labelId: 'l1' }, { labelId: 'l2' }] },
      })
      expect(mockPrisma.note.findFirst).toHaveBeenCalledWith(
        expect.objectContaining({ orderBy: { position: 'asc' } })
      )
      expect(parseResult(result)).toEqual({ id: 'new-note' })
    })

    it('applies defaults and position 0 when there are no notes yet', async () => {
      mockPrisma.note.findFirst.mockResolvedValue(null)
      mockPrisma.note.create.mockResolvedValue({ id: 'new-note' })

      await handleToolCall('create_note', {})

      expect(mockPrisma.note.create.mock.calls[0][0].data).toEqual({
        title: '',
        content: '',
        type: 'note',
        color: 'default',
        isPinned: false,
        position: 0,
        checklistItems: undefined,
        labels: undefined,
      })
    })
  })

  describe('update_note', () => {
    it('replaces checklist items and labels inside the transaction', async () => {
      mockPrisma.note.findUnique.mockResolvedValue(existingNote)
      mockPrisma.note.update.mockResolvedValue({ id: 'note-1', title: 'New' })

      const result = await handleToolCall('update_note', {
        id: 'note-1',
        title: 'New',
        checklistItems: [{ text: 'a', isChecked: true }, { text: 'b' }],
        labelIds: ['l1', 'l2'],
      })

      expect(mockPrisma.checklistItem.deleteMany).toHaveBeenCalledWith({ where: { noteId: 'note-1' } })
      expect(mockPrisma.checklistItem.createMany).toHaveBeenCalledWith({
        data: [
          { text: 'a', isChecked: true, position: 0, noteId: 'note-1' },
          { text: 'b', isChecked: false, position: 1, noteId: 'note-1' },
        ],
      })
      expect(mockPrisma.noteLabel.deleteMany).toHaveBeenCalledWith({ where: { noteId: 'note-1' } })
      expect(mockPrisma.noteLabel.createMany).toHaveBeenCalledWith({
        data: [
          { noteId: 'note-1', labelId: 'l1' },
          { noteId: 'note-1', labelId: 'l2' },
        ],
      })
      expect(mockPrisma.note.update).toHaveBeenCalledWith(
        expect.objectContaining({ where: { id: 'note-1' }, data: { title: 'New' } })
      )
      expect(parseResult(result)).toEqual({ id: 'note-1', title: 'New' })
    })

    it('clears checklist items and labels when given empty arrays', async () => {
      mockPrisma.note.findUnique.mockResolvedValue(existingNote)
      mockPrisma.note.update.mockResolvedValue(existingNote)

      await handleToolCall('update_note', { id: 'note-1', checklistItems: [], labelIds: [] })

      expect(mockPrisma.checklistItem.deleteMany).toHaveBeenCalledWith({ where: { noteId: 'note-1' } })
      expect(mockPrisma.checklistItem.createMany).not.toHaveBeenCalled()
      expect(mockPrisma.noteLabel.deleteMany).toHaveBeenCalledWith({ where: { noteId: 'note-1' } })
      expect(mockPrisma.noteLabel.createMany).not.toHaveBeenCalled()
    })

    it('leaves checklist items and labels alone when not provided', async () => {
      mockPrisma.note.findUnique.mockResolvedValue(existingNote)
      mockPrisma.note.update.mockResolvedValue(existingNote)

      await handleToolCall('update_note', { id: 'note-1', color: 'red' })

      expect(mockPrisma.checklistItem.deleteMany).not.toHaveBeenCalled()
      expect(mockPrisma.noteLabel.deleteMany).not.toHaveBeenCalled()
      expect(mockPrisma.note.update).toHaveBeenCalledWith(
        expect.objectContaining({ data: { color: 'red' } })
      )
    })

    it('rejects with INVALID_PARAMS when the note does not exist', async () => {
      mockPrisma.note.findUnique.mockResolvedValue(null)

      await expect(handleToolCall('update_note', { id: 'missing', title: 'x' })).rejects.toMatchObject({
        code: INVALID_PARAMS,
        message: 'Note not found: missing',
      })
      expect(mockPrisma.note.update).not.toHaveBeenCalled()
    })
  })

  describe('archive_note', () => {
    it('archives the note', async () => {
      mockPrisma.note.findUnique.mockResolvedValue(existingNote)
      mockPrisma.note.update.mockResolvedValue({ id: 'note-1', isArchived: true })

      await handleToolCall('archive_note', { id: 'note-1', archive: true })

      expect(mockPrisma.note.update).toHaveBeenCalledWith(
        expect.objectContaining({ where: { id: 'note-1' }, data: { isArchived: true } })
      )
    })

    it('unarchives the note', async () => {
      mockPrisma.note.findUnique.mockResolvedValue(existingNote)
      mockPrisma.note.update.mockResolvedValue({ id: 'note-1', isArchived: false })

      await handleToolCall('archive_note', { id: 'note-1', archive: false })

      expect(mockPrisma.note.update).toHaveBeenCalledWith(
        expect.objectContaining({ where: { id: 'note-1' }, data: { isArchived: false } })
      )
    })

    it('rejects with INVALID_PARAMS when the note does not exist', async () => {
      mockPrisma.note.findUnique.mockResolvedValue(null)

      await expect(handleToolCall('archive_note', { id: 'missing', archive: true })).rejects.toMatchObject({
        code: INVALID_PARAMS,
        message: 'Note not found: missing',
      })
      expect(mockPrisma.note.update).not.toHaveBeenCalled()
    })
  })

  describe('trash_note', () => {
    it('sets isTrashed and trashedAt when trashing', async () => {
      mockPrisma.note.findUnique.mockResolvedValue(existingNote)
      mockPrisma.note.update.mockResolvedValue({ id: 'note-1', isTrashed: true })

      await handleToolCall('trash_note', { id: 'note-1', trash: true })

      const { data } = mockPrisma.note.update.mock.calls[0][0]
      expect(data.isTrashed).toBe(true)
      expect(data.trashedAt).toBeInstanceOf(Date)
    })

    it('clears trashedAt when restoring', async () => {
      mockPrisma.note.findUnique.mockResolvedValue(existingNote)
      mockPrisma.note.update.mockResolvedValue({ id: 'note-1', isTrashed: false })

      await handleToolCall('trash_note', { id: 'note-1', trash: false })

      expect(mockPrisma.note.update.mock.calls[0][0].data).toEqual({ isTrashed: false, trashedAt: null })
    })
  })

  describe('delete_note', () => {
    it('returns deleted confirmation', async () => {
      mockPrisma.note.delete.mockResolvedValue(existingNote)

      const result = await handleToolCall('delete_note', { id: 'note-1' })

      expect(mockPrisma.note.delete).toHaveBeenCalledWith({ where: { id: 'note-1' } })
      expect(parseResult(result)).toEqual({ deleted: true, id: 'note-1' })
    })

    it('translates Prisma P2025 into a not-found McpError', async () => {
      mockPrisma.note.delete.mockRejectedValue({ code: 'P2025' })

      const err = await handleToolCall('delete_note', { id: 'gone' }).catch((e) => e)

      expect(err).toBeInstanceOf(McpError)
      expect(err.code).toBe(INVALID_PARAMS)
      expect(err.message).toBe('Note not found: gone')
    })

    it('rethrows other errors unchanged', async () => {
      const dbError = Object.assign(new Error('db down'), { code: 'P1001' })
      mockPrisma.note.delete.mockRejectedValue(dbError)

      await expect(handleToolCall('delete_note', { id: 'note-1' })).rejects.toBe(dbError)
    })
  })

  describe('create_label', () => {
    it('trims the name before checking and creating', async () => {
      mockPrisma.label.findUnique.mockResolvedValue(null)
      mockPrisma.label.create.mockResolvedValue({ id: 'l1', name: 'Work' })

      await handleToolCall('create_label', { name: '  Work  ' })

      expect(mockPrisma.label.findUnique).toHaveBeenCalledWith({ where: { name: 'Work' } })
      expect(mockPrisma.label.create).toHaveBeenCalledWith({ data: { name: 'Work' } })
    })

    it('rejects a duplicate name without creating', async () => {
      mockPrisma.label.findUnique.mockResolvedValue({ id: 'l1', name: 'Work' })

      await expect(handleToolCall('create_label', { name: 'Work ' })).rejects.toMatchObject({
        code: INVALID_PARAMS,
        message: 'Label already exists: Work',
      })
      expect(mockPrisma.label.create).not.toHaveBeenCalled()
    })

    it('rejects a blank name', async () => {
      await expect(handleToolCall('create_label', { name: '   ' })).rejects.toMatchObject({
        code: INVALID_PARAMS,
        message: 'Label name is required',
      })
      expect(mockPrisma.label.findUnique).not.toHaveBeenCalled()
      expect(mockPrisma.label.create).not.toHaveBeenCalled()
    })
  })

  describe('delete_label', () => {
    it('translates Prisma P2025 into a not-found McpError', async () => {
      mockPrisma.label.delete.mockRejectedValue({ code: 'P2025' })

      await expect(handleToolCall('delete_label', { id: 'gone' })).rejects.toMatchObject({
        code: INVALID_PARAMS,
        message: 'Label not found: gone',
      })
    })
  })

  it('rejects unknown tools with METHOD_NOT_FOUND', async () => {
    await expect(handleToolCall('nope')).rejects.toMatchObject({
      code: METHOD_NOT_FOUND,
      message: 'Unknown tool: nope',
    })
  })
})

describe('create_label racing another request', () => {
  it('reports a duplicate when the name is taken after the check', async () => {
    resetPrismaMocks()
    mockPrisma.label.findUnique.mockResolvedValue(null)
    mockPrisma.label.create.mockRejectedValue({ code: 'P2002' })

    await expect(handleToolCall('create_label', { name: 'Work' })).rejects.toMatchObject({
      code: INVALID_PARAMS,
      message: 'Label already exists: Work',
    })
  })
})
