import Link from 'next/link'
import { getAdminCollections } from '@/lib/collections/repository'

export default async function AdminCollectionsPage() {
  const collections = await getAdminCollections()
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div><h1 className="text-2xl font-semibold">Колекції</h1><p className="mt-1 text-sm text-slate-600">Об’єднуйте товари за сезоном, роком або власною темою.</p></div>
        <Link href="/admin/collections/new" className="rounded bg-slate-900 px-4 py-2 text-sm text-white">Створити колекцію</Link>
      </div>
      {collections.length === 0 ? (
        <div className="rounded-lg border bg-white p-8 text-center text-slate-600">Колекцій ще немає. Створіть першу — наприклад, «Зима 2026».</div>
      ) : (
        <div className="overflow-x-auto rounded-lg border bg-white">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50"><tr><th className="p-3">Назва</th><th className="p-3">Статус</th><th className="p-3">Товарів</th><th className="p-3">Дії</th></tr></thead>
            <tbody>{collections.map((collection) => (
              <tr key={collection.id} className="border-t">
                <td className="p-3"><Link className="font-medium underline" href={`/admin/collections/${collection.id}`}>{collection.name}</Link><span className="block text-xs text-slate-500">{collection.slug}</span></td>
                <td className="p-3">{collection.isPublished ? 'Опублікована' : 'Чернетка'}</td>
                <td className="p-3">{collection._count.ProductCollection}</td>
                <td className="p-3">{collection.isPublished && <Link href={`/collections/${collection.slug}`} target="_blank" rel="noreferrer" className="underline">На сайті ↗</Link>}</td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      )}
    </div>
  )
}
