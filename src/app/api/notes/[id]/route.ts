import { NextRequest, NextResponse } from 'next/server'
import { logError } from '@/lib/logError'
import { prisma } from '@/lib/prisma'

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params
    const note = await prisma.note.findUnique({
      where: { id },
      include: {
        checklistItems: {
          orderBy: { position: 'asc' },
        },
        labels: {
          include: { label: true },
        },
      },
    })

    if (!note) {
      return NextResponse.json({ error: 'Note not found' }, { status: 404 })
    }

    return NextResponse.json(note)
  } catch (error) {
    console.error('Failed to fetch note:', error)
    return NextResponse.json({ error: 'Failed to fetch note' }, { status: 500 })
  }
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params
    const body = await request.json()
    const {
      title,
      content,
      type,
      color,
      isPinned,
      isArchived,
      isTrashed,
      position,
      checklistItems,
      labelIds,
    } = body

    const updateData: any = {}

    if (title !== undefined) updateData.title = title
    if (content !== undefined) updateData.content = content
    if (type !== undefined) updateData.type = type
    if (color !== undefined) updateData.color = color
    if (isPinned !== undefined) updateData.isPinned = isPinned
    if (isArchived !== undefined) updateData.isArchived = isArchived
    if (position !== undefined) updateData.position = position

    if (isTrashed !== undefined) {
      updateData.isTrashed = isTrashed
      updateData.trashedAt = isTrashed ? new Date() : null
    }

    const note = await prisma.$transaction(async (tx) => {
      // Checked first: for a missing note the createMany calls below would fail
      // with a foreign key error instead of "not found".
      const existing = await tx.note.findUnique({ where: { id }, select: { id: true } })
      if (existing === null) return null

      if (checklistItems !== undefined) {
        await tx.checklistItem.deleteMany({
          where: { noteId: id },
        })

        if (checklistItems.length > 0) {
          await tx.checklistItem.createMany({
            data: checklistItems.map((item: any, index: number) => ({
              id: item.id || undefined,
              text: item.text,
              isChecked: item.isChecked || false,
              position: index,
              noteId: id,
            })),
          })
        }
      }

      if (labelIds !== undefined) {
        await tx.noteLabel.deleteMany({
          where: { noteId: id },
        })

        if (labelIds.length > 0) {
          await tx.noteLabel.createMany({
            data: labelIds.map((labelId: string) => ({
              noteId: id,
              labelId,
            })),
          })
        }
      }

      return tx.note.update({
        where: { id: id },
        data: updateData,
        include: {
          checklistItems: {
            orderBy: { position: 'asc' },
          },
          labels: {
            include: { label: true },
          },
        },
      })
    })

    if (note === null) {
      return NextResponse.json({ error: 'Note not found' }, { status: 404 })
    }

    return NextResponse.json(note)
  } catch (error: any) {
    if (error?.code === 'P2025') {
      return NextResponse.json({ error: 'Note not found' }, { status: 404 })
    }
    logError('Failed to update note:', error)
    return NextResponse.json({ error: 'Failed to update note' }, { status: 500 })
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params
    await prisma.note.delete({
      where: { id },
    })

    return NextResponse.json({ success: true })
  } catch (error: any) {
    if (error?.code === 'P2025') {
      return NextResponse.json({ error: 'Note not found' }, { status: 404 })
    }
    console.error('Failed to delete note:', error)
    return NextResponse.json({ error: 'Failed to delete note' }, { status: 500 })
  }
}
