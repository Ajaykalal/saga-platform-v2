'use client'

import React from 'react'
import { usePathname } from 'next/navigation'
import { ShoppingBag, ArrowRight } from 'lucide-react'
import { useCart } from '@/lib/context/CartContext'

export default function FloatingCartBar() {
  const pathname = usePathname()
  const { totalItems, subtotal, deliveryFee, platformFee, grandTotal, openCart, activeCafe, minOrderValue, isBelowMinimumOrder, amountNeededForMinimum } = useCart()

  // Cleanly hide floating cart bar on portal views, tracking screens, and login
  const isPortal =
    pathname.startsWith('/merchant') ||
    pathname.startsWith('/rider') ||
    pathname.startsWith('/admin') ||
    pathname.startsWith('/orders/') ||
    pathname.startsWith('/login')

  if (totalItems === 0 || isPortal) return null

  return (
    <div className="w-full max-w-md mx-auto pointer-events-auto animate-slideUp">
      <div
        onClick={openCart}
        className="bg-emerald-600 hover:bg-emerald-700 text-white rounded-2xl p-3 sm:px-4 flex items-center justify-between gap-2.5 shadow-[0px_10px_30px_rgba(16,185,129,0.3)] cursor-pointer tap-feedback border border-emerald-500/40 transition-all"
      >
        {/* Left item details */}
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="relative w-10 h-10 rounded-xl bg-white/20 backdrop-blur-md flex items-center justify-center shrink-0">
            <ShoppingBag className="w-5 h-5 text-white" />
            <span className="absolute -top-1.5 -right-1.5 bg-white text-emerald-700 text-[11px] font-extrabold min-w-[18px] h-[18px] px-1 rounded-full flex items-center justify-center shadow-xs">
              {totalItems}
            </span>
          </div>
          <div className="flex flex-col text-left min-w-0">
            <span className="text-xs text-emerald-100 font-medium truncate">
              {isBelowMinimumOrder ? (
                <span className="text-amber-200 font-bold">
                  Add ₹{amountNeededForMinimum.toFixed(0)} for min ₹{minOrderValue}
                </span>
              ) : (
                `${activeCafe?.name || 'FoodLo'} • ${totalItems} ${totalItems === 1 ? 'item' : 'items'}`
              )}
            </span>
            <div className="flex items-baseline gap-1.5">
              <span className="text-base font-extrabold tracking-tight">
                ₹{grandTotal.toFixed(0)}
              </span>
              <span className="text-xs text-emerald-100/90 font-medium whitespace-nowrap">
                (₹{subtotal.toFixed(0)} + ₹{(deliveryFee + platformFee).toFixed(0)} fees)
              </span>
            </div>
          </div>
        </div>

        {/* Right Action */}
        <div className="flex items-center gap-1.5 bg-white text-emerald-700 font-extrabold text-xs uppercase tracking-wider px-3.5 py-2.5 rounded-xl shadow-xs whitespace-nowrap shrink-0">
          <span>{isBelowMinimumOrder ? 'Checkout' : 'View Cart'}</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </div>
      </div>
    </div>
  )
}
