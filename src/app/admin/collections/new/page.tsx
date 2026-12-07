import CollectionForm from '../CollectionForm'
import { getCollectionEditor } from '@/lib/collections/repository'

export default async function NewCollectionPage() {
  const { products } = await getCollectionEditor()
  return <div className="space-y-5"><h1 className="text-2xl font-semibold">Нова колекція</h1><CollectionForm products={products} /></div>
}
