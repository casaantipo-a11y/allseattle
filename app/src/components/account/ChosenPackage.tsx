'use client'

import Link from 'next/link'
import { useEffect } from 'react'

import { forgetChosenPackage, rememberPackage, useChosenPackage } from '@/lib/chosen-package'

export type ChoosablePackage = { id: number; name: string; price: string }

/**
 * "You chose the Luxury package" on My business: what "Choose …" on /advertise picked, from the link
 * (?package=) or from the browser's memory when the way here went through login, sign-up and the confirmation
 * email. It leads on to the next step — pay for a business of the account, or register one first.
 */
export function ChosenPackageNotice({ packages, urlId, businesses }: { packages: ChoosablePackage[]; urlId?: number; businesses: { id: number; name: string }[] }) {
  const fromUrl = packages.find((p) => p.id === urlId)
  const saved = useChosenPackage()
  useEffect(() => {
    if (fromUrl) rememberPackage({ id: fromUrl.id, name: fromUrl.name })
  }, [fromUrl])
  const pkg = fromUrl ?? packages.find((p) => p.id === saved?.id)
  if (!pkg) return null
  return (
    <div className="mb-6 rounded-xl border-2 border-brand-red bg-white p-5" role="status">
      <div>
        You chose the <strong>{pkg.name}</strong> package — {pkg.price}.
      </div>
      {businesses.length ? (
        <div className="mt-4 flex flex-wrap gap-3">
          {businesses.map((b) => (
            <Link key={b.id} href={`/account/business/${b.id}/package?package=${pkg.id}`} className="btn">
              {businesses.length > 1 ? `Continue to payment — ${b.name}` : 'Continue to payment'}
            </Link>
          ))}
        </div>
      ) : (
        <>
          <div className="mt-2 text-sm text-brand-slate">The package belongs to a business. Register yours first, then you can pay.</div>
          <div className="mt-4">
            <Link href="/account/business/new" className="btn">
              Register a business
            </Link>
          </div>
        </>
      )}
    </div>
  )
}

/** On the page after a payment: the choice is spent. */
export function ForgetChosenPackage() {
  useEffect(() => forgetChosenPackage(), [])
  return null
}
