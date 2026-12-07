import { Suspense } from 'react'
import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import ProductsContainer from '@/components/product/ProductsContainer'
import { getPublishedCollection } from '@/lib/collections/repository'
import { getProductsLite } from '@/lib/db/products'
import { getRequestLocale } from '@/lib/server-locale'
import { getLocaleAlternates } from '@/lib/site-url'
import { pickLocalizedText } from '@/lib/localized-product'
import { hasFacetedQueryParams, type QueryParamValue } from '@/lib/seo/faceted'
import { getLocalizedAccessorySubcategories } from '@/lib/shop-taxonomy'

export const revalidate = 300
type Props = { params: Promise<{ slug: string }>; searchParams: Promise<Record<string, QueryParamValue>> }

export async function generateMetadata({ params, searchParams }: Props): Promise<Metadata> {
  const { slug } = await params
  const [collection, locale, query] = await Promise.all([getPublishedCollection(slug), getRequestLocale(), searchParams])
  if (!collection) notFound()
  return {
    title: locale === 'en' ? pickLocalizedText(collection.name, collection.nameEn, locale) : collection.metaTitle || collection.name,
    description: (locale === 'en' ? pickLocalizedText(collection.intro, collection.introEn, locale) : collection.metaDescription || collection.intro) || undefined,
    alternates: getLocaleAlternates(`/collections/${collection.slug}`),
    robots: { index: collection.isIndexable && !hasFacetedQueryParams(query), follow: true },
  }
}

export default async function CollectionPage({ params }: Props) {
  const { slug } = await params
  const [collection, locale] = await Promise.all([getPublishedCollection(slug), getRequestLocale()])
  if (!collection) notFound()
  const products = await getProductsLite({ collectionSlug: collection.slug, imageTake: 2 })
  const order = new Map(collection.ProductCollection.map((item, index) => [item.productId, index]))
  products.sort((a, b) => (order.get(a.id) ?? 0) - (order.get(b.id) ?? 0))
  const name = pickLocalizedText(collection.name, collection.nameEn, locale)

  return (
    <Suspense fallback={<div className="p-8" />}>
      <ProductsContainer
        key={collection.slug}
        initialProducts={products}
        title={name}
        description={pickLocalizedText(collection.intro, collection.introEn, locale)}
        breadcrumbs={[
          { label: locale === 'en' ? 'Home' : 'Головна', href: '/' },
          { label: locale === 'en' ? 'Collections' : 'Колекції', href: '/collections' },
          { label: name },
        ]}
        accessorySubcategoryOptions={getLocalizedAccessorySubcategories(locale).map((item) => ({ value: item.slug, label: item.label }))}
      />
    </Suspense>
  )
}
