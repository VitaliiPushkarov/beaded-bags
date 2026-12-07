import './globals.css'
import { Analytics } from '@vercel/analytics/next'
import Header from '../components/Header'
import ScrollToTop from '@/components/ScrollToTop'
import CartDrawer from '@/components/cart/CartDrawer'
import Footer from '@/components/Footer'
import { SpeedInsights } from '@vercel/speed-insights/next'
import Script from 'next/script'
import type { Metadata } from 'next'
import { LocaleProvider } from '@/lib/i18n'
import { getRequestLocale } from '@/lib/server-locale'
import type { Locale } from '@/lib/locale'
import { getSiteUrl, toAbsoluteUrl } from '@/lib/site-url'
import { getCollectionNavigation } from '@/lib/collections/repository'

function metadataByLocale(locale: Locale): Metadata {
  const siteUrl = getSiteUrl(locale)
  const isEn = locale === 'en'
  const title = isEn
    ? 'GERDAN - Handmade Beaded Bags, Shoppers and Accessories'
    : 'GERDAN — Сумки з бісеру, шопери та аксесуари ручної роботи'
  const description = isEn
    ? 'GERDAN online store - modern handmade beaded bags, shoppers and accessories.'
    : 'Інтернет-магазин GERDAN — сучасні сумки з бісеру, шопери та аксесуари ручної роботи. Український бренд із душею.'
  const ogDescription = isEn
    ? 'Modern handmade accessories from GERDAN.'
    : 'Сучасні аксесуари ручної роботи. Купуйте українське — підтримуйте ремесло.'

  return {
    title: {
      default: title,
      template: '%s | GERDAN',
    },
    description,
    metadataBase: new URL(siteUrl),
    robots: {
      index: true,
      follow: true,
    },
    openGraph: {
      title,
      description: ogDescription,
      url: siteUrl,
      siteName: 'GERDAN',
      locale: isEn ? 'en_US' : 'uk_UA',
      type: 'website',
      images: [toAbsoluteUrl('/icon1.png', locale)],
    },
    twitter: {
      card: 'summary_large_image',
      title,
      description: ogDescription,
      images: [toAbsoluteUrl('/icon1.png', locale)],
    },
  }
}

export async function generateMetadata(): Promise<Metadata> {
  const locale = await getRequestLocale()
  return metadataByLocale(locale)
}

export default async function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const locale = await getRequestLocale()
  const siteUrl = getSiteUrl(locale)
  const collections = await getCollectionNavigation()
  const websiteJsonLd = {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    name: 'GERDAN',
    url: siteUrl,
    potentialAction: {
      '@type': 'SearchAction',
      target: `${siteUrl}/shop?q={search_term_string}`,
      'query-input': 'required name=search_term_string',
    },
  }

  return (
    <html lang={locale}>
      <head>
        <link rel="icon" href="/favicon.ico" sizes="any" />
        {/* Preload the primary body font so text swaps from the fallback
            sooner and the swap flash is reduced. crossOrigin is required for
            the preload to match the CSS @font-face fetch (avoids a double
            download). Only the most-used weight is preloaded to avoid
            competing with the LCP image. */}
        <link
          rel="preload"
          href="/fonts/fixel/FixelText/FixelText-Regular.woff2"
          as="font"
          type="font/woff2"
          crossOrigin="anonymous"
        />
        {/* JSON-LD WebSite */}
        <script
          type="application/ld+json"
          suppressHydrationWarning
          dangerouslySetInnerHTML={{ __html: JSON.stringify(websiteJsonLd) }}
        />
        {/* Google Tag Manager */}
        <Script id="gtm" strategy="afterInteractive">
          {`(function(w,d,s,l,i){w[l]=w[l]||[];w[l].push({'gtm.start':
new Date().getTime(),event:'gtm.js'});var f=d.getElementsByTagName(s)[0],
j=d.createElement(s),dl=l!='dataLayer'?'&l='+l:'';j.async=true;j.src=
'https://www.googletagmanager.com/gtm.js?id='+i+dl;f.parentNode.insertBefore(j,f);
})(window,document,'script','dataLayer','GTM-PDGBFQDW');`}
        </Script>
        {/* Google Tag Manager */}
      </head>

      <body className="min-h-screen text-gray-900 antialiased bg-white font-fixel">
        <LocaleProvider locale={locale}>
          {/* Google Tag Manager (noscript) */}
          <noscript>
            <iframe
              src="https://www.googletagmanager.com/ns.html?id=GTM-PDGBFQDW"
              height="0"
              width="0"
              style={{ display: 'none', visibility: 'hidden' }}
            />
          </noscript>

          <SpeedInsights />
          <ScrollToTop />
          <Header collections={collections} />
          <main className="max-w-full mx-auto">{children}</main>
          <Analytics />
          <CartDrawer />
          <Footer />
        </LocaleProvider>
      </body>
    </html>
  )
}
