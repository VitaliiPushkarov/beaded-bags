import { z } from 'zod'
import { getShopCategoryConfig } from '@/lib/shop-taxonomy'

export const CollectionIdsSchema = z.array(z.string().trim().min(1)).max(500)
  .transform((ids) => [...new Set(ids)])

export const CollectionInputSchema = z.object({
  name: z.string().trim().min(1, 'Вкажіть назву колекції').max(150),
  nameEn: z.string().trim().max(150).default(''),
  slug: z.string().trim().min(1).max(150)
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'URL: латинські літери, цифри та дефіси')
    .refine((slug) => slug !== 'group' && !getShopCategoryConfig(slug), 'Цей URL вже зайнятий категорією каталогу'),
  intro: z.string().trim().max(10000).default(''),
  introEn: z.string().trim().max(10000).default(''),
  metaTitle: z.string().trim().max(250).default(''),
  metaDescription: z.string().trim().max(1000).default(''),
  isPublished: z.boolean().default(false),
  isIndexable: z.boolean().default(true),
  sort: z.number().int().min(0).max(100000).default(0),
  productIds: CollectionIdsSchema,
})

export type CollectionInput = z.infer<typeof CollectionInputSchema>

export function collectionError(error: unknown) {
  const code = error && typeof error === 'object' && 'code' in error ? error.code : null
  if (code === 'P2002') return { status: 409, error: 'Колекція з таким URL вже існує' }
  if (code === 'P2025') return { status: 404, error: 'Колекцію або вибраний товар не знайдено. Оновіть сторінку.' }
  if (code === 'P2003') return { status: 400, error: 'Вибраний товар або колекція більше не існує. Оновіть сторінку.' }
  if (error instanceof SyntaxError) return { status: 400, error: 'Некоректний запит' }
  return { status: 500, error: 'Не вдалося зберегти зміни. Спробуйте ще раз.' }
}
