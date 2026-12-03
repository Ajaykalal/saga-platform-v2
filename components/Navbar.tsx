'use client'

import React, { useState } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import {
  Utensils,
  MapPin,
  ShoppingBag,
  Clock,
  User,
  Shield,
  Store,
  Bike,
  ChevronDown,
} from 'lucide-react'
import { useCart } from '@/lib/context/CartContext'
import { useAuth } from '@/lib/context/AuthContext'
import AddressModal from '@/components/AddressModal'

interface NavbarProps {
  cafeName?: string
  deliveryTime?: number
  isOpen?: boolean
  showBack?: boolean
}

export default function Navbar({
  cafeName,
  deliveryTime = 25,
  isOpen = true,
  showBack = false,
}: NavbarProps) {
  const pathname = usePathname()
  const isMerchantPortal = pathname.startsWith('/merchant')
  const { totalItems, grandTotal, openCart, activeAddress, isDeliverable, maxDeliveryRadiusKm } = useCart()
  const { user } = useAuth()
  const [isAddressModalOpen, setIsAddressModalOpen] = useState(false)

  // Keep customer storefront navigation strictly decoupled from internal staff portals
  const portalInfo = React.useMemo(() => {
    if (isMerchantPortal) return { href: '/merchant', label: 'Merchant POS', icon: Store }
    return { href: '/profile', label: 'Account', icon: User }
  }, [isMerchantPortal])

  const PortalIcon = portalInfo.icon

  return (
    <header className="sticky top-0 left-0 w-full max-w-full overflow-x-clip z-40 bg-white/95 backdrop-blur-md border-b border-gray-100 shadow-xs transition-all">
      <div className="max-w-5xl mx-auto px-3 sm:px-6 h-14 sm:h-16 flex items-center justify-between gap-2 sm:gap-3 w-full">
        {/* Brand or Back */}
        <div className="flex items-center gap-2 sm:gap-3 min-w-0 shrink">
          {showBack && (
            <Link
              href="/"
              className="w-10 h-10 rounded-full bg-gray-50 flex items-center justify-center text-gray-700 hover:bg-gray-100 transition-colors tap-feedback shrink-0"
              aria-label="Back to storefront"
            >
              <svg
                className="w-4 h-4 sm:w-5 sm:h-5"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M15 19l-7-7 7-7"
                />
              </svg>
            </Link>
          )}

          <Link href={isMerchantPortal ? '/merchant' : '/'} className="flex items-center gap-2 group min-w-0 py-1 min-h-[40px]">
            <div className="w-9 h-9 rounded-xl bg-emerald-600 text-white flex items-center justify-center shadow-xs group-hover:bg-emerald-700 transition-colors shrink-0">
              <Utensils className="w-4 h-4 sm:w-5 sm:h-5 text-white" />
            </div>
            <div className="flex flex-col min-w-0">
              <span className="font-extrabold text-sm sm:text-lg tracking-tight text-gray-900 leading-tight truncate max-w-[115px] sm:max-w-[240px]">
                {cafeName ? cafeName : 'FoodLo'}
              </span>
              <span className="text-xs font-medium text-emerald-600 flex items-center gap-1 truncate max-w-[140px] sm:max-w-none">
                <MapPin className="w-3 h-3 text-emerald-500 shrink-0 hidden sm:inline" />
                <span>{isMerchantPortal ? 'Kitchen POS' : 'Sagwara'}</span>
              </span>
            </div>
          </Link>
        </div>

        {/* Right Status & Actions */}
        <div className="flex items-center gap-1.5 sm:gap-2.5 min-w-0 shrink-0 max-w-[62%] sm:max-w-none">
          {/* Desktop Quick Nav Links (BottomNav is hidden on desktop) */}
          {!isMerchantPortal && (
            <nav aria-label="Primary Navigation" className="hidden md:flex items-center gap-1 mr-1">
              <Link
                href="/"
                className={`px-3 py-1.5 rounded-full text-xs font-bold transition-colors ${
                  pathname === '/'
                    ? 'bg-emerald-600 text-white'
                    : 'text-slate-600 hover:text-emerald-700 hover:bg-emerald-50'
                }`}
              >
                Home
              </Link>
              <Link
                href="/menu"
                className={`px-3 py-1.5 rounded-full text-xs font-bold transition-colors ${
                  pathname === '/menu' || pathname.startsWith('/cafe/')
                    ? 'bg-emerald-600 text-white'
                    : 'text-slate-600 hover:text-emerald-700 hover:bg-emerald-50'
                }`}
              >
                Menu
              </Link>
              <Link
                href="/orders"
                className={`px-3 py-1.5 rounded-full text-xs font-bold transition-colors ${
                  pathname.startsWith('/orders')
                    ? 'bg-emerald-600 text-white'
                    : 'text-slate-600 hover:text-emerald-700 hover:bg-emerald-50'
                }`}
              >
                Orders
              </Link>
            </nav>
          )}

          {/* Active Delivery Address Pill (Hidden on mobile sub-pages with showBack so cafe name stays legible) */}
          {!isMerchantPortal && (
            <button
              type="button"
              onClick={() => setIsAddressModalOpen(true)}
              className={`${
                showBack ? 'hidden sm:flex' : 'flex'
              } items-center gap-1 sm:gap-1.5 px-2.5 sm:px-3 py-1.5 min-h-[40px] rounded-full border transition-all text-xs font-semibold cursor-pointer min-w-0 max-w-[155px] sm:max-w-[230px] ${
                activeAddress && !isDeliverable
                  ? 'bg-red-50 hover:bg-red-100 text-red-800 border-red-300'
                  : 'bg-slate-50 hover:bg-emerald-50 text-slate-700 hover:text-emerald-800 border-slate-200 hover:border-emerald-300'
              }`}
              title={activeAddress && !isDeliverable ? `Outside ${maxDeliveryRadiusKm} km range — tap to change` : 'Change Delivery Address'}
            >
              <MapPin className={`w-3.5 h-3.5 shrink-0 ${activeAddress && !isDeliverable ? 'text-red-600' : 'text-emerald-600'}`} />
              <span className="truncate text-xs">
                {activeAddress ? (
                  <>
                    <strong className={activeAddress && !isDeliverable ? 'text-red-900' : 'text-slate-900'}>
                      {activeAddress.label}:
                    </strong>{' '}
                    {!isDeliverable ? `Beyond ${maxDeliveryRadiusKm} km` : activeAddress.area_street?.split(',')[0] || 'Sagwara'}
                  </>
                ) : (
                  <strong className="text-slate-900">Sagwara • Set Area</strong>
                )}
              </span>
              <ChevronDown className="w-3 h-3 text-slate-400 shrink-0" />
            </button>
          )}

          {/* Merchant Storefront quick link when on /merchant */}
          {isMerchantPortal && (
            <Link
              href="/"
              className="flex items-center gap-1 px-3 py-1.5 min-h-[40px] rounded-full bg-slate-50 hover:bg-emerald-50 text-slate-700 hover:text-emerald-800 border border-slate-200 transition-all text-xs font-bold whitespace-nowrap shrink-0"
            >
              <span>Customer App</span>
            </Link>
          )}

          {/* Operating Status Pill */}
          <div className="hidden md:flex items-center gap-2 px-3 py-1.5 bg-emerald-50 border border-emerald-100 rounded-full">
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
            <span className="text-xs font-semibold text-emerald-700">
              {isOpen ? 'Open Now' : 'Closed'}
            </span>
            {!isMerchantPortal && (
              <>
                <span className="text-gray-300">•</span>
                <span className="text-xs text-gray-500 flex items-center gap-1">
                  <Clock className="w-3 h-3 text-gray-400" />
                  {deliveryTime} min
                </span>
              </>
            )}
          </div>

          {/* Role Portal / Account Link */}
          <Link
            href={portalInfo.href}
            className="flex items-center justify-center gap-1.5 min-w-[40px] min-h-[40px] px-2.5 sm:px-3 py-1.5 rounded-full bg-slate-50 hover:bg-emerald-50 text-slate-700 hover:text-emerald-700 border border-slate-200 hover:border-emerald-200 transition-all text-xs font-bold tap-feedback shrink-0"
            title={portalInfo.label}
            aria-label={portalInfo.label}
          >
            <PortalIcon className="w-4 h-4 text-emerald-600" />
            <span className="hidden md:inline">{portalInfo.label}</span>
          </Link>

          {/* Desktop Cart Trigger (Mobile uses BottomNav + FloatingCartBar to avoid cramped 375px header) */}
          {!isMerchantPortal && (
            <button
              onClick={openCart}
              className="relative hidden sm:flex items-center justify-center gap-1.5 min-w-[40px] min-h-[40px] px-3.5 py-1.5 rounded-full bg-gray-50 hover:bg-emerald-50 hover:text-emerald-700 border border-gray-200 hover:border-emerald-200 transition-all tap-feedback cursor-pointer shrink-0"
              aria-label="View Cart"
            >
              <div className="relative">
                <ShoppingBag className="w-4 h-4 sm:w-5 sm:h-5 text-emerald-600" />
                {totalItems > 0 && (
                  <span className="absolute -top-2 -right-2 bg-emerald-600 text-white text-xs font-bold min-w-[18px] h-[18px] px-1 rounded-full flex items-center justify-center animate-scaleIn">
                    {totalItems}
                  </span>
                )}
              </div>
              {totalItems > 0 ? (
                <span className="text-xs font-bold text-gray-900 hidden sm:inline">
                  ₹{grandTotal}
                </span>
              ) : (
                <span className="text-xs font-semibold text-gray-700 hidden sm:inline">
                  Cart
                </span>
              )}
            </button>
          )}
        </div>
      </div>

      {/* Delivery Address Management Modal */}
      <AddressModal
        isOpen={isAddressModalOpen}
        onClose={() => setIsAddressModalOpen(false)}
      />
    </header>
  )
}
