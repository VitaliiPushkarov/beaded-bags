import { NextRequest, NextResponse } from 'next/server'
import { requireAdmin } from '@/lib/admin-auth'
import { CollectionInputSchema, collectionError } from '@/lib/collections/input'
import { saveCollection } from '@/lib/collections/repository'
import { revalidateCollections } from '@/lib/collections/cache'

export async function POST(req: NextRequest) {
  const unauthorized = await requireAdmin(req)
  if (unauthorized) return unauthorized
  try {
    const parsed = CollectionInputSchema.safeParse(await req.json())
    if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message }, { status: 400 })
    const collection = await saveCollection(parsed.data)
    revalidateCollections()
    return NextResponse.json(collection, { status: 201 })
  } catch (error) {
    console.error('Create collection failed', error)
    const result = collectionError(error)
    return NextResponse.json({ error: result.error }, { status: result.status })
  }
}
