'use client'

import { useEffect, useMemo, useState } from 'react'
import { useSearchParams, useRouter, usePathname } from 'next/navigation'
import ProductsFilter, { CatalogViewSwitch } from './ProductsFilter'
import AppliedChips from './AppliedChips'
import ProductsGrid from './ProductsGrid'
import Breadcrumbs from '../ui/BreadCrumbs'
import type { ProductType } from '@prisma/client'
import { ACTIVE_PRODUCT_TYPES, getColorLabel, getTypeLabel } from '@/lib/labels'
import type { ProductWithVariants as CardProductWithVariants } from '@/app/products/ProductCardLarge'
import {
  hasDiscountedCardVariant,
  isDiscountedCardVariant,
} from '@/lib/product-card-dto'
import { matchAccessorySubcategory } from '@/lib/shop-taxonomy'
import { isInStockStatus, resolveAvailabilityStatus } from '@/lib/availability'
import { useLocale, useT } from '@/lib/i18n'
import { pickLocalizedMoney, pickLocalizedText } from '@/lib/localized-product'

export type UIFilters = {
  q: string
  inStock: boolean
  onSale: boolean
  group: '' | 'BEADS' | 'WEAVING'
  bagTypes: '' | ProductType
  accessorySubcategory: string
  color: string
  min: string
  max: string
  sortBase: '' | 'new' | 'popular'
  sortPrice: '' | 'asc' | 'desc'
}

const DEFAULT_FILTERS: UIFilters = {
  q: '',
  inStock: false,
  onSale: false,
  group: '',
  bagTypes: '',
  accessorySubcategory: '',
  color: '',
  min: '',
  max: '',
  sortBase: '',
  sortPrice: '',
}

type ProductWithVariants = CardProductWithVariants
const EMPTY_SUBCATEGORY_OPTIONS: Array<{ value: string; label: string }> = []

/**
 * Режим показу каталогу. Це не фільтр: він нічого не відсіює, лише вирішує,
 * чи одна картка = один товар (свотчі всередині), чи один варіант.
 */
export type CatalogView = 'products' | 'variants'
const VIEW_QUERY_KEY = 'view'

function localizedProductName(p: ProductWithVariants, locale: 'uk' | 'en') {
  return pickLocalizedText(p.name, p.nameEn, locale)
}

function localizedVariantColor(
  v: ProductWithVariants['variants'][number],
  locale: 'uk' | 'en',
) {
  return pickLocalizedText(v.color, v.colorEn, locale)
}

function getComparablePrices(p: ProductWithVariants, locale: 'uk' | 'en') {
  const list: number[] = []
  const hasProductPrice =
    typeof p.basePriceUAH === 'number' || typeof p.basePriceUSD === 'number'
  if (hasProductPrice) {
    list.push(
      pickLocalizedMoney({
        locale,
        priceUAH: p.basePriceUAH,
        priceUSD: p.basePriceUSD,
      }).amount,
    )
  }
  p.variants?.forEach((v) => {
    const hasVariantPrice =
      typeof v.priceUAH === 'number' || typeof v.priceUSD === 'number'
    if (!hasVariantPrice) return
    list.push(
      pickLocalizedMoney({
        locale,
        priceUAH: v.priceUAH,
        priceUSD: v.priceUSD,
      }).amount,
    )
  })
  return list
}

function getMinPrice(p: ProductWithVariants, locale: 'uk' | 'en') {
  const list = getComparablePrices(p, locale)
  return list.length ? Math.min(...list) : 0
}

function getVariantPrice(
  p: ProductWithVariants,
  v: ProductWithVariants['variants'][number],
  locale: 'uk' | 'en',
) {
  // Той самий фолбек, що й у картці: ціна варіанту, інакше базова ціна товару.
  return pickLocalizedMoney({
    locale,
    priceUAH: v.priceUAH ?? p.basePriceUAH,
    priceUSD: v.priceUSD ?? p.basePriceUSD,
  }).amount
}

/**
 * Розгортає кожен товар у стільки карток, скільки в нього варіантів.
 * Варіанти лишаються згрупованими біля свого товару — глобальний порядок
 * товарів не змінюється, сортується лише всередині групи.
 *
 * Якщо активний фільтр кольору, показуємо тільки варіанти цього кольору:
 * інакше запит «покажи рожеве» повертав би всі кольори кожної моделі.
 *
 * У Sale-контексті так само лишаємо тільки варіанти зі знижкою: окрема картка
 * на повну ціну серед розпродажу читається як помилка.
 */
function expandToVariants(
  products: ProductWithVariants[],
  locale: 'uk' | 'en',
  sortPrice: UIFilters['sortPrice'],
  color: string,
  discountedOnly: boolean,
): ProductWithVariants[] {
  const out: ProductWithVariants[] = []

  for (const p of products) {
    const all = p.variants ?? []
    const byColor = color
      ? all.filter((v) => localizedVariantColor(v, locale) === color)
      : all
    const matching = discountedOnly
      ? byColor.filter((v) => isDiscountedCardVariant(p, v))
      : byColor
    // фолбек: товар потрапив у список, але жоден варіант не збігся за міткою
    const variants = matching.length ? matching : all

    if (variants.length <= 1) {
      out.push(variants === all ? p : { ...p, variants })
      continue
    }

    const ordered = sortPrice
      ? [...variants].sort((a, b) => {
          const d =
            getVariantPrice(p, a, locale) - getVariantPrice(p, b, locale)
          return sortPrice === 'asc' ? d : -d
        })
      : variants

    for (const v of ordered) {
      out.push({ ...p, variants: [v] })
    }
  }

  return out
}

function isInStock(p: ProductWithVariants) {
  // Variant-first stock model:
  // - If variants exist, stock is true only when at least one variant is in stock.
  // - Only fall back to product-level inStock for products without variants.
  if (p.variants && p.variants.length > 0) {
    return p.variants.some((v) =>
      isInStockStatus(
        resolveAvailabilityStatus({
          availabilityStatus: (v as any).availabilityStatus,
          inStock: v.inStock,
        }),
      ),
    )
  }
  return p.inStock === true
}

function withOnlyInStockVariants(
  p: ProductWithVariants,
): ProductWithVariants | null {
  // If there are no variants, keep the product intact (product-level stock applies).
  if (!p.variants || p.variants.length === 0) return p

  const nextVariants = p.variants.filter((v) =>
    isInStockStatus(
      resolveAvailabilityStatus({
        availabilityStatus: (v as any).availabilityStatus,
        inStock: v.inStock,
      }),
    ),
  )

  // If no variants are in stock — drop the product from the in-stock view
  if (nextVariants.length === 0) return null

  // Return a shallow copy so we never mutate `base`
  return { ...(p as any), variants: nextVariants } as ProductWithVariants
}

function matchesGroup(p: ProductWithVariants, group: UIFilters['group']) {
  if (!group) return true
  if (!p.group) return false
  return p.group === group
}

function normalizeGroupParam(v: string | null): UIFilters['group'] {
  if (!v) return ''
  if (v === 'BEADS' || v === 'WEAVING') return v
  if (v === 'Бісер') return 'BEADS'
  if (v === 'Плетіння') return 'WEAVING'
  return ''
}

function normalizeTypeParam(value: string | null): UIFilters['bagTypes'] {
  if (!value) return ''
  const raw = value.toUpperCase() as ProductType
  const normalized = raw === 'ORNAMENTS' ? 'ACCESSORY' : raw
  return ACTIVE_PRODUCT_TYPES.includes(normalized) ? normalized : ''
}

function isAccessoryType(type: ProductType | '' | undefined) {
  return type === 'ACCESSORY' || type === 'ORNAMENTS'
}

function matchesSelectedType(
  product: ProductWithVariants,
  selectedType: UIFilters['bagTypes'],
) {
  if (!selectedType) return true
  if (isAccessoryType(selectedType)) {
    return isAccessoryType(product.type)
  }
  return product.type === selectedType
}

function groupLabel(g: UIFilters['group'], locale: 'uk' | 'en'): string {
  if (g === 'BEADS') return locale === 'en' ? 'Beads' : 'Бісер'
  if (g === 'WEAVING') return locale === 'en' ? 'Weaving' : 'Плетіння'
  return ''
}

function normalizeAccessorySubcategoryParam(
  value: string | null,
  options: Array<{ value: string; label: string }> = [],
): string {
  if (!value) return ''
  return options.some((item) => item.value === value) ? value : ''
}

function matchesColor(
  p: ProductWithVariants,
  color: string,
  locale: 'uk' | 'en',
) {
  if (!color) return true

  return !!p.variants?.some((v) => localizedVariantColor(v, locale) === color)
}

function isOnSale(p: ProductWithVariants) {
  // A product is "On sale" if any variant has a positive discount percent.
  return hasDiscountedCardVariant(p)
}

function resetKey(source: UIFilters, key: keyof UIFilters): UIFilters {
  const next: UIFilters = { ...source }

  ;(next as Record<keyof UIFilters, unknown>)[key] = DEFAULT_FILTERS[key]
  return next
}

export default function ProductsContainer({
  initialProducts,
  initialFilters,
  lockedType,
  hideTypeFilter = false,
  lockedGroup,
  accessorySubcategoryOptions,
  title = 'Каталог',
  description,
  breadcrumbs,
  saleOnly = false,
}: {
  initialProducts: ProductWithVariants[]
  initialFilters?: Partial<UIFilters>
  lockedType?: ProductType
  hideTypeFilter?: boolean
  lockedGroup?: UIFilters['group']
  accessorySubcategoryOptions?: Array<{ value: string; label: string }>
  title?: string
  description?: string
  breadcrumbs?: Array<{ label: string; href?: string }>
  /**
   * Сторінка сама по собі є розпродажем (/sale): список уже зібраний зі знижок,
   * тож картки мають відкриватись на знижених варіантах без фільтра «On sale».
   */
  saleOnly?: boolean
}) {
  const locale = useLocale()
  const t = useT()
  // початковий масив
  const [base] = useState<ProductWithVariants[]>(initialProducts)
  const [visible, setVisible] = useState<ProductWithVariants[]>(initialProducts)
  const [loading, setLoading] = useState(false)
  const subcategoryOptions =
    accessorySubcategoryOptions ?? EMPTY_SUBCATEGORY_OPTIONS
  const isLockedAccessoryType = isAccessoryType(lockedType)

  const sp = useSearchParams()
  const router = useRouter()
  const pathname = usePathname()

  // окремий стан для мобільного фільтру замість __mobile у ui
  const [mobileOpen, setMobileOpen] = useState(false)

  // Режим показу живе поза UIFilters: він не бере участі у фільтрації,
  // і так його не треба протягувати крізь apply/removeChip/clearAll.
  const [view, setView] = useState<CatalogView>('products')

  // Режим живе лише в URL — навмисно без localStorage: інакше він перетікав би
  // на інші сторінки каталогу, де користувач його не вмикав.
  // Слухаємо саме sp, а не лише маунт: сторінки каталогу пререндеряться
  // статично, тож searchParams доїжджають уже після гідрації.
  useEffect(() => {
    setView(sp.get(VIEW_QUERY_KEY) === 'variants' ? 'variants' : 'products')
  }, [sp])

  // 1) UI-стан (те, що юзер крутить у формі)
  const [ui, setUI] = useState<UIFilters>(() => ({
    ...DEFAULT_FILTERS,
    ...initialFilters,
    group: lockedGroup ?? (initialFilters?.group as UIFilters['group']) ?? '',
    bagTypes: lockedType ?? (initialFilters?.bagTypes as ProductType) ?? '',
  }))

  // 2) застосовані (те, що реально вплинуло на список)
  const [applied, setApplied] = useState<UIFilters>(() => ({
    ...DEFAULT_FILTERS,
    ...initialFilters,
    group: lockedGroup ?? (initialFilters?.group as UIFilters['group']) ?? '',
    bagTypes: lockedType ?? (initialFilters?.bagTypes as ProductType) ?? '',
  }))

  const [hasApplied, setHasApplied] = useState(
    Boolean(initialFilters && Object.keys(initialFilters).length > 0),
  )
  const [isDirty, setIsDirty] = useState(false)

  // ініціалізація фільтрів з URL (без зациклення)
  useEffect(() => {
    if (lockedType) {
      return
    }

    const t = normalizeTypeParam(sp.get('type'))
    const g = lockedGroup ? '' : normalizeGroupParam(sp.get('group'))
    const s = normalizeAccessorySubcategoryParam(
      sp.get('subcategory'),
      subcategoryOptions,
    )

    setUI((prev) => {
      // не перетираємо вибір юзера і не тригеримо зайві ререндери
      let changed = false
      const next: UIFilters = { ...prev }

      if (!next.bagTypes && t) {
        next.bagTypes = t
        changed = true
      }
      if (!lockedGroup && !next.group && g) {
        next.group = g
        changed = true
      }
      if (
        !next.accessorySubcategory &&
        s &&
        (isLockedAccessoryType || t === 'ACCESSORY')
      ) {
        next.accessorySubcategory = s
        changed = true
      }

      return changed ? next : prev
    })
  }, [sp, lockedType, lockedGroup, subcategoryOptions, isLockedAccessoryType])

  // Єдина точка запису URL: режим показу доклеюється до будь-якого набору
  // фільтрів, щоб apply/clearAll/removeChip його не збивали.
  const replaceUrl = (
    params: URLSearchParams,
    nextView: CatalogView = view,
  ) => {
    if (nextView === 'variants') params.set(VIEW_QUERY_KEY, 'variants')
    else params.delete(VIEW_QUERY_KEY)
    const qs = params.toString()
    router.replace(qs ? `${pathname}?${qs}` : pathname)
  }

  const changeView = (nextView: CatalogView) => {
    if (nextView === view) return
    setView(nextView)
    // зберігаємо вже застосовані фільтри з URL як є
    replaceUrl(new URLSearchParams(sp.toString()), nextView)
  }

  // застосувати
  const apply = () => {
    setLoading(true)

    // якщо тип зафіксований — ми його примусово кладемо в застосовані
    const toApply: UIFilters = lockedType
      ? { ...ui, bagTypes: lockedType, group: lockedGroup ?? ui.group }
      : { ...ui, group: lockedGroup ?? ui.group }

    let arr = [...base]

    // пошук
    if (toApply.q.trim()) {
      const q = toApply.q.trim().toLowerCase()
      arr = arr.filter((p) => {
        const pool = [localizedProductName(p, locale).toLowerCase()]
        p.variants?.forEach((v) => {
          const colorLabel = localizedVariantColor(v, locale)
          if (colorLabel) pool.push(colorLabel.toLowerCase())
        })
        return pool.some((x) => x.includes(q))
      })
    }

    // наявність
    if (toApply.inStock) {
      arr = arr
        .filter(isInStock)
        .map(withOnlyInStockVariants)
        .filter((p): p is ProductWithVariants => Boolean(p))
    }

    // акції (variant-level discount)
    if (toApply.onSale) {
      arr = arr.filter(isOnSale)
    }

    // група
    if (toApply.group) {
      arr = arr.filter((p) => matchesGroup(p, toApply.group))
    }

    // тип
    if (toApply.bagTypes) {
      arr = arr.filter((p) => matchesSelectedType(p, toApply.bagTypes))
    }

    const hasAccessoryContext = isAccessoryType(lockedType ?? toApply.bagTypes)
    if (
      hasAccessoryContext &&
      toApply.accessorySubcategory &&
      subcategoryOptions.length > 0
    ) {
      arr = arr.filter((p) =>
        matchAccessorySubcategory(p, toApply.accessorySubcategory),
      )
    }

    // колір
    if (toApply.color) {
      arr = arr.filter((p) => matchesColor(p, toApply.color, locale))
    }

    // ціна
    const minNum = toApply.min ? Number(toApply.min) || 0 : -Infinity
    const maxNum = toApply.max ? Number(toApply.max) || Infinity : Infinity
    arr = arr.filter((p) => {
      const prices = getComparablePrices(p, locale)
      if (!prices.length) prices.push(0)
      return prices.some((price) => price >= minNum && price <= maxNum)
    })

    // сортування (незалежні контролі)
    // пріоритет: ціна (якщо вибрана) → інакше popular → інакше (new або без) лишаємо порядок як є
    if (toApply.sortPrice === 'asc') {
      arr.sort((a, b) => {
        const d = getMinPrice(a, locale) - getMinPrice(b, locale)
        return d !== 0
          ? d
          : localizedProductName(a, locale).localeCompare(
              localizedProductName(b, locale),
            )
      })
    } else if (toApply.sortPrice === 'desc') {
      arr.sort((a, b) => {
        const d = getMinPrice(b, locale) - getMinPrice(a, locale)
        return d !== 0
          ? d
          : localizedProductName(a, locale).localeCompare(
              localizedProductName(b, locale),
            )
      })
    } else if (toApply.sortBase === 'popular') {
      arr.sort((a, b) =>
        localizedProductName(a, locale).localeCompare(
          localizedProductName(b, locale),
        ),
      )
    }

    setApplied(toApply)
    setHasApplied(true)
    setVisible(arr)
    setIsDirty(false)
    setLoading(false)

    // оновлюємо урл вже з застосованими значеннями
    const params = new URLSearchParams()
    if (toApply.q) params.set('q', toApply.q)
    if (toApply.inStock) params.set('inStock', '1')
    if (toApply.onSale) params.set('onSale', '1')
    if (!lockedType && toApply.bagTypes) params.set('type', toApply.bagTypes)
    if (!lockedGroup && toApply.group) params.set('group', toApply.group)
    if (hasAccessoryContext && toApply.accessorySubcategory) {
      params.set('subcategory', toApply.accessorySubcategory)
    }
    if (toApply.color) params.set('color', toApply.color)
    if (toApply.min) params.set('min', toApply.min)
    if (toApply.max) params.set('max', toApply.max)
    if (toApply.sortBase) params.set('sortBase', toApply.sortBase)
    if (toApply.sortPrice) params.set('sortPrice', toApply.sortPrice)
    replaceUrl(params)

    // закриємо мобільний фільтр після застосування
    setMobileOpen(false)
  }

  const clearAll = () => {
    const next: UIFilters = {
      ...DEFAULT_FILTERS,
      ...(lockedGroup ? { group: lockedGroup } : {}),
      ...(lockedType ? { bagTypes: lockedType } : {}),
    }

    setUI(next)
    setApplied(next)
    setHasApplied(false)
    setIsDirty(false)
    setVisible(base)
    replaceUrl(new URLSearchParams())
  }

  // кольори з продуктів з урахуванням поточних фільтрів
  const colors = useMemo(() => {
    const previewFilters: UIFilters = lockedType
      ? { ...ui, bagTypes: lockedType, group: lockedGroup ?? ui.group }
      : { ...ui, group: lockedGroup ?? ui.group }

    let arr = [...base]

    if (previewFilters.q.trim()) {
      const q = previewFilters.q.trim().toLowerCase()
      arr = arr.filter((p) => {
        const pool = [localizedProductName(p, locale).toLowerCase()]
        p.variants?.forEach((v) => {
          const colorLabel = localizedVariantColor(v, locale)
          if (colorLabel) pool.push(colorLabel.toLowerCase())
        })
        return pool.some((x) => x.includes(q))
      })
    }

    if (previewFilters.inStock) {
      arr = arr
        .filter(isInStock)
        .map(withOnlyInStockVariants)
        .filter((p): p is ProductWithVariants => Boolean(p))
    }

    if (previewFilters.onSale) {
      arr = arr.filter(isOnSale)
    }

    if (previewFilters.group) {
      arr = arr.filter((p) => matchesGroup(p, previewFilters.group))
    }

    if (previewFilters.bagTypes) {
      arr = arr.filter((p) => matchesSelectedType(p, previewFilters.bagTypes))
    }

    const hasAccessoryContext = isAccessoryType(
      lockedType ?? previewFilters.bagTypes,
    )
    if (
      hasAccessoryContext &&
      previewFilters.accessorySubcategory &&
      subcategoryOptions.length > 0
    ) {
      arr = arr.filter((p) =>
        matchAccessorySubcategory(p, previewFilters.accessorySubcategory),
      )
    }

    if (previewFilters.color) {
      arr = arr.filter((p) => matchesColor(p, previewFilters.color, locale))
    }

    const minNum = previewFilters.min
      ? Number(previewFilters.min) || 0
      : -Infinity
    const maxNum = previewFilters.max
      ? Number(previewFilters.max) || Infinity
      : Infinity
    arr = arr.filter((p) => {
      const prices = getComparablePrices(p, locale)
      if (!prices.length) prices.push(0)
      return prices.some((price) => price >= minNum && price <= maxNum)
    })

    const set = new Set<string>()
    for (const p of arr) {
      p.variants?.forEach((v) => {
        const colorLabel = localizedVariantColor(v, locale)
        if (colorLabel) set.add(colorLabel)
      })
    }

    // keep selected color in list until user changes it
    if (ui.color) set.add(ui.color)

    return Array.from(set)
  }, [base, ui, lockedType, lockedGroup, subcategoryOptions, locale])

  // chips (тільки з застосованих)
  const chips = useMemo(() => {
    const out: {
      key: keyof UIFilters | 'price' | 'sortBase' | 'sortPrice'
      label: string
    }[] = []
    if (applied.q.trim()) out.push({ key: 'q', label: `“${applied.q.trim()}”` })
    if (applied.inStock)
      out.push({ key: 'inStock', label: t('В наявності', 'In stock') })
    if (applied.onSale) out.push({ key: 'onSale', label: 'On sale' })
    if (!lockedGroup && applied.group)
      out.push({
        key: 'group',
        label: `${t('Група', 'Group')}: ${groupLabel(applied.group, locale)}`,
      })
    if (!lockedType && applied.bagTypes)
      out.push({
        key: 'bagTypes',
        label: `${t('Тип', 'Type')}: ${getTypeLabel(applied.bagTypes, locale) || applied.bagTypes}`,
      })
    if (
      isAccessoryType(lockedType ?? applied.bagTypes) &&
      applied.accessorySubcategory
    ) {
      const subcategoryLabel = subcategoryOptions.find(
        (item) => item.value === applied.accessorySubcategory,
      )?.label
      out.push({
        key: 'accessorySubcategory',
        label: `${t('Підкатегорія', 'Subcategory')}: ${
          subcategoryLabel || applied.accessorySubcategory
        }`,
      })
    }
    if (applied.color)
      out.push({
        key: 'color',
        label: `${t('Колір', 'Color')}: ${getColorLabel(applied.color, locale) || applied.color}`,
      })
    if (applied.min || applied.max)
      out.push({
        key: 'price',
        label: `${t('Ціна', 'Price')}: ${applied.min || '—'} — ${applied.max || '—'}`,
      })
    if (applied.sortBase) {
      out.push({
        key: 'sortBase',
        label: `${t('Сортування', 'Sorting')}: ${
          applied.sortBase === 'new'
            ? t('Новинки', 'New')
            : t('Популярні', 'Popular')
        }`,
      })
    }
    if (applied.sortPrice) {
      out.push({
        key: 'sortPrice',
        label: `${t('Сортування', 'Sorting')}: ${
          applied.sortPrice === 'asc'
            ? `${t('Ціна', 'Price')} ↑`
            : `${t('Ціна', 'Price')} ↓`
        }`,
      })
    }
    return out
  }, [applied, lockedType, lockedGroup, subcategoryOptions, locale, t])

  const removeChip = (key: string) => {
    let next: UIFilters

    if (key === 'price') {
      next = { ...applied, min: '', max: '' }
    } else if (key === 'sortBase') {
      next = { ...applied, sortBase: '' }
    } else if (key === 'sortPrice') {
      next = { ...applied, sortPrice: '' }
    } else if (key === 'sort') {
      // backward compatibility if something still sends 'sort'
      next = { ...applied, sortBase: '', sortPrice: '' }
    } else {
      const k = key as keyof UIFilters
      next = resetKey(applied, k)
    }

    // якщо тип зафіксований сторінкою — не даємо його прибрати
    if (lockedType && key === 'bagTypes') {
      next.bagTypes = lockedType
    }
    if (lockedGroup && key === 'group') {
      next.group = lockedGroup
    }
    setApplied(next)
    setUI((u) => ({ ...u, ...next }))
    setIsDirty(false)

    // одразу перерахуємо список
    let arr = [...base]

    if (next.q.trim()) {
      const q = next.q.trim().toLowerCase()
      arr = arr.filter((p) => {
        const pool = [localizedProductName(p, locale).toLowerCase()]
        p.variants?.forEach((v) => {
          const colorLabel = localizedVariantColor(v, locale)
          if (colorLabel) pool.push(colorLabel.toLowerCase())
        })
        return pool.some((x) => x.includes(q))
      })
    }

    if (next.inStock)
      arr = arr
        .filter(isInStock)
        .map(withOnlyInStockVariants)
        .filter((p): p is ProductWithVariants => Boolean(p))
    if (next.onSale) arr = arr.filter(isOnSale)
    if (next.group) {
      arr = arr.filter((p) => matchesGroup(p, next.group))
    }
    if (next.bagTypes) {
      arr = arr.filter((p) => matchesSelectedType(p, next.bagTypes))
    }
    const hasAccessoryContext = isAccessoryType(lockedType ?? next.bagTypes)
    if (
      hasAccessoryContext &&
      next.accessorySubcategory &&
      subcategoryOptions.length > 0
    ) {
      arr = arr.filter((p) =>
        matchAccessorySubcategory(p, next.accessorySubcategory),
      )
    }
    if (next.color) {
      arr = arr.filter((p) => matchesColor(p, next.color, locale))
    }

    const minNum = next.min ? Number(next.min) || 0 : -Infinity
    const maxNum = next.max ? Number(next.max) || Infinity : Infinity
    arr = arr.filter((p) => {
      const prices = getComparablePrices(p, locale)
      if (!prices.length) prices.push(0)
      return prices.some((price) => price >= minNum && price <= maxNum)
    })

    setVisible(arr)

    // update URL to reflect the new state (including min/max)
    const params = new URLSearchParams()
    if (next.q) params.set('q', next.q)
    if (next.inStock) params.set('inStock', '1')
    if (next.onSale) params.set('onSale', '1')
    if (!lockedType && next.bagTypes) params.set('type', next.bagTypes)
    if (!lockedGroup && next.group) params.set('group', next.group)
    if (hasAccessoryContext && next.accessorySubcategory) {
      params.set('subcategory', next.accessorySubcategory)
    }
    if (next.color) params.set('color', next.color)
    if (next.min) params.set('min', next.min)
    if (next.max) params.set('max', next.max)
    if (next.sortBase) params.set('sortBase', next.sortBase)
    if (next.sortPrice) params.set('sortPrice', next.sortPrice)
    replaceUrl(params)
  }

  // Sale-контекст: або сторінка розпродажу, або застосований фільтр «On sale».
  const preferDiscounted = saleOnly || applied.onSale

  const displayed = useMemo(
    () =>
      view === 'variants'
        ? expandToVariants(
            visible,
            locale,
            applied.sortPrice,
            applied.color,
            preferDiscounted,
          )
        : visible,
    [view, visible, locale, applied.sortPrice, applied.color, preferDiscounted],
  )

  const shouldShowAccessorySubcategory =
    subcategoryOptions.length > 0 &&
    (isLockedAccessoryType || isAccessoryType(ui.bagTypes))
  const visibleSubcategoryOptions = shouldShowAccessorySubcategory
    ? subcategoryOptions
    : EMPTY_SUBCATEGORY_OPTIONS

  return (
    <div className="max-w-[1440px] mx-auto py-6 px-5 md:px-[50px] 2xl:max-w-full">
      <Breadcrumbs override={breadcrumbs} />
      <div className="flex items-center justify-between md:gap-3 py-4 lg:items-end">
        <h1
          className="min-w-0 flex-1 text-2xl max-lg:truncate lg:flex-none lg:text-3xl"
          title={locale === 'en' && title === 'Каталог' ? 'Catalog' : title}
        >
          {locale === 'en' && title === 'Каталог' ? 'Catalog' : title}
        </h1>
        <div className="flex shrink-0 items-center gap-5 lg:hidden">
          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            className="uppercase whitespace-nowrap text-base"
          >
            {t('Фільтр', 'Filter')} +
          </button>
          <CatalogViewSwitch view={view} onViewChange={changeView} />
        </div>
        <button
          onClick={apply}
          disabled={!isDirty}
          className="hidden lg:inline-flex items-center justify-center px-6 py-2 rounded bg-black text-white hover:bg-[#FF3D8C] transition h-11 w-[275px] disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
        >
          {t('Застосувати', 'Apply')}
        </button>
      </div>

      {description && <p className="mb-6 max-w-3xl whitespace-pre-line text-gray-600">{description}</p>}
      <ProductsFilter
        value={ui}
        onChange={(next) => {
          const sanitized =
            isLockedAccessoryType || isAccessoryType(next.bagTypes)
              ? next
              : { ...next, accessorySubcategory: '' }
          setUI(sanitized)
          setIsDirty(true)
        }}
        colors={colors}
        view={view}
        onViewChange={changeView}
        accessorySubcategoryOptions={visibleSubcategoryOptions}
        showAccessorySubcategory={shouldShowAccessorySubcategory}
        lockType={Boolean(lockedType)}
        hideTypeFilter={hideTypeFilter}
        lockGroup={Boolean(lockedGroup)}
        mobileOpen={mobileOpen}
        onMobileClose={() => setMobileOpen(false)}
        onApply={apply}
      />
      {hasApplied && chips.length > 0 && (
        <AppliedChips chips={chips} onRemove={removeChip} onClear={clearAll} />
      )}
      <ProductsGrid
        products={displayed}
        loading={loading}
        preferredColor={applied.color || undefined}
        expanded={view === 'variants'}
        preferDiscounted={preferDiscounted}
      />
    </div>
  )
}
