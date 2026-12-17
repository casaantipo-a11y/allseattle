'use client'

import type { ReactNode } from 'react'

import { rememberPackage } from '@/lib/chosen-package'
import { pixelCustom } from '@/lib/pixel'

/** "Choose <package>" on /advertise: a plain link that also tells the Meta Pixel which plan was clicked. */
export function ChoosePackageLink({ href, className, name, price, id, children }: { href: string; className: string; name: string; price: number; id: number; children: ReactNode }) {
  return (
    <a
      href={href}
      className={className}
      onClick={() => {
        rememberPackage({ id, name }) // survives login / sign-up on the way to payment
        pixelCustom('ChoosePackage', price > 0 ? { package: name, value: price, currency: 'USD' } : { package: name })
      }}
    >
      {children}
    </a>
  )
}
