'use client'

import React, { useState, useEffect } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { Bike, ChefHat, Package, Clock, ChevronRight } from 'lucide-react'
import { getOrdersForUser, SAGA_ORDERS_EVENT } from '@/lib/services/orderService'
import { useAuth } from '@/lib/context/AuthContext'
import { useCart } from '@/lib/context/CartContext'
import type { Order } from '@/lib/supabase/types'

export default function ActiveOrderBottomPill() {
  const pathname = usePathname()
  const { user } = useAuth()
  const { totalItems } = useCart()
  const [activeOrder, setActiveOrder] = useState<Order | null>(null)

  // Hide cleanly on portals, /orders views, /profile (where orders live), and /login
  const isHidden =
    pathname.startsWith('/merchant') ||
    pathname.startsWith('/rider') ||
    pathname.startsWith('/admin') ||
    pathname.startsWith('/orders') ||
    pathname.startsWith('/profile') ||
    pathname.startsWith('/login')

  useEffect(() => {
    const checkActiveOrders = () => {
      const orders = getOrdersForUser(user)
      const found =
        orders.find((o) =>
          ['placed', 'confirmed', 'preparing', 'ready_for_pickup', 'out_for_delivery'].includes(
            o.status
          )
        ) || null
      setActiveOrder(found)
    }

    checkActiveOrders()
    window.addEventListener(SAGA_ORDERS_EVENT, checkActiveOrders)
    window.addEventListener('storage', checkActiveOrders)

    return () => {
      window.removeEventListener(SAGA_ORDERS_EVENT, checkActiveOrders)
      window.removeEventListener('storage', checkActiveOrders)
    }
  }, [user])

  if (!activeOrder || isHidden || totalItems > 0) return null

  // Dynamic status text and icon
  const getStatusInfo = () => {
    switch (activeOrder.status) {
      case 'out_for_delivery':
        return {
          icon: Bike,
          statusBadge: 'Active Order',
          subText: 'Rider is on the way',
        }
      case 'ready_for_pickup':
        return {
          icon: Package,
          statusBadge: 'Food Packed',
          subText: 'Ready for rider pickup',
        }
      case 'preparing':
        return {
          icon: ChefHat,
          statusBadge: 'Cooking',
          subText: 'Kitchen is preparing your food',
        }
      case 'placed':
      case 'confirmed':
      default:
        return {
          icon: Clock,
          statusBadge: 'Placed',
          subText: 'Confirmed • Starting soon',
        }
    }
  }

  const { icon: StatusIcon, statusBadge, subText } = getStatusInfo()

  const isCompactWithCart = totalItems > 0

  return (
    <div className="w-full max-w-md mx-auto pointer-events-auto animate-slideIn">
      <Link
        href={`/orders/${activeOrder.id}`}
        className={`bg-slate-900 hover:bg-slate-800 text-white rounded-2xl flex items-center justify-between gap-2 shadow-[0px_8px_28px_rgba(15,23,42,0.35)] border border-slate-700 cursor-pointer tap-feedback transition-all group ${
          isCompactWithCart ? 'p-2 px-3' : 'p-2.5 sm:p-3 px-3.5 sm:px-4'
        }`}
      >
        {/* Left: Icon & Order Status */}
        <div className="flex items-center gap-2.5 min-w-0">
          <div
            className={`relative rounded-xl bg-emerald-500/20 border border-emerald-500/30 text-emerald-400 flex items-center justify-center shrink-0 ${
              isCompactWithCart ? 'w-8 h-8' : 'w-9 h-9'
            }`}
          >
            <StatusIcon className={isCompactWithCart ? 'w-4 h-4' : 'w-5 h-5'} />
            <span className="absolute -top-1 -right-1 flex h-2.5 w-2.5">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
              <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-emerald-500" />
            </span>
          </div>

          <div className="min-w-0 text-left">
            <div className="flex items-center gap-1.5 min-w-0">
              <span className="text-xs font-extrabold uppercase tracking-wide bg-emerald-500/20 text-emerald-300 px-2 py-0.5 rounded-full shrink-0">
                {statusBadge}
              </span>
              <span className="text-xs font-mono font-bold text-slate-200 truncate">
                #{activeOrder.order_number}
              </span>
            </div>
            {!isCompactWithCart && (
              <p className="text-xs text-slate-300 font-medium truncate mt-0.5">
                {subText}
              </p>
            )}
          </div>
        </div>

        {/* Right: Track Live CTA Pill */}
        <div
          className={`flex items-center gap-1 bg-emerald-500 text-slate-950 font-extrabold text-xs rounded-xl shadow-xs group-hover:bg-emerald-400 transition-all whitespace-nowrap shrink-0 ${
            isCompactWithCart ? 'px-3 py-1.5 min-h-[34px]' : 'px-3.5 py-2 min-h-[38px]'
          }`}
        >
          <span>Track Live</span>
          <ChevronRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform" />
        </div>
      </Link>
    </div>
  )
}
