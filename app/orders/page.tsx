'use client'

import React, { useState, useEffect } from 'react'
import Link from 'next/link'
import Image from 'next/image'
import Navbar from '@/components/Navbar'
import {
  CheckCircle2,
  ChevronRight,
  ArrowRight,
  RotateCw,
  ShoppingBag,
  Navigation,
  Sparkles,
  Store,
  Bike,
} from 'lucide-react'
import { getOrdersForUser, SAGA_ORDERS_EVENT } from '@/lib/services/orderService'
import { useAuth } from '@/lib/context/AuthContext'
import { SEED_CAFES } from '@/lib/data/mockData'
import { useCart } from '@/lib/context/CartContext'
import type { Order } from '@/lib/supabase/types'

export default function OrdersPage() {
  const { user, isAuthenticated } = useAuth()
  const [orders, setOrders] = useState<Order[]>([])
  const [filter, setFilter] = useState<'all' | 'active' | 'delivered'>('all')
  const { addMultipleItems, openCart } = useCart()

  useEffect(() => {
    // Hydrate & reactively listen to live updates across tabs or status changes
    const handleUpdate = () => {
      setOrders(getOrdersForUser(user))
    }
    handleUpdate()

    window.addEventListener(SAGA_ORDERS_EVENT, handleUpdate)
    window.addEventListener('storage', handleUpdate)

    return () => {
      window.removeEventListener(SAGA_ORDERS_EVENT, handleUpdate)
      window.removeEventListener('storage', handleUpdate)
    }
  }, [user])

  // Partition into Active vs Completed so active orders are never shown twice
  const activeOrders = orders.filter((o) =>
    ['placed', 'confirmed', 'preparing', 'ready_for_pickup', 'out_for_delivery'].includes(o.status)
  )

  const deliveredOrders = orders.filter((o) => o.status === 'delivered')

  const listOrders =
    filter === 'all'
      ? orders.filter(
          (o) =>
            !['placed', 'confirmed', 'preparing', 'ready_for_pickup', 'out_for_delivery'].includes(
              o.status
            )
        )
      : filter === 'active'
      ? activeOrders
      : deliveredOrders

  const handleRepeatOrder = (order: Order) => {
    const cafe = SEED_CAFES.find((c) => c.id === order.cafe_id)
    if (cafe && order.items.length > 0) {
      const entries = order.items.map((item) => ({
        item: {
          id: item.menu_item_id,
          cafe_id: order.cafe_id,
          name: item.name,
          description: '',
          price_inr: item.price_inr,
          category: 'Popular',
          image_url: item.image_url || 'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?w=500',
          is_veg: item.is_veg ?? true,
          is_available: true,
          preparation_time_min: 15,
          tags: [],
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        },
        quantity: item.quantity,
      }))
      const addedDirectly = addMultipleItems(entries, {
        id: cafe.id,
        name: cafe.name,
        slug: cafe.slug,
      })
      if (addedDirectly) {
        openCart()
      }
    }
  }

  const getStatusBadge = (status: Order['status']) => {
    switch (status) {
      case 'placed':
        return (
          <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-100 text-amber-800 flex items-center gap-1">
            <span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse" /> Placed
          </span>
        )
      case 'preparing':
        return (
          <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-purple-100 text-purple-800 flex items-center gap-1">
            <span className="w-1.5 h-1.5 rounded-full bg-purple-500 animate-pulse" /> Kitchen Preparing
          </span>
        )
      case 'ready_for_pickup':
        return (
          <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-100 text-emerald-800 flex items-center gap-1">
            <Sparkles className="w-3 h-3 text-emerald-600" /> Ready for Pickup
          </span>
        )
      case 'out_for_delivery':
        return (
          <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-blue-100 text-blue-800 flex items-center gap-1">
            <Bike className="w-3 h-3 text-blue-600" /> Out for Delivery
          </span>
        )
      case 'delivered':
        return (
          <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-slate-100 text-slate-700 flex items-center gap-1">
            <CheckCircle2 className="w-3 h-3 text-emerald-600" /> Delivered
          </span>
        )
      default:
        return (
          <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-slate-100 text-slate-600">
            {status}
          </span>
        )
    }
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 font-sans pb-48 md:pb-16">
      <Navbar />

      <main className="max-w-4xl mx-auto px-4 sm:px-6 py-6 space-y-6">
        {/* Title & Page Header */}
        <div>
          <h1 className="text-2xl font-black text-slate-900 tracking-tight">Your Orders</h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            Track live cooking, delivery rider arrival, and past orders.
          </p>
        </div>

        {!isAuthenticated ? (
          <div className="bg-white rounded-3xl border border-slate-200 p-8 text-center shadow-xs space-y-4">
            <div className="w-16 h-16 bg-emerald-50 rounded-full flex items-center justify-center mx-auto text-emerald-600">
              <ShoppingBag className="w-8 h-8" />
            </div>
            <div className="space-y-1">
              <h2 className="font-black text-slate-900 text-lg">Sign in to view your orders</h2>
              <p className="text-xs sm:text-sm text-slate-500 max-w-sm mx-auto">
                Log in with your 10-digit mobile number and 4-digit PIN to track active deliveries or repeat past orders.
              </p>
            </div>
            <div className="flex flex-wrap justify-center gap-3 pt-1">
              <Link
                href="/profile"
                className="px-6 py-2.5 min-h-[44px] rounded-full bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs shadow-md transition-colors inline-flex items-center"
              >
                Sign In to FoodLo
              </Link>
              <Link
                href="/menu"
                className="px-6 py-2.5 min-h-[44px] rounded-full bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold text-xs transition-colors inline-flex items-center"
              >
                Browse Menu
              </Link>
            </div>
          </div>
        ) : (
          <>

        {/* Filter Chips */}
        <div className="flex gap-2 overflow-x-auto hide-scrollbar py-1">
          <button
            onClick={() => setFilter('all')}
            className={`px-4 py-2 min-h-[40px] rounded-full text-xs font-bold whitespace-nowrap shrink-0 transition-all cursor-pointer ${
              filter === 'all'
                ? 'bg-emerald-600 text-white shadow-xs'
                : 'bg-white text-slate-600 border border-slate-200 hover:border-slate-300'
            }`}
          >
            All ({orders.length})
          </button>
          <button
            onClick={() => setFilter('active')}
            className={`px-4 py-2 min-h-[40px] rounded-full text-xs font-bold whitespace-nowrap shrink-0 transition-all cursor-pointer ${
              filter === 'active'
                ? 'bg-emerald-600 text-white shadow-xs'
                : 'bg-white text-slate-600 border border-slate-200 hover:border-slate-300'
            }`}
          >
            Active ({activeOrders.length})
          </button>
          <button
            onClick={() => setFilter('delivered')}
            className={`px-4 py-2 min-h-[40px] rounded-full text-xs font-bold whitespace-nowrap shrink-0 transition-all cursor-pointer ${
              filter === 'delivered'
                ? 'bg-emerald-600 text-white shadow-xs'
                : 'bg-white text-slate-600 border border-slate-200 hover:border-slate-300'
            }`}
          >
            Delivered ({deliveredOrders.length})
          </button>
        </div>

        {/* Active Orders Highlight Card (if any) */}
        {filter !== 'delivered' && activeOrders.length > 0 && (
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-black uppercase tracking-wider text-emerald-800 flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-emerald-500 animate-ping" />
                Live Active Orders ({activeOrders.length})
              </span>
            </div>

            {activeOrders.map((order) => {
              const cafe = SEED_CAFES.find((c) => c.id === order.cafe_id)
              return (
                <div
                  key={order.id}
                  className="bg-white rounded-2xl border-2 border-emerald-500/40 p-5 shadow-sm hover:shadow-md transition-all relative overflow-hidden"
                >
                  <div className="flex items-start justify-between gap-3 mb-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-bold text-xs text-slate-400">
                          #{order.order_number}
                        </span>
                        {getStatusBadge(order.status)}
                      </div>
                      <h3 className="font-black text-slate-900 text-lg mt-1">
                        {cafe?.name || 'FoodLo Cafe'}
                      </h3>
                      <p className="text-xs text-slate-500 flex items-center gap-1">
                        <Store className="w-3.5 h-3.5 text-slate-400" />
                        {cafe?.address || 'Sagwara'}
                      </p>
                    </div>

                    <div className="text-right">
                      <span className="text-lg font-black text-emerald-700">
                        ₹{order.total_amount_inr}
                      </span>
                      <span className="text-xs text-slate-500 block">
                        {(() => {
                          const qty = order.items.reduce((s, i) => s + i.quantity, 0)
                          return `${qty} ${qty === 1 ? 'item' : 'items'}`
                        })()}
                      </span>
                    </div>
                  </div>

                  {/* Delivery Handover OTP */}
                  <div className="bg-emerald-50/70 border border-emerald-100 rounded-xl p-3 flex items-center justify-between text-xs mb-4">
                    <span className="text-emerald-900 font-medium">
                      Student Rider Delivery OTP:
                    </span>
                    <span className="font-mono font-black text-sm bg-white px-2.5 py-0.5 rounded-lg border border-emerald-200 text-emerald-800">
                      {order.delivery_otp || '4829'}
                    </span>
                  </div>

                  {/* Track Live Button */}
                  <Link
                    href={`/orders/${order.id}`}
                    className="w-full py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-black text-sm shadow-md flex items-center justify-center gap-2 transition-transform active:scale-[0.98]"
                  >
                    <Navigation className="w-4 h-4" />
                    <span>Track Live Order & Rider ETA</span>
                    <ArrowRight className="w-4 h-4" />
                  </Link>
                </div>
              )
            })}
          </div>
        )}

        {/* Orders List Container */}
        {(filter !== 'active' || activeOrders.length === 0) && (
          <div className="space-y-4">
            {filter === 'all' && listOrders.length > 0 && (
              <div className="flex items-center justify-between pt-2">
                <span className="text-xs font-black uppercase tracking-wider text-slate-500">
                  Past &amp; Completed Orders ({listOrders.length})
                </span>
              </div>
            )}
            {listOrders.length === 0 && (filter !== 'all' || activeOrders.length === 0) ? (
              <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center shadow-xs">
                <div className="w-16 h-16 bg-emerald-50 rounded-full flex items-center justify-center mx-auto text-emerald-600 mb-4">
                  <ShoppingBag className="w-8 h-8" />
                </div>
                <h3 className="font-black text-slate-900 text-base mb-1">
                  No orders found
                </h3>
                <p className="text-slate-500 text-xs max-w-xs mx-auto mb-5">
                  Craving hot pizza, burgers, or fresh meals? Place your first order now!
                </p>
                <Link
                  href="/"
                  className="px-6 py-2.5 rounded-full bg-emerald-600 text-white font-bold text-xs shadow-md hover:bg-emerald-700 transition-colors inline-block"
                >
                  Browse FoodLo Cafes
                </Link>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {listOrders.map((order) => {
                const cafe = SEED_CAFES.find((c) => c.id === order.cafe_id)
                const firstItem = order.items[0]
                const itemsCount = order.items.reduce((s, i) => s + i.quantity, 0)
                const dateStr = new Date(order.created_at).toLocaleDateString('en-IN', {
                  day: 'numeric',
                  month: 'short',
                })

                return (
                  <div
                    key={order.id}
                    className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-xs hover:shadow-sm transition-all flex flex-col justify-between"
                  >
                    <div className="p-4 flex gap-4">
                      {/* Thumbnail */}
                      <div className="w-20 h-20 rounded-xl bg-slate-100 overflow-hidden relative shrink-0">
                        <Image
                          src={
                            firstItem?.image_url ||
                            cafe?.banner_url ||
                            'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?w=500'
                          }
                          alt={firstItem?.name || 'Order Item'}
                          fill
                          className="object-cover"
                        />
                      </div>

                      {/* Details */}
                      <div className="flex flex-col justify-between flex-1 min-w-0">
                        <div>
                          <div className="flex justify-between items-start gap-2">
                            <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">
                              {dateStr}
                            </span>
                            {getStatusBadge(order.status)}
                          </div>
                          <h3 className="font-extrabold text-slate-900 text-sm mt-1 leading-snug truncate">
                            {cafe?.name || 'FoodLo Cafe'}
                          </h3>
                          <p className="text-xs text-slate-500 mt-0.5 truncate">
                            {itemsCount} {itemsCount === 1 ? 'item' : 'items'} • #{order.order_number}
                          </p>
                        </div>

                        <div className="flex items-baseline justify-between mt-2">
                          <span className="font-black text-slate-900 text-sm">
                            ₹{order.total_amount_inr}
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Actions Footer */}
                    <div className="bg-slate-50/70 px-4 py-2.5 flex justify-between items-center border-t border-slate-100 text-xs">
                      <Link
                        href={`/orders/${order.id}`}
                        className="text-emerald-700 font-bold hover:underline flex items-center gap-1 py-2 min-h-[40px]"
                      >
                        <span>{order.status === 'delivered' ? 'View Receipt & Rate' : 'View Live Timeline'}</span>
                        <ChevronRight className="w-3.5 h-3.5" />
                      </Link>

                      <button
                        onClick={() => handleRepeatOrder(order)}
                        className="px-4 py-2 min-h-[40px] rounded-full bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs shadow-xs flex items-center gap-1.5 cursor-pointer tap-feedback"
                      >
                        <RotateCw className="w-3.5 h-3.5" />
                        <span>Repeat Order</span>
                      </button>
                    </div>
                  </div>
                )
              })}
              </div>
            )}
          </div>
        )}
          </>
        )}
      </main>
    </div>
  )
}
