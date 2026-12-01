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
        {/* Non-overlapping Bottom Floating Stack above BottomNav */}
        <div className="fixed bottom-[68px] sm:bottom-[76px] left-0 right-0 z-30 px-3 sm:px-6 flex flex-col gap-2 pointer-events-none">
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
