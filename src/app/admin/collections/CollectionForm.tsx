'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useState, type FormEvent } from 'react'
import type { CollectionInput } from '@/lib/collections/input'
import CollectionProductsPicker, { type CollectionProductOption } from './CollectionProductsPicker'

const EMPTY_COLLECTION: CollectionInput = {
  name: '', nameEn: '', slug: '', intro: '', introEn: '', metaTitle: '', metaDescription: '',
  isPublished: false, isIndexable: true, sort: 0, productIds: [],
}

export default function CollectionForm({ initial, products }: {
  initial?: CollectionInput & { id: string }
  products: CollectionProductOption[]
}) {
  const router = useRouter()
  const [values, setValues] = useState<CollectionInput>(initial ?? EMPTY_COLLECTION)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setBusy(true)
    setError('')
    try {
      const response = await fetch(initial ? `/api/admin/collections/${initial.id}` : '/api/admin/collections', {
        method: initial ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(values),
      })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || 'Не вдалося зберегти колекцію')
      router.push('/admin/collections')
      router.refresh()
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Помилка збереження')
    } finally {
      setBusy(false)
    }
  }

  async function remove() {
    if (!initial || !window.confirm('Видалити колекцію? Самі товари залишаться в каталозі.')) return
    setBusy(true)
    setError('')
    try {
      const response = await fetch(`/api/admin/collections/${initial.id}`, { method: 'DELETE' })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || 'Не вдалося видалити колекцію')
      router.push('/admin/collections')
      router.refresh()
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Помилка видалення')
    } finally {
      setBusy(false)
    }
  }

  const inputClass = 'mt-1 w-full rounded border border-slate-300 px-3 py-2'
  return (
    <form onSubmit={submit} className="max-w-4xl space-y-6">
      <fieldset disabled={busy} className="space-y-6 disabled:opacity-60">
        <div className="grid gap-4 rounded-lg border bg-white p-4 sm:grid-cols-2">
          <label className="text-sm font-medium">Назва
            <input required maxLength={150} value={values.name} onChange={(event) => setValues({ ...values, name: event.target.value })} placeholder="Літо 2026" className={inputClass} />
          </label>
          <label className="text-sm font-medium">Назва (EN)
            <input maxLength={150} value={values.nameEn} onChange={(event) => setValues({ ...values, nameEn: event.target.value })} placeholder="Summer 2026" className={inputClass} />
          </label>
          <label className="text-sm font-medium">URL колекції
            <input required maxLength={150} pattern="[a-z0-9]+(-[a-z0-9]+)*" title="Латинські літери, цифри та дефіси" value={values.slug} onChange={(event) => setValues({ ...values, slug: event.target.value })} placeholder="summer-2026" className={inputClass} />
            <span className="mt-1 block font-normal text-slate-500">/collections/{values.slug || 'summer-2026'}</span>
          </label>
          <label className="text-sm font-medium">Порядок у списку колекцій
            <input type="number" required min={0} max={100000} value={values.sort} onChange={(event) => setValues({ ...values, sort: Number(event.target.value) })} className={inputClass} />
          </label>
          <label className="text-sm font-medium">Опис
            <textarea rows={4} maxLength={10000} value={values.intro} onChange={(event) => setValues({ ...values, intro: event.target.value })} className={inputClass} />
          </label>
          <label className="text-sm font-medium">Опис (EN)
            <textarea rows={4} maxLength={10000} value={values.introEn} onChange={(event) => setValues({ ...values, introEn: event.target.value })} className={inputClass} />
          </label>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={values.isPublished} onChange={(event) => setValues({ ...values, isPublished: event.target.checked })} />Опублікована на сайті</label>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={values.isIndexable} onChange={(event) => setValues({ ...values, isIndexable: event.target.checked })} />Дозволити індексацію пошуковими системами</label>
        </div>
        <CollectionProductsPicker products={products} value={values.productIds} onChange={(productIds) => setValues({ ...values, productIds })} />
        <details className="rounded-lg border bg-white p-4">
          <summary className="cursor-pointer font-medium">Налаштування SEO</summary>
          <div className="mt-4 space-y-4">
            <label className="block text-sm">Заголовок сторінки (meta title)<input maxLength={250} value={values.metaTitle} onChange={(event) => setValues({ ...values, metaTitle: event.target.value })} className={inputClass} /></label>
            <label className="block text-sm">Опис для пошуку (meta description)<textarea rows={3} maxLength={1000} value={values.metaDescription} onChange={(event) => setValues({ ...values, metaDescription: event.target.value })} className={inputClass} /></label>
          </div>
        </details>
      </fieldset>
      {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" disabled={busy} className="rounded bg-slate-900 px-4 py-2 text-sm text-white disabled:opacity-50">{busy ? 'Зачекайте…' : 'Зберегти колекцію'}</button>
        <Link href="/admin/collections" className="text-sm underline">Скасувати</Link>
        {initial && <button type="button" disabled={busy} onClick={remove} className="ml-auto rounded border border-red-300 px-4 py-2 text-sm text-red-700 disabled:opacity-50">Видалити колекцію</button>}
      </div>
    </form>
  )
}
