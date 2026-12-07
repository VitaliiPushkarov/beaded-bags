import Link from 'next/link'
import type { Metadata } from 'next'
import Breadcrumbs from '@/components/ui/BreadCrumbs'
import { getPublishedCollections } from '@/lib/collections/repository'
import { getRequestLocale } from '@/lib/server-locale'
import { getLocaleAlternates } from '@/lib/site-url'
import { pickLocalizedText } from '@/lib/localized-product'

export const revalidate = 300

export async function generateMetadata(): Promise<Metadata> {
  const locale = await getRequestLocale()
  return { title: locale === 'en' ? 'Collections' : 'Колекції', alternates: getLocaleAlternates('/collections') }
}

export default async function CollectionsPage() {
  const [collections, locale] = await Promise.all([getPublishedCollections(), getRequestLocale()])
  return (
    <div className="mx-auto max-w-[1440px] px-5 py-6 md:px-[50px]">
      <Breadcrumbs />
      <h1 className="py-6 text-3xl">{locale === 'en' ? 'Collections' : 'Колекції'}</h1>
      <p className="mb-8 max-w-2xl text-gray-600">{locale === 'en' ? 'Discover our seasonal collections and favourite designs through the years.' : 'Сезонні колекції та улюблені моделі різних років — знайдіть свою особливу річ.'}</p>
      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {collections.map((collection) => (
          <Link key={collection.slug} href={`/collections/${collection.slug}`} className="group flex min-h-52 flex-col border border-gray-200 p-6 transition-colors hover:border-black">
            <h2 className="text-2xl">{pickLocalizedText(collection.name, collection.nameEn, locale)}</h2>
            <p className="mt-3 line-clamp-3 text-sm text-gray-600">{pickLocalizedText(collection.intro, collection.introEn, locale)}</p>
            <span className="mt-auto pt-6 text-sm">{locale === 'en' ? 'Products' : 'Товарів'}: {collection._count.ProductCollection}<span aria-hidden="true" className="float-right transition-transform group-hover:translate-x-1">→</span></span>
          </Link>
        ))}
      </div>
      {collections.length === 0 && <p className="py-12 text-gray-600">{locale === 'en' ? 'New collections are coming soon.' : 'Нові колекції незабаром з’являться.'} <Link href="/shop" className="underline">{locale === 'en' ? 'Browse all products' : 'Переглянути всі товари'}</Link></p>}
    </div>
  )
}
