import { notFound } from 'next/navigation'
import CollectionForm from '../CollectionForm'
import { getCollectionEditor } from '@/lib/collections/repository'

export default async function EditCollectionPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const { initial, products } = await getCollectionEditor(id)
  if (!initial) notFound()
  return <div className="space-y-5"><h1 className="text-2xl font-semibold">Редагування колекції</h1><CollectionForm initial={initial} products={products} /></div>
}
