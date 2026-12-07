import { revalidatePath, revalidateTag } from 'next/cache'

export function revalidateCollections() {
  revalidateTag('collection-navigation', { expire: 0 })
  revalidatePath('/', 'layout')
  revalidatePath('/shop/[category]', 'page')
  revalidatePath('/admin/collections', 'layout')
  revalidatePath('/admin/products', 'layout')
  revalidatePath('/collections', 'layout')
  revalidatePath('/sitemap.xml')
}
