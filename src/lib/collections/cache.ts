import { revalidatePath } from 'next/cache'

export function revalidateCollections() {
  revalidatePath('/admin/collections', 'layout')
  revalidatePath('/admin/products', 'layout')
  revalidatePath('/collections', 'layout')
  revalidatePath('/sitemap.xml')
}
