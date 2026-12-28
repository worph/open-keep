import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params
    const body = await request.json()
    const { name } = body

    if (!name || typeof name !== 'string' || name.trim() === '') {
      return NextResponse.json({ error: 'Name is required' }, { status: 400 })
    }

    const existingLabel = await prisma.label.findFirst({
      where: {
        name: name.trim(),
        NOT: { id },
      },
    })

    if (existingLabel) {
      return NextResponse.json({ error: 'Label already exists' }, { status: 409 })
    }

    const label = await prisma.label.update({
      where: { id },
      data: { name: name.trim() },
    })

    return NextResponse.json(label)
  } catch (error: any) {
    if (error?.code === 'P2025') {
      return NextResponse.json({ error: 'Label not found' }, { status: 404 })
    }
    // A concurrent request took the name after the check above.
    if (error?.code === 'P2002') {
      return NextResponse.json({ error: 'Label already exists' }, { status: 409 })
    }
    console.error('Failed to update label:', error)
    return NextResponse.json({ error: 'Failed to update label' }, { status: 500 })
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params
    await prisma.label.delete({
      where: { id },
    })

    return NextResponse.json({ success: true })
  } catch (error: any) {
    if (error?.code === 'P2025') {
      return NextResponse.json({ error: 'Label not found' }, { status: 404 })
    }
    console.error('Failed to delete label:', error)
    return NextResponse.json({ error: 'Failed to delete label' }, { status: 500 })
  }
}
