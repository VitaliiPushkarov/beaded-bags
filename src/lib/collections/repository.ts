import { cache } from 'react'
import { unstable_cache } from 'next/cache'
import { prisma } from '@/lib/prisma'
import { withPrismaRetry, isPrismaAvailabilityError } from '@/lib/prisma-resilience'
import type { CollectionInput } from './input'
import type { CollectionNavigationItem } from './navigation'

const cachedNavigation = unstable_cache(() => withPrismaRetry(
  () => prisma.collection.findMany({
    where: { isPublished: true },
    orderBy: [{ sort: 'asc' }, { name: 'asc' }],
    select: { slug: true, name: true, nameEn: true },
  }), { scope: 'collections.navigation' },
), ['collection-navigation'], { tags: ['collection-navigation'], revalidate: 300 })

export async function getCollectionNavigation(): Promise<CollectionNavigationItem[]> {
  try {
    return await cachedNavigation()
  } catch (error) {
    if (!isPrismaAvailabilityError(error)) throw error
    console.error('Collection navigation temporarily unavailable')
    return []
  }
}

export function getAdminCollections() {
  return prisma.collection.findMany({
    orderBy: [{ sort: 'asc' }, { name: 'asc' }],
    select: { id: true, name: true, slug: true, isPublished: true,
      _count: { select: { ProductCollection: true } } },
  })
}

export async function getCollectionEditor(id?: string) {
  const [collection, products] = await Promise.all([
    id ? prisma.collection.findUnique({
      where: { id },
      include: { ProductCollection: { orderBy: [{ sort: 'asc' }, { id: 'asc' }], select: { productId: true } } },
    }) : null,
    prisma.product.findMany({
      orderBy: { name: 'asc' },
      select: { id: true, name: true, slug: true, status: true },
    }),
  ])
  return { products, initial: collection ? {
    id: collection.id,
    name: collection.name,
    nameEn: collection.nameEn ?? '',
    slug: collection.slug,
    intro: collection.intro ?? '',
    introEn: collection.introEn ?? '',
    metaTitle: collection.metaTitle ?? '',
    metaDescription: collection.metaDescription ?? '',
    isPublished: collection.isPublished,
    isIndexable: collection.isIndexable,
    sort: collection.sort,
    productIds: collection.ProductCollection.map((item) => item.productId),
  } : null }
}

export function saveCollection(input: CollectionInput, id?: string) {
  const { productIds, ...fields } = input
  const data = { ...fields, h1: fields.name }
  // A single nested write makes metadata and membership changes atomic.
  if (!id) return prisma.collection.create({
    data: { ...data, ProductCollection: {
      create: productIds.map((productId, sort) => ({ sort, Product: { connect: { id: productId } } })),
    } },
    select: { id: true, slug: true },
  })
  return prisma.collection.update({
    where: { id },
    data: { ...data, ProductCollection: {
      deleteMany: { productId: { notIn: productIds } },
      upsert: productIds.map((productId, sort) => ({
        where: { productId_collectionId: { productId, collectionId: id } },
        create: { sort, Product: { connect: { id: productId } } },
        update: { sort },
      })),
    } },
    select: { id: true, slug: true },
  })
}

export function deleteCollection(id: string) {
  // The relation cascades only membership records; products remain intact.
  return prisma.collection.delete({ where: { id }, select: { slug: true } })
}

export function getPublishedCollections() {
  return withPrismaRetry(() => prisma.collection.findMany({
    where: { isPublished: true },
    orderBy: [{ sort: 'asc' }, { name: 'asc' }],
    select: { slug: true, name: true, nameEn: true, intro: true, introEn: true,
      isIndexable: true, updatedAt: true,
      _count: { select: { ProductCollection: { where: { Product: { status: 'PUBLISHED' } } } } } },
  }), { scope: 'collections.list' })
}

export const getPublishedCollection = cache((slug: string) =>
  withPrismaRetry(() => prisma.collection.findFirst({
    where: { slug, isPublished: true },
    select: { slug: true, name: true, nameEn: true, intro: true, introEn: true,
      metaTitle: true, metaDescription: true, isIndexable: true,
      ProductCollection: { orderBy: [{ sort: 'asc' }, { id: 'asc' }], select: { productId: true } } },
  }), { scope: 'collections.detail' }),
)
