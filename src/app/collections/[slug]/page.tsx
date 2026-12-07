import { notFound, permanentRedirect } from 'next/navigation'
import { getPublishedCollection } from '@/lib/collections/repository'
import { pickFirstQueryValue, type QueryParamValue } from '@/lib/seo/faceted'

export default async function LegacyCollectionPage({ params, searchParams }: {
  params: Promise<{ slug: string }>
  searchParams: Promise<Record<string, QueryParamValue>>
}) {
  const { slug } = await params
  const collection = await getPublishedCollection(slug)
  if (!collection) notFound()
  const query = new URLSearchParams()
  for (const [key, value] of Object.entries(await searchParams)) {
    const first = pickFirstQueryValue(value)
    if (first) query.set(key, first)
  }
  const suffix = query.size ? `?${query}` : ''
  permanentRedirect(`/shop/${collection.slug}${suffix}`)
}
