import type { Metadata } from 'next'

import { cn } from '@/lib/utils'
import { GeistMono } from 'geist/font/mono'
import { GeistSans } from 'geist/font/sans'
import React from 'react'

import '@/app/globals.css'

// Root layout of the council dashboard. It is separate from the public site layout
// (no public header/footer) and must never import from `@/site`.
export default function CouncilRootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html className={cn(GeistSans.variable, GeistMono.variable)} lang="en" suppressHydrationWarning>
      <body>{children}</body>
    </html>
  )
}

export const metadata: Metadata = {
  title: 'PF council dashboard',
  robots: { index: false, follow: false },
}
