'use client'

import { useState } from 'react'
import type { ProductStatus } from '@prisma/client'

export type CollectionProductOption = { id: string; name: string; slug: string; status: ProductStatus }

export default function CollectionProductsPicker({ products, value, onChange }: {
  products: CollectionProductOption[]
  value: string[]
  onChange: (ids: string[]) => void
}) {
  const [search, setSearch] = useState('')
  const byId = new Map(products.map((product) => [product.id, product]))
  const selected = new Set(value)
  const query = search.trim().toLocaleLowerCase()
  const matches = products.filter((product) =>
    `${product.name} ${product.slug}`.toLocaleLowerCase().includes(query),
  )

  function move(index: number, direction: number) {
    const next = [...value]
    ;[next[index], next[index + direction]] = [next[index + direction], next[index]]
    onChange(next)
  }

  return (
    <fieldset className="space-y-3 rounded-lg border bg-white p-4">
      <legend className="px-1 font-medium">Товари в колекції ({value.length})</legend>
      <p className="text-sm text-slate-600">Товар може входити до кількох колекцій. Покупці бачать лише опубліковані товари.</p>
      {value.length > 0 && (
        <ol className="max-h-72 space-y-2 overflow-y-auto">
          {value.map((id, index) => (
            <li key={id} className="flex items-center gap-2 rounded bg-slate-50 p-2 text-sm">
              <span className="min-w-0 flex-1">{index + 1}. {byId.get(id)?.name ?? id}</span>
              <button type="button" aria-label="Перемістити вгору" disabled={index === 0} onClick={() => move(index, -1)} className="rounded border px-2 py-1 disabled:opacity-30">↑</button>
              <button type="button" aria-label="Перемістити вниз" disabled={index === value.length - 1} onClick={() => move(index, 1)} className="rounded border px-2 py-1 disabled:opacity-30">↓</button>
              <button type="button" aria-label={`Прибрати ${byId.get(id)?.name ?? 'товар'}`} onClick={() => onChange(value.filter((item) => item !== id))} className="rounded border px-2 py-1">×</button>
            </li>
          ))}
        </ol>
      )}
      <label className="block text-sm">
        Пошук товарів
        <input type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Назва або URL товару" className="mt-1 w-full rounded border px-3 py-2" />
      </label>
      <div className="max-h-80 overflow-y-auto divide-y rounded border">
        {matches.map((product) => (
          <label key={product.id} className="flex cursor-pointer items-center gap-3 p-3 text-sm">
            <input type="checkbox" checked={selected.has(product.id)} onChange={(event) => onChange(event.target.checked ? [...value, product.id] : value.filter((id) => id !== product.id))} />
            <span className="flex-1">{product.name}<span className="block text-xs text-slate-500">{product.slug}</span></span>
            {product.status !== 'PUBLISHED' && <span className="text-xs text-slate-500">{product.status === 'DRAFT' ? 'Чернетка' : 'Архів'}</span>}
          </label>
        ))}
        {matches.length === 0 && <p className="p-4 text-sm text-slate-500">Товарів не знайдено</p>}
      </div>
    </fieldset>
  )
}
