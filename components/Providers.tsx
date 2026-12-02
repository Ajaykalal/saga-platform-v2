'use client'

import React, { useEffect } from 'react'
import { AuthProvider } from '@/lib/context/AuthContext'
import { CartProvider } from '@/lib/context/CartContext'
import CartDrawer from '@/components/CartDrawer'
import FloatingCartBar from '@/components/FloatingCartBar'
import ActiveOrderBottomPill from '@/components/ActiveOrderBottomPill'
import BottomNav from '@/components/BottomNav'
import InstallPwaPrompt from '@/components/InstallPwaPrompt'

export default function Providers({ children }: { children: React.ReactNode }) {
  useEffect(() => {
    if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
      window.addEventListener('load', () => {
        navigator.serviceWorker.register('/sw.js').catch((err) => {
          console.warn('[FoodLo SW] Service worker registration failed:', err)
        })
      })
    }
  }, [])

  return (
    <AuthProvider>
      <CartProvider>
        {children}
        {/* Non-overlapping Floating Stack: above BottomNav on mobile, bottom-right on desktop */}
        <div className="fixed bottom-[64px] md:bottom-6 left-0 right-0 md:left-auto md:right-6 md:w-[390px] z-30 px-3 md:px-0 flex flex-col gap-1.5 pointer-events-none">
          <ActiveOrderBottomPill />
          <FloatingCartBar />
        </div>
        <CartDrawer />
        <BottomNav />
        <InstallPwaPrompt />
      </CartProvider>
    </AuthProvider>
  )
}
