import assert from 'node:assert/strict'
import { test, type TestContext } from 'node:test'
import { NextRequest } from 'next/server'
import nextCache from 'next/cache'
import type { Prisma } from '@prisma/client'
import { prisma } from '@/lib/prisma'
import { createAdminSessionToken } from '@/lib/admin-auth'
import { getProductsLite } from '@/lib/db/products'
import { POST } from '@/app/api/admin/collections/route'
import { PATCH, DELETE } from '@/app/api/admin/collections/[id]/route'
import { POST as createProduct } from '@/app/api/admin/products/route'
import { PATCH as updateProduct } from '@/app/api/admin/products/[id]/route'
import { collectionCategoryLinks } from './navigation'
import { CollectionInputSchema, CollectionIdsSchema, collectionError } from './input'
import { saveCollection, deleteCollection, getPublishedCollections, getPublishedCollection } from './repository'

// Prisma delegates are proxies, so node:test's descriptor-based mock.method
// cannot replace them. Restore direct assignments after each isolated test.
function stubMethod<T extends object, K extends keyof T>(
  t: TestContext, target: T, key: K, implementation: unknown,
) {
  const original = target[key]
  target[key] = implementation as T[K]
  t.after(() => { target[key] = original })
}

async function adminRequest(t: TestContext, body: unknown, method = 'POST') {
  const previous = process.env.ADMIN_SESSION_SECRET
  process.env.ADMIN_SESSION_SECRET = 'collections-test-secret'
  t.after(() => {
    if (previous === undefined) delete process.env.ADMIN_SESSION_SECRET
    else process.env.ADMIN_SESSION_SECRET = previous
  })
  const token = await createAdminSessionToken()
  return new NextRequest('http://localhost/api/admin/collections', {
    method, headers: { cookie: `admin-auth=${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
}

const input = () => CollectionInputSchema.parse({
  name: ' Зима 2026 ', slug: 'winter-2026', productIds: ['p1', 'p2', 'p1'],
})

test('collection input preserves arbitrary seasonal/year names and deduplicates membership', () => {
  assert.equal(input().name, 'Зима 2026')
  assert.deepEqual(input().productIds, ['p1', 'p2'])
  assert.equal(input().isPublished, false)
  assert.equal(CollectionInputSchema.parse({ name: '2025', slug: '2025', productIds: [] }).name, '2025')
  assert.deepEqual(CollectionIdsSchema.parse([' c1 ', 'c2', 'c1']), ['c1', 'c2'])
})

test('collection input rejects invalid URLs, blank names, malformed flags and missing membership', () => {
  for (const slug of ['../shop', '/summer', 'Літо', 'summer 2026', 'summer?x=1', 'summer--2026']) {
    assert.equal(CollectionInputSchema.safeParse({ ...input(), slug }).success, false)
  }
  for (const change of [{ name: ' ' }, { sort: -1 }, { sort: 1.5 }, { isPublished: 'false' }, { productIds: undefined }]) {
    assert.equal(CollectionInputSchema.safeParse({ ...input(), ...change }).success, false)
  }
})

test('creating a collection saves ordered membership in the same nested write', async (t) => {
  let captured: Prisma.CollectionCreateArgs | undefined
  stubMethod(t, prisma.collection, 'create', async (args: Prisma.CollectionCreateArgs) => {
    captured = args
    return { id: 'c1', slug: 'winter-2026' }
  })
  assert.deepEqual(await saveCollection(input()), { id: 'c1', slug: 'winter-2026' })
  assert.equal(captured?.data.name, 'Зима 2026')
  assert.deepEqual(captured?.data.ProductCollection, {
    create: [
      { sort: 0, Product: { connect: { id: 'p1' } } },
      { sort: 1, Product: { connect: { id: 'p2' } } },
    ],
  })
})

test('editing removes unselected links and upserts ordering scoped to this collection', async (t) => {
  let captured: Prisma.CollectionUpdateArgs | undefined
  stubMethod(t, prisma.collection, 'update', async (args: Prisma.CollectionUpdateArgs) => {
    captured = args
    return { id: 'c1', slug: 'winter-2026' }
  })
  await saveCollection({ ...input(), productIds: ['p2', 'p3'] }, 'c1')
  assert.deepEqual(captured?.where, { id: 'c1' })
  assert.deepEqual(captured?.data.ProductCollection, {
    deleteMany: { productId: { notIn: ['p2', 'p3'] } },
    upsert: ['p2', 'p3'].map((productId, sort) => ({
      where: { productId_collectionId: { productId, collectionId: 'c1' } },
      create: { sort, Product: { connect: { id: productId } } },
      update: { sort },
    })),
  })
  await saveCollection({ ...input(), productIds: [] }, 'c1')
  assert.deepEqual(captured?.data.ProductCollection, { deleteMany: { productId: { notIn: [] } }, upsert: [] })
})

test('deleting a collection only deletes the collection, preserving products', async (t) => {
  let captured: Prisma.CollectionDeleteArgs | undefined
  stubMethod(t, prisma.collection, 'delete', async (args: Prisma.CollectionDeleteArgs) => {
    captured = args
    return { slug: 'winter-2026' }
  })
  stubMethod(t, prisma.product, 'delete', () => { throw new Error('Products must be preserved') })
  await deleteCollection('c1')
  assert.deepEqual(captured, { where: { id: 'c1' }, select: { slug: true } })
})

test('storefront queries require published collections and count only published products', async (t) => {
  let listQuery: Prisma.CollectionFindManyArgs | undefined
  let detailQuery: Prisma.CollectionFindFirstArgs | undefined
  stubMethod(t, prisma.collection, 'findMany', async (args: Prisma.CollectionFindManyArgs) => { listQuery = args; return [] })
  stubMethod(t, prisma.collection, 'findFirst', async (args: Prisma.CollectionFindFirstArgs) => { detailQuery = args; return null })
  await getPublishedCollections()
  assert.deepEqual(listQuery?.where, { isPublished: true })
  assert.deepEqual(listQuery?.select?._count, { select: { ProductCollection: { where: { Product: { status: 'PUBLISHED' } } } } })
  assert.equal(await getPublishedCollection('draft-slug'), null)
  assert.deepEqual(detailQuery?.where, { slug: 'draft-slug', isPublished: true })
})

test('collection catalog restricts products by membership and both publication flags', async (t) => {
  let captured: Prisma.ProductFindManyArgs | undefined
  stubMethod(t, prisma.product, 'findMany', async (args: Prisma.ProductFindManyArgs) => { captured = args; return [] })
  await getProductsLite({ collectionSlug: 'winter-2026' })
  assert.deepEqual(captured?.where, {
    status: 'PUBLISHED',
    ProductCollection: { some: { Collection: { slug: 'winter-2026', isPublished: true } } },
  })
})

test('all collection mutation endpoints reject unauthenticated requests', async () => {
  const context = { params: Promise.resolve({ id: 'c1' }) }
  const request = () => new NextRequest('http://localhost/api/admin/collections', { method: 'POST', body: '{}' })
  assert.equal((await POST(request())).status, 401)
  assert.equal((await PATCH(request(), context)).status, 401)
  assert.equal((await DELETE(request(), context)).status, 401)
})

test('authenticated invalid requests do not reach persistence', async (t) => {
  stubMethod(t, prisma.collection, 'create', () => { throw new Error('Invalid input reached the DB') })
  const previous = process.env.ADMIN_SESSION_SECRET
  process.env.ADMIN_SESSION_SECRET = 'collections-test-secret'
  t.after(() => {
    if (previous === undefined) delete process.env.ADMIN_SESSION_SECRET
    else process.env.ADMIN_SESSION_SECRET = previous
  })
  const token = await createAdminSessionToken()
  for (const body of ['{', JSON.stringify({ ...input(), slug: '../shop' })]) {
    const response = await POST(new NextRequest('http://localhost/api/admin/collections', {
      method: 'POST', headers: { cookie: `admin-auth=${token}`, 'Content-Type': 'application/json' }, body,
    }))
    assert.equal(response.status, 400)
  }
})

test('database conflicts and missing records return actionable statuses', () => {
  assert.equal(collectionError({ code: 'P2002' }).status, 409)
  assert.equal(collectionError({ code: 'P2025' }).status, 404)
  assert.equal(collectionError({ code: 'P2003' }).status, 400)
})

test('successful collection saves invalidate the public list, detail pages and sitemap', async (t) => {
  const paths: string[] = []
  const tags: string[] = []
  stubMethod(t, nextCache, 'revalidateTag', (tag: string) => { tags.push(tag) })
  stubMethod(t, nextCache, 'revalidatePath', (path: string) => { paths.push(path) })
  stubMethod(t, prisma.collection, 'create', async () => ({ id: 'c1', slug: 'winter-2026' }))
  const response = await POST(await adminRequest(t, input()))
  assert.equal(response.status, 201)
  assert.ok(paths.includes('/collections'))
  assert.ok(paths.includes('/shop/[category]'))
  assert.ok(paths.includes('/'))
  assert.deepEqual(tags, ['collection-navigation'])
  assert.ok(paths.includes('/sitemap.xml'))
  assert.ok(paths.includes('/admin/collections'))
})

const productInput = {
  name: 'Bag', slug: 'bag', type: 'BAG', inStock: true,
  basePriceUAH: 1000, basePriceUSD: null,
  variants: [{ color: 'Black', inStock: true, priceUAH: 1000, priceUSD: null }],
}

test('product creation adds multiple collection memberships atomically', async (t) => {
  let captured: Prisma.ProductCreateArgs | undefined
  stubMethod(t, nextCache, 'revalidatePath', () => {})
  stubMethod(t, prisma.product, 'create', async (args: Prisma.ProductCreateArgs) => {
    captured = args
    return { id: 'p1', slug: 'bag', type: 'BAG', group: null, status: 'DRAFT' }
  })
  const response = await createProduct(await adminRequest(t, {
    ...productInput, collectionIds: ['c1', 'c2', 'c1'],
  }))
  assert.equal(response.status, 201)
  assert.deepEqual(captured?.data.ProductCollection, {
    create: [{ Collection: { connect: { id: 'c1' } } }, { Collection: { connect: { id: 'c2' } } }],
  })
})

test('product edits preserve existing membership order and distinguish omitted from empty selections', async (t) => {
  let captured: Prisma.ProductUpdateArgs | undefined
  stubMethod(t, nextCache, 'revalidatePath', () => {})
  stubMethod(t, prisma.product, 'findUnique', async () => ({
    slug: 'bag', type: 'BAG', group: null, status: 'DRAFT', dimensions: null, dimensionsEn: null,
  }))
  const tx = {
    product: { update: async (args: Prisma.ProductUpdateArgs) => { captured = args; return { id: 'p1' } } },
    productVariant: { create: async () => ({ id: 'v1' }), findMany: async () => [] },
  } as unknown as Prisma.TransactionClient
  stubMethod(t, prisma, '$transaction', async (callback: (tx: Prisma.TransactionClient) => Promise<unknown>) => callback(tx))

  for (const collectionIds of [undefined, [], ['c2', 'c3']]) {
    const response = await updateProduct(
      await adminRequest(t, { ...productInput, collectionIds }, 'PATCH'),
      { params: Promise.resolve({ id: 'p1' }) },
    )
    assert.equal(response.status, 200)
    assert.deepEqual(captured?.data.ProductCollection, collectionIds ? {
      deleteMany: { collectionId: { notIn: collectionIds } },
      createMany: { data: collectionIds.map((collectionId) => ({ collectionId })), skipDuplicates: true },
    } : undefined)
  }
})

test('custom categories cannot shadow built-in categories or structural shop routes', () => {
  for (const slug of ['sumky', 'bananky', 'shopery', 'chohly', 'accessories', 'prykrasy', 'group']) {
    assert.equal(CollectionInputSchema.safeParse({ ...input(), slug }).success, false)
  }
})

test('category menu uses direct shop URLs, admin order, translations and Ukrainian fallback', () => {
  const categories = [
    { slug: 'winter-2026', name: 'Зима 2026', nameEn: 'Winter 2026' },
    { slug: '2025', name: '2025', nameEn: null },
  ]
  const links = collectionCategoryLinks(categories, 'en')
  assert.deepEqual(links.map(({ label, href }) => ({ label, href })), [
    { label: 'Winter 2026', href: '/shop/winter-2026' },
    { label: '2025', href: '/shop/2025' },
  ])
  assert.equal(collectionCategoryLinks(categories, 'uk')[0].label, 'Зима 2026')
  assert.deepEqual(collectionCategoryLinks([], 'uk'), [])
})
