import { NextRequest, NextResponse } from 'next/server'
import { requireAdmin } from '@/lib/admin-auth'
import { CollectionInputSchema, collectionError } from '@/lib/collections/input'
import { saveCollection, deleteCollection } from '@/lib/collections/repository'
import { revalidateCollections } from '@/lib/collections/cache'

type Context = { params: Promise<{ id: string }> }

export async function PATCH(req: NextRequest, { params }: Context) {
  const unauthorized = await requireAdmin(req)
  if (unauthorized) return unauthorized
  try {
    const { id } = await params
    const parsed = CollectionInputSchema.safeParse(await req.json())
    if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message }, { status: 400 })
    const collection = await saveCollection(parsed.data, id)
    revalidateCollections()
    return NextResponse.json(collection)
  } catch (error) {
    console.error('Update collection failed', error)
    const result = collectionError(error)
    return NextResponse.json({ error: result.error }, { status: result.status })
  }
}

export async function DELETE(req: NextRequest, { params }: Context) {
  const unauthorized = await requireAdmin(req)
  if (unauthorized) return unauthorized
  try {
    const { id } = await params
    await deleteCollection(id)
    revalidateCollections()
    return NextResponse.json({ ok: true })
  } catch (error) {
    console.error('Delete collection failed', error)
    const result = collectionError(error)
    return NextResponse.json({ error: result.error }, { status: result.status })
  }
}
