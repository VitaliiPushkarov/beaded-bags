import type { Locale } from '@/lib/locale'
import { pickLocalizedText } from '@/lib/localized-product'

export type CollectionNavigationItem = { slug: string; name: string; nameEn: string | null }

export function collectionCategoryLinks(items: CollectionNavigationItem[], locale: Locale) {
  return items.map((item) => ({
    key: `collection-${item.slug}`,
    label: pickLocalizedText(item.name, item.nameEn, locale),
    href: `/shop/${item.slug}`,
  }))
}
