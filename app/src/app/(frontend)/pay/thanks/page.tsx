import type { Metadata } from 'next'
import Link from 'next/link'

import { PixelPurchase, type PurchaseQuery } from '@/components/PixelPurchase'

export const metadata: Metadata = { title: 'Thank you', robots: { index: false, follow: false } }

export default async function PayThanksPage({ searchParams }: { searchParams: Promise<PurchaseQuery> }) {
  return (
    <main id="content">
      <PixelPurchase query={await searchParams} />
      <section className="section">
        <div className="container">
          <div className="section-head">
            <div>
              <span className="eyebrow">Payment</span>
              <h1>Thank you</h1>
            </div>
          </div>
          <p>Thank you, your package is on. A receipt is on its way to your email.</p>
          <p>
            <Link href="/" className="btn">
              Back to the home page
            </Link>
          </p>
        </div>
      </section>
    </main>
  )
}
