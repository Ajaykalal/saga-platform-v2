'use client'

import React from 'react'
import { MapPin, ExternalLink, Bike, Store, Compass, Navigation } from 'lucide-react'

interface LiveDeliveryMapProps {
  cafeName: string
  cafeAddress?: string
  cafeCoordinates?: { lat: number; lng: number }
  customerAddress: string
  customerCoordinates?: { lat: number; lng: number }
  orderStatus: string
  riderName?: string
  distanceKm?: number
}

export default function LiveDeliveryMap({
  cafeName,
  cafeAddress = 'Sagwara Market',
  cafeCoordinates = { lat: 23.6806, lng: 74.0242 },
  customerAddress,
  customerCoordinates = { lat: 23.6821, lng: 74.0215 },
  orderStatus,
  riderName = 'Vikram Singh',
  distanceKm = 1.8,
}: LiveDeliveryMapProps) {
  const googleMapsUrl = `https://www.google.com/maps/dir/?api=1&origin=${cafeCoordinates.lat},${cafeCoordinates.lng}&destination=${customerCoordinates.lat},${customerCoordinates.lng}&travelmode=two_wheeler`

  const statusBadgeText =
    orderStatus === 'out_for_delivery'
      ? 'Out for Delivery'
      : orderStatus === 'ready_for_pickup'
      ? 'Ready for Pickup'
      : orderStatus === 'preparing' || orderStatus === 'confirmed'
      ? 'Kitchen Preparing'
      : orderStatus === 'delivered'
      ? 'Delivered'
      : 'Order Placed'

  return (
    <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-xs">
      {/* Top Header */}
      <div className="p-3.5 bg-white border-b border-slate-100 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          {orderStatus !== 'delivered' && (
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse shrink-0" />
          )}
          <span className="text-xs font-extrabold text-slate-800 flex items-center gap-1 whitespace-nowrap">
            <Compass className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
            <span>Sagwara Route Overview</span>
          </span>
          <span className="text-xs bg-emerald-50 text-emerald-800 font-bold px-2.5 py-0.5 rounded-full whitespace-nowrap truncate">
            {statusBadgeText}
          </span>
        </div>

        <span className="text-xs font-black text-emerald-700 whitespace-nowrap shrink-0">
          {distanceKm.toFixed(1)} km
        </span>
      </div>

      {/* Honest Point-to-Point Route Breakdown */}
      <div className="p-4 bg-slate-50/70 space-y-3">
        <div className="flex items-start gap-3">
          <div className="flex flex-col items-center shrink-0 pt-0.5">
            <div className="w-7 h-7 rounded-full bg-emerald-600 text-white flex items-center justify-center shadow-2xs">
              <Store className="w-3.5 h-3.5" />
            </div>
            <div className="w-0.5 h-6 bg-emerald-300 my-1" />
            <div className="w-7 h-7 rounded-full bg-blue-600 text-white flex items-center justify-center shadow-2xs">
              <MapPin className="w-3.5 h-3.5" />
            </div>
          </div>

          <div className="flex-1 min-w-0 space-y-3">
            <div className="min-w-0">
              <span className="text-xs font-bold text-emerald-700 uppercase tracking-wider block">
                Pickup Kitchen
              </span>
              <p className="text-xs font-extrabold text-slate-900 truncate">{cafeName}</p>
              <p className="text-xs text-slate-500 truncate">{cafeAddress}</p>
            </div>

            <div className="min-w-0">
              <span className="text-xs font-bold text-blue-700 uppercase tracking-wider block">
                Drop Address
              </span>
              <p className="text-xs font-bold text-slate-900 line-clamp-2">{customerAddress}</p>
            </div>
          </div>
        </div>

        <a
          href={googleMapsUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="w-full min-h-[44px] py-2.5 px-4 bg-white hover:bg-emerald-50 text-emerald-700 font-bold text-xs rounded-xl border border-emerald-200 transition-colors flex items-center justify-center gap-1.5 shadow-2xs"
        >
          <Navigation className="w-3.5 h-3.5" />
          <span>Open Live Directions in Google Maps</span>
          <ExternalLink className="w-3.5 h-3.5" />
        </a>
      </div>

      {/* Bottom Dispatch Details */}
      <div className="p-3.5 bg-white border-t border-slate-100 flex items-center justify-between text-xs gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-emerald-100 text-emerald-800 font-black text-xs flex items-center justify-center shrink-0">
            <Bike className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <span className="font-extrabold text-slate-900 block leading-tight truncate">
              {orderStatus === 'placed' || orderStatus === 'preparing'
                ? 'FoodLo Student Delivery Partner'
                : riderName}
            </span>
            <span className="text-xs text-slate-500 block truncate">
              {orderStatus === 'delivered'
                ? 'Delivered safely to your location'
                : 'Sagwara local express delivery'}
            </span>
          </div>
        </div>

        <div className="text-right shrink-0">
          <span className="text-xs font-bold text-slate-700 block">
            {orderStatus === 'delivered'
              ? 'Completed'
              : orderStatus === 'out_for_delivery'
              ? 'Est. 8–12 mins'
              : 'Est. 20–25 mins'}
          </span>
        </div>
      </div>
    </div>
  )
}
