'use client'

import React, { useState } from 'react'
import { useRouter } from 'next/navigation'
import {
  X,
  Plus,
  Minus,
  Trash2,
  ShoppingBag,
  ShieldCheck,
  ArrowRight,
  Edit3,
  CheckCircle2,
  Store,
  Banknote,
  Navigation,
  QrCode,
  Copy,
  Check,
  Download,
  ExternalLink,
  AlertCircle,
  MapPin,
  Tag,
  Ticket,
  Sparkles,
} from 'lucide-react'
import { useCart } from '@/lib/context/CartContext'
import { useAuth } from '@/lib/context/AuthContext'
import { createNewOrder } from '@/lib/services/orderService'
import { SAGA_PAYMENT_CONFIG, getUpiAppLinks, isIosDevice } from '@/lib/config/paymentConfig'
import { getStoredCoupons, recordCouponUsage, SAGA_PROMO_EVENT } from '@/lib/services/promoService'
import { getCafeById, getStoredMenuItems, FOODLO_CAFE_EVENT, FOODLO_MENU_EVENT } from '@/lib/services/cafeService'
import type { Order } from '@/lib/supabase/types'
import AddressModal from '@/components/AddressModal'

export default function CartDrawer() {
  const router = useRouter()
  const { user, registerWithPhonePin, loginWithPhonePin, isPhoneRegistered } = useAuth()
  const {
    items,
    updateQuantity,
    removeItem,
    clearCart,
    subtotal,
    deliveryFee,
    platformFee,
    grandTotal,
    specialInstructions,
    setSpecialInstructions,
    isCartOpen,
    closeCart,
    activeCafe,
    activeAddress,
    deliveryInfo,
    locationCheck,
    maxDeliveryRadiusKm,
    isDeliverable,
    isBelowMinimumOrder,
    amountNeededForMinimum,
    appliedCoupon,
    discountAmount,
    couponFeedback,
    applyPromoCode,
    removePromoCode,
  } = useCart()

  const [paymentMethod, setPaymentMethod] = useState<'upi_direct' | 'cod'>('upi_direct')
  const [enteredUtr, setEnteredUtr] = useState('')
  const [showQrStandee, setShowQrStandee] = useState(false)
  const [isIos, setIsIos] = useState(false)
  const [showIosFallback, setShowIosFallback] = useState(false)
  const [copiedUpi, setCopiedUpi] = useState(false)
  const [isPlacingOrder, setIsPlacingOrder] = useState(false)
  const [createdOrder, setCreatedOrder] = useState<Order | null>(null)
  const [isAddressModalOpen, setIsAddressModalOpen] = useState(false)
  const [couponInput, setCouponInput] = useState('')
  const [guestName, setGuestName] = useState('')
  const [guestPhone, setGuestPhone] = useState('')
  const [guestPin, setGuestPin] = useState('')
  const [guestAuthError, setGuestAuthError] = useState('')

  React.useEffect(() => {
    setIsIos(isIosDevice())
  }, [])

  // Lock body scroll & close on Escape while CartDrawer is open
  React.useEffect(() => {
    if (!isCartOpen) return
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isAddressModalOpen) closeCart()
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => {
      document.body.style.overflow = prevOverflow
      window.removeEventListener('keydown', handleKeyDown)
    }
  }, [isCartOpen, isAddressModalOpen, closeCart])

  const [liveTick, setLiveTick] = useState(0)

  React.useEffect(() => {
    const bump = () => setLiveTick((t) => t + 1)
    window.addEventListener(FOODLO_CAFE_EVENT, bump)
    window.addEventListener(FOODLO_MENU_EVENT, bump)
    window.addEventListener(SAGA_PROMO_EVENT, bump)
    window.addEventListener('storage', bump)
    return () => {
      window.removeEventListener(FOODLO_CAFE_EVENT, bump)
      window.removeEventListener(FOODLO_MENU_EVENT, bump)
      window.removeEventListener(SAGA_PROMO_EVENT, bump)
      window.removeEventListener('storage', bump)
    }
  }, [])

  // Live cafe open/closed status check
  const liveCafe = React.useMemo(() => {
    if (!activeCafe || typeof window === 'undefined') return null
    return getCafeById(activeCafe.id)
  }, [activeCafe, liveTick])
  const isStoreClosed = liveCafe ? !liveCafe.is_open : false

  // Live items out-of-stock check
  const storedMenuItems = React.useMemo(() => {
    if (typeof window === 'undefined') return []
    return getStoredMenuItems()
  }, [liveTick])

  const outOfStockCartItems = React.useMemo(() => {
    return items.filter((cartItem) => {
      const match = storedMenuItems.find((m) => m.id === cartItem.id)
      return match && match.is_available === false
    })
  }, [items, storedMenuItems])
  const hasOutOfStock = outOfStockCartItems.length > 0

  const availableCoupons = React.useMemo(() => {
    if (typeof window === 'undefined') return []
    const all = getStoredCoupons()
    return all.filter((c) => c.isActive && (!c.cafeId || c.cafeId === activeCafe?.id))
  }, [activeCafe?.id, liveTick])

  if (!isCartOpen) return null

  const handleCopyUpiId = () => {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      navigator.clipboard.writeText(SAGA_PAYMENT_CONFIG.upiId)
      setCopiedUpi(true)
      setTimeout(() => setCopiedUpi(false), 2500)
    }
  }

  const handleCheckout = async () => {
    setGuestAuthError('')
    if (
      !activeCafe ||
      items.length === 0 ||
      isBelowMinimumOrder ||
      !isDeliverable ||
      isStoreClosed ||
      hasOutOfStock
    )
      return

    if (!activeAddress) {
      setIsAddressModalOpen(true)
      return
    }

    let orderCustomerId = user?.id
    let orderCustomerName = user?.full_name || activeAddress.recipient_name
    let orderCustomerPhone = user?.phone || activeAddress.phone

    // Require 1-step Customer Verification when logged out
    if (!user) {
      const cleanPhone = guestPhone.replace(/\D/g, '')
      const cleanPin = guestPin.replace(/\D/g, '')
      const alreadyRegistered = cleanPhone.length >= 10 && isPhoneRegistered(cleanPhone)

      if (cleanPhone.length < 10) {
        setGuestAuthError('Enter your 10-digit mobile number to track order & receive OTP.')
        return
      }
      if (!/^\d{4}$/.test(cleanPin)) {
        setGuestAuthError('Enter a 4-digit PIN (like an ATM PIN) for quick sign-in.')
        return
      }

      if (alreadyRegistered) {
        const res = await loginWithPhonePin(cleanPhone, cleanPin, { skipRedirect: true })
        if (!res.success) {
          setGuestAuthError(res.message || 'Incorrect PIN for this number.')
          return
        }
        orderCustomerPhone = `+91${cleanPhone.slice(-10)}`
      } else {
        if (guestName.trim().length < 2) {
          setGuestAuthError('Enter your full name to complete signup.')
          return
        }
        const res = await registerWithPhonePin(guestName.trim(), cleanPhone, cleanPin, {
          skipRedirect: true,
        })
        if (!res.success) {
          setGuestAuthError(res.message || 'Could not create account.')
          return
        }
        orderCustomerName = guestName.trim()
        orderCustomerPhone = `+91${cleanPhone.slice(-10)}`
      }
    }

    setIsPlacingOrder(true)

    try {
      // Create persistent Order in FoodLo system directly with UPI / COD and user's selected address
      const newOrder = createNewOrder({
        cafe_id: activeCafe.id,
        customer_id: orderCustomerId,
        items: items.map((i) => ({
          menu_item_id: i.id,
          name: i.name,
          price_inr: i.price,
          quantity: i.quantity,
          image_url: i.imageUrl,
          is_veg: i.isVeg,
        })),
        subtotal_inr: subtotal,
        delivery_fee_inr: deliveryFee,
        platform_fee_inr: platformFee,
        total_amount_inr: grandTotal,
        coupon_code: appliedCoupon ? appliedCoupon.code : undefined,
        discount_amount_inr: discountAmount > 0 ? discountAmount : undefined,
        delivery_address: {
          recipient_name: orderCustomerName,
          phone: orderCustomerPhone,
          street: activeAddress.area_street,
          building: `${activeAddress.flat_house_no}, ${activeAddress.building_name}`,
          landmark: activeAddress.landmark,
          city: activeAddress.city,
          postal_code: activeAddress.postal_code,
          flat_house_no: activeAddress.flat_house_no,
          building_name: activeAddress.building_name,
          area_street: activeAddress.area_street,
          distance_km: deliveryInfo.distanceKm,
          latitude: activeAddress.latitude,
          longitude: activeAddress.longitude,
          verification_method: activeAddress.verification_method,
          label: activeAddress.label,
          type: activeAddress.label.toLowerCase() as 'home' | 'work' | 'hostel' | 'other',
        },
        special_instructions: specialInstructions,
        payment_method: paymentMethod,
        payment_utr: enteredUtr.trim() || undefined,
        payment_collected_by: paymentMethod === 'cod' ? null : 'online',
      })

      if (appliedCoupon) {
        recordCouponUsage(appliedCoupon.code)
      }

      setIsPlacingOrder(false)
      setCreatedOrder(newOrder)
      clearCart()
    } catch {
      setIsPlacingOrder(false)
    }
  }

  const handleNavigateToTracking = () => {
    if (!createdOrder) return
    closeCart()
    router.push(`/orders/${createdOrder.id}`)
  }

  const handleCloseSuccess = () => {
    setCreatedOrder(null)
    closeCart()
  }

  const isCheckoutDisabled =
    isPlacingOrder ||
    !activeAddress ||
    isBelowMinimumOrder ||
    !isDeliverable ||
    isStoreClosed ||
    hasOutOfStock

  return (
    <div
      className="fixed inset-0 z-[60] flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-label={createdOrder ? 'Order Confirmed' : 'Your Cart'}
    >
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-black/45 backdrop-blur-xs transition-opacity animate-fadeIn"
        onClick={closeCart}
      />

      {/* Drawer Panel */}
      <div className="relative w-full sm:max-w-lg bg-white h-full shadow-2xl flex flex-col z-10 overflow-hidden animate-slideLeft">
        {/* Top Header */}
        <div className="px-5 sm:px-6 py-3.5 sm:py-4 border-b border-gray-100 flex items-center justify-between bg-white sticky top-0 z-20 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
              {createdOrder ? <CheckCircle2 className="w-4 h-4" /> : <ShoppingBag className="w-4 h-4" />}
            </div>
            <div className="min-w-0">
              <h2 className="text-lg font-bold text-gray-900 leading-tight">
                {createdOrder ? 'Order Confirmed' : 'Your Cart'}
              </h2>
              {activeCafe && (
                <p className="text-xs text-gray-500 flex items-center gap-1 truncate">
                  <Store className="w-3 h-3 text-emerald-600 shrink-0" />
                  <span className="truncate">{activeCafe.name}</span>
                </p>
              )}
            </div>
          </div>

          <button
            onClick={closeCart}
            className="w-10 h-10 rounded-full bg-gray-100 hover:bg-gray-200 text-gray-600 flex items-center justify-center transition-colors tap-feedback cursor-pointer shrink-0"
            aria-label="Close cart drawer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content Area */}
        {createdOrder ? (
          /* Order Confirmation View (Matching Stitch order_success_screen) */
          <div className="flex-1 flex flex-col items-center justify-center p-6 text-center overflow-y-auto">
            <div className="w-18 h-18 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center mb-4 animate-bounce">
              <CheckCircle2 className="w-9 h-9" />
            </div>
            <span className="inline-block px-3 py-1 bg-emerald-50 text-emerald-700 text-xs font-semibold rounded-full mb-2">
              Order Placed Successfully!
            </span>
            <h3 className="text-2xl font-black text-gray-900 mb-1">
              Order #{createdOrder.order_number}
            </h3>
            <p className="text-xs text-gray-500 max-w-xs mb-5">
              Sent to {createdOrder.cafe_id ? 'the kitchen' : 'cafe'} • Awaiting quick kitchen confirmation (est. 20–25 mins).
            </p>

            {/* Handover OTP card */}
            <div className="w-full bg-emerald-50/70 rounded-2xl p-4 border border-emerald-200 mb-3 text-left flex items-center justify-between gap-2">
              <div>
                <span className="text-xs font-bold text-emerald-900 block">
                  Delivery Handover OTP
                </span>
                <span className="text-xs text-emerald-700">
                  Share with rider upon arrival
                </span>
              </div>
              <span className="font-mono font-black text-lg bg-white px-3 py-1 rounded-xl text-emerald-800 border border-emerald-300">
                {createdOrder.delivery_otp || '4829'}
              </span>
            </div>

            {/* Order Dispatch & Payment Status Pill */}
            <div className="w-full bg-slate-50 rounded-xl p-2.5 border border-slate-200 mb-5 text-left text-xs text-slate-600 flex items-center justify-between gap-2">
              <span className="flex items-center gap-1.5 font-medium">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                <span>Sent to kitchen • Confirming shortly</span>
              </span>
              <span className="font-mono font-bold text-xs text-emerald-800 bg-emerald-100 px-2 py-0.5 rounded whitespace-nowrap shrink-0">
                {createdOrder.payment_method === 'cod'
                  ? 'PAY ON DELIVERY'
                  : createdOrder.payment_status === 'paid'
                  ? 'UPI REF SAVED'
                  : 'UPI PENDING'}
              </span>
            </div>

            {/* Actions */}
            <div className="w-full space-y-2.5">
              <button
                type="button"
                onClick={handleNavigateToTracking}
                className="w-full min-h-[44px] py-3.5 bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-sm rounded-xl transition-all shadow-md flex items-center justify-center gap-2 cursor-pointer"
              >
                <Navigation className="w-4 h-4" />
                <span>Track Live Order &amp; Rider</span>
              </button>

              <button
                type="button"
                onClick={() => window.dispatchEvent(new CustomEvent('foodlo:open-install-prompt'))}
                className="w-full min-h-[44px] py-3 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-800 font-bold text-xs rounded-xl transition-all flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Download className="w-4 h-4" />
                <span>Add FoodLo to Home Screen (Live Updates)</span>
              </button>

              <button
                type="button"
                onClick={handleCloseSuccess}
                className="w-full min-h-[44px] py-3 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs rounded-xl transition-all cursor-pointer"
              >
                Back to Storefront
              </button>
            </div>
          </div>
        ) : items.length === 0 ? (
          /* Empty State */
          <div className="flex-1 flex flex-col items-center justify-center p-8 text-center">
            <div className="w-20 h-20 rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center mb-4">
              <ShoppingBag className="w-9 h-9" />
            </div>
            <h3 className="text-xl font-bold text-gray-900 mb-2">Your cart is empty</h3>
            <p className="text-sm text-gray-500 max-w-xs mb-6">
              Add tasty pizzas, burgers, cold coffee, or snacks from your favorite cafes in Sagwara!
            </p>
            <button
              onClick={closeCart}
              className="px-6 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-sm rounded-full transition-all shadow-xs tap-feedback cursor-pointer"
            >
              Browse Menu
            </button>
          </div>
        ) : (
          /* Cart Items & Bill Details */
          <div className="flex-1 overflow-y-auto p-5 space-y-4">
            {/* Delivery Address Card with 1-Click Change */}
            {activeAddress ? (
              <div className="bg-slate-50 border border-slate-200/90 rounded-2xl p-3.5 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <div className="w-7 h-7 rounded-lg bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
                      <MapPin className="w-3.5 h-3.5" />
                    </div>
                    <div className="min-w-0">
                      <span className="text-xs uppercase font-bold text-slate-500 tracking-wider block">
                        Delivery Address
                      </span>
                      <span className="text-xs font-black text-slate-900 flex items-center gap-1.5 truncate">
                        <span>{activeAddress.label}</span>
                        <span className="text-slate-300">•</span>
                        <span className="text-slate-600 font-medium truncate">
                          {activeAddress.recipient_name}
                        </span>
                      </span>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => setIsAddressModalOpen(true)}
                    className="px-3.5 py-2 min-h-[40px] text-xs font-bold text-emerald-700 hover:text-emerald-800 bg-white border border-emerald-300 hover:border-emerald-400 rounded-xl shadow-2xs transition-colors cursor-pointer shrink-0"
                  >
                    Change
                  </button>
                </div>

                <p className="text-xs text-slate-600 line-clamp-1">
                  {[activeAddress.flat_house_no, activeAddress.building_name, activeAddress.area_street]
                    .filter(Boolean)
                    .join(', ')}
                </p>

                <div className="pt-2 border-t border-slate-200/70 flex flex-wrap items-center justify-between gap-1.5 text-xs">
                  <span className="text-slate-600 flex items-center gap-1 font-medium">
                    <Navigation className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                    <span>
                      {deliveryInfo.distanceKm.toFixed(1)} km from {activeCafe?.name || 'kitchen'} • Max {maxDeliveryRadiusKm} km
                    </span>
                  </span>
                  <span className="font-bold text-emerald-800">
                    {isDeliverable ? `₹${deliveryFee} delivery fee` : 'Out of Range'}
                  </span>
                </div>
              </div>
            ) : (
              <div className="bg-amber-50 border border-amber-300 rounded-2xl p-4 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <span className="text-xs font-black text-amber-950 block">
                    Delivery Address Required
                  </span>
                  <span className="text-xs text-amber-800">
                    Set where in Sagwara we should deliver your order.
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setIsAddressModalOpen(true)}
                  className="px-3.5 py-2.5 min-h-[42px] bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl shrink-0 cursor-pointer"
                >
                  Add Address
                </button>
              </div>
            )}

            {/* Closed Kitchen Warning Alert */}
            {isStoreClosed && (
              <div className="bg-rose-50 border border-rose-300 rounded-2xl p-3.5 flex items-start gap-2.5 text-xs text-rose-900 animate-slideIn">
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                <div className="flex-1">
                  <span className="font-extrabold text-rose-950 block">Kitchen Currently Closed</span>
                  <p className="text-[11px] text-rose-800 mt-0.5">
                    <strong>{liveCafe?.name || 'This cafe'}</strong> has temporarily closed order taking. Orders cannot be placed until the kitchen opens.
                  </p>
                </div>
              </div>
            )}

            {/* Out of Stock Items Alert */}
            {hasOutOfStock && (
              <div className="bg-rose-50 border border-rose-300 rounded-2xl p-3.5 flex items-start gap-2.5 text-xs text-rose-900 animate-slideIn">
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                <div className="flex-1">
                  <span className="font-extrabold text-rose-950 block">Dishes Out Of Stock</span>
                  <p className="text-[11px] text-rose-800 mt-0.5">
                    The kitchen has run out of: <strong>{outOfStockCartItems.map((i) => i.name).join(', ')}</strong>. Please remove them using the trash icon to proceed with remaining items.
                  </p>
                </div>
              </div>
            )}

            {/* Minimum Order Value Warning Alert */}
            {isBelowMinimumOrder && (
              <div className="bg-amber-50 border border-amber-300 rounded-2xl p-3.5 flex items-start gap-2.5 text-xs text-amber-900">
                <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                <div className="flex-1">
                  <div className="flex justify-between items-center">
                    <span className="font-extrabold text-amber-950">Minimum Order Value: ₹200</span>
                    <span className="text-xs font-bold bg-amber-200/70 text-amber-900 px-2 py-0.5 rounded-full">
                      Add ₹{amountNeededForMinimum.toFixed(0)} more
                    </span>
                  </div>
                  <p className="text-[11px] text-amber-800 mt-1">
                    Your cart total is ₹{subtotal.toFixed(0)}. Please add items worth ₹{amountNeededForMinimum.toFixed(0)} more to place this order.
                  </p>
                </div>
              </div>
            )}

            {/* Out of Delivery Range / Zone Validation Alert */}
            {!isDeliverable && (
              <div className="bg-red-50 border border-red-300 rounded-2xl p-3.5 flex items-start gap-2.5 text-xs text-red-900">
                <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                <div>
                  <span className="font-extrabold text-red-950">
                    {locationCheck.code === 'beyond_radius'
                      ? `Location Beyond ${maxDeliveryRadiusKm} km (${deliveryInfo.distanceKm.toFixed(1)} km)`
                      : 'Delivery Unavailable for Selected Address'}
                  </span>
                  <p className="text-[11px] text-red-800 mt-1">
                    {locationCheck.reason ||
                      `We deliver within ${maxDeliveryRadiusKm} km in Sagwara to keep your food hot and fresh. Tap Change above to pick an eligible address.`}
                  </p>
                </div>
              </div>
            )}

            {/* Items List */}
            <div className="space-y-3">
              <h3 className="text-xs font-bold text-gray-500 uppercase tracking-wider">
                Order Items ({items.length})
              </h3>
              <div className="divide-y divide-gray-100">
                {items.map((cartItem) => {
                  const isItemOutOfStock = outOfStockCartItems.some((o) => o.id === cartItem.id)

                  return (
                    <div
                      key={cartItem.id}
                      className={`py-3 flex items-center justify-between gap-3 transition-colors ${
                        isItemOutOfStock ? 'bg-rose-50/60 rounded-xl px-2.5 my-1 border border-rose-200' : ''
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div
                          className={`w-3.5 h-3.5 rounded-xs border flex items-center justify-center shrink-0 ${
                            cartItem.isVeg ? 'border-emerald-600' : 'border-red-600'
                          }`}
                        >
                          <div
                            className={`w-1.5 h-1.5 rounded-full ${
                              cartItem.isVeg ? 'bg-emerald-600' : 'bg-red-600'
                            }`}
                          />
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-semibold text-gray-900 flex items-center gap-1.5 min-w-0">
                            <span className="truncate">{cartItem.name}</span>
                            {isItemOutOfStock && (
                              <span className="text-[11px] font-bold bg-rose-600 text-white px-1.5 py-0.5 rounded-sm shrink-0">
                                OUT OF STOCK
                              </span>
                            )}
                          </p>
                          <p className="text-xs text-gray-500">₹{cartItem.price} each</p>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 sm:gap-3 shrink-0">
                        <div className="flex items-center border border-gray-200 rounded-xl bg-gray-50 overflow-hidden">
                          <button
                            onClick={() => updateQuantity(cartItem.id, -1)}
                            className="w-10 h-10 flex items-center justify-center text-gray-600 hover:bg-gray-200 transition-colors tap-feedback cursor-pointer"
                            aria-label="Decrease quantity"
                          >
                            <Minus className="w-3.5 h-3.5" />
                          </button>
                          <span className="w-6 text-center text-xs font-bold text-gray-900">
                            {cartItem.quantity}
                          </span>
                          <button
                            onClick={() => updateQuantity(cartItem.id, 1)}
                            disabled={isItemOutOfStock}
                            className="w-10 h-10 flex items-center justify-center text-gray-600 hover:bg-gray-200 transition-colors tap-feedback cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed"
                            aria-label="Increase quantity"
                          >
                            <Plus className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        <span className="text-sm font-bold text-gray-900 w-14 text-right">
                          ₹{(cartItem.price * cartItem.quantity).toFixed(2)}
                        </span>

                        <button
                          onClick={() => removeItem(cartItem.id)}
                          className="w-10 h-10 flex items-center justify-center rounded-lg text-gray-400 hover:text-red-500 hover:bg-red-50 transition-colors cursor-pointer"
                          aria-label="Remove item"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>

            {/* Special Instructions Input */}
            <div className="bg-gray-50 rounded-xl p-3 border border-gray-100">
              <div className="flex items-center gap-2 mb-1.5">
                <Edit3 className="w-3.5 h-3.5 text-gray-500" />
                <label className="text-xs font-semibold text-gray-700">Cooking Instructions</label>
              </div>
              <input
                type="text"
                value={specialInstructions}
                onChange={(e) => setSpecialInstructions(e.target.value)}
                placeholder="e.g. Less spicy, extra onions, no mayo..."
                className="w-full h-11 text-base sm:text-xs bg-white border border-gray-200 rounded-xl px-3 py-2 text-gray-800 placeholder-gray-400 focus:outline-none focus:ring-1 focus:ring-emerald-500"
              />
            </div>

            {/* Promo Codes & Coupons Engine Card */}
            {appliedCoupon ? (
              <div
                className={`border rounded-2xl p-3.5 space-y-2 transition-all ${
                  discountAmount > 0
                    ? 'bg-emerald-50 border-emerald-300'
                    : 'bg-amber-50 border-amber-300'
                }`}
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <div
                      className={`w-7 h-7 rounded-lg text-white flex items-center justify-center ${
                        discountAmount > 0 ? 'bg-emerald-600' : 'bg-amber-600'
                      }`}
                    >
                      <Ticket className="w-4 h-4" />
                    </div>
                    <div>
                      <span
                        className={`text-xs font-bold uppercase tracking-wider block ${
                          discountAmount > 0 ? 'text-emerald-800' : 'text-amber-800'
                        }`}
                      >
                        {discountAmount > 0 ? 'Coupon Applied' : 'Coupon Inactive'}
                      </span>
                      <span className="text-xs font-black text-slate-900 flex items-center gap-1.5">
                        <span>{appliedCoupon.code}</span>
                        <span className="text-slate-400">•</span>
                        {discountAmount > 0 ? (
                          <span className="text-emerald-700 font-extrabold">
                            Saved ₹{discountAmount.toFixed(2)}
                          </span>
                        ) : subtotal < appliedCoupon.minOrderAmount ? (
                          <span className="text-amber-800 font-extrabold text-[11px]">
                            Add ₹{(appliedCoupon.minOrderAmount - subtotal).toFixed(0)} more for discount
                          </span>
                        ) : (
                          <span className="text-amber-800 font-extrabold text-[11px]">
                            Needs {appliedCoupon.applicableCategory} dish
                          </span>
                        )}
                      </span>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={removePromoCode}
                    className="text-xs font-bold text-red-600 hover:text-red-700 bg-white border border-red-200 px-2.5 py-1 rounded-lg cursor-pointer"
                  >
                    Remove
                  </button>
                </div>
                <p
                  className={`text-[11px] ${
                    discountAmount > 0 ? 'text-emerald-800' : 'text-amber-800'
                  }`}
                >
                  {appliedCoupon.description}
                </p>
                {discountAmount === 0 && subtotal < appliedCoupon.minOrderAmount && (
                  <div className="text-xs bg-amber-100 text-amber-900 font-semibold px-2 py-1 rounded-lg flex items-center gap-1">
                    <span>⚠️ Minimum order ₹{appliedCoupon.minOrderAmount} required for this coupon to apply.</span>
                  </div>
                )}
              </div>
            ) : (
              <div className="bg-slate-50 border border-slate-200 rounded-2xl p-3.5 space-y-2.5">
                <div className="flex items-center gap-1.5 text-xs font-bold text-slate-700">
                  <Tag className="w-3.5 h-3.5 text-emerald-600" />
                  <span>Apply Promo / Coupon Code</span>
                </div>

                <div className="flex gap-2">
                  <input
                    type="text"
                    value={couponInput}
                    onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                    placeholder="Enter coupon (e.g. FOODLO50)"
                    className="flex-1 h-11 text-base sm:text-xs font-mono font-bold bg-white border border-slate-200 rounded-xl px-3 text-slate-800 placeholder-slate-400 placeholder:font-sans placeholder:font-normal placeholder:normal-case focus:outline-emerald-500"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (couponInput.trim()) {
                        applyPromoCode(couponInput.trim())
                      }
                    }}
                    disabled={!couponInput.trim()}
                    className="px-4 h-11 bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-200 disabled:text-slate-500 text-white text-xs font-black rounded-xl transition-colors cursor-pointer"
                  >
                    APPLY
                  </button>
                </div>

                {couponFeedback && (
                  <p
                    className={`text-[11px] font-medium flex items-center gap-1 ${
                      couponFeedback.isError ? 'text-red-600' : 'text-emerald-700'
                    }`}
                  >
                    <span>{couponFeedback.text}</span>
                  </p>
                )}

                {/* Quick Coupon Chips */}
                {availableCoupons.length > 0 && (
                  <div className="pt-2 border-t border-slate-200/60 space-y-1.5">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 block">
                      Available Offers
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {availableCoupons.slice(0, 3).map((cpn) => (
                        <button
                          key={cpn.id}
                          type="button"
                          onClick={() => {
                            setCouponInput(cpn.code)
                            applyPromoCode(cpn.code)
                          }}
                          className="text-xs font-black font-mono bg-white hover:bg-emerald-50 border border-dashed border-emerald-400 text-emerald-800 px-3 py-2 min-h-[38px] rounded-xl flex items-center gap-1.5 transition-colors cursor-pointer"
                        >
                          <Sparkles className="w-3 h-3 text-emerald-600" />
                          <span>{cpn.code}</span>
                          <span className="text-slate-500 font-sans font-normal">
                            ({cpn.discountType === 'flat' ? `₹${cpn.discountValue} OFF` : `${cpn.discountValue}% OFF`})
                          </span>
                          {cpn.applicableCategory && cpn.applicableCategory !== 'All' && (
                            <span className="text-[11px] bg-purple-50 text-purple-700 font-bold px-1.5 py-0.5 rounded">
                              {cpn.applicableCategory}
                            </span>
                          )}
                          {cpn.validDays && !cpn.validDays.includes('All Days') && (
                            <span className="text-[11px] bg-amber-50 text-amber-700 font-bold px-1.5 py-0.5 rounded">
                              {cpn.validDays[0]}
                            </span>
                          )}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Quick Customer Verification when logged out */}
            {!user && (
              <div className="bg-emerald-50/60 border border-emerald-200 rounded-2xl p-3.5 space-y-2.5">
                <div>
                  <span className="text-xs font-black text-emerald-950 block">
                    Quick Mobile Details (For Live Tracking &amp; OTP)
                  </span>
                  <span className="text-xs text-emerald-800">
                    Use any 4-digit PIN (like an ATM PIN) — no SMS OTP delay.
                  </span>
                </div>

                {guestAuthError && (
                  <p className="text-xs font-bold text-rose-700 bg-rose-50 border border-rose-200 rounded-xl px-3 py-2">
                    {guestAuthError}
                  </p>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <input
                    type="tel"
                    inputMode="numeric"
                    maxLength={10}
                    value={guestPhone}
                    onChange={(e) => {
                      setGuestPhone(e.target.value.replace(/\D/g, '').slice(0, 10))
                      setGuestAuthError('')
                    }}
                    placeholder="10-digit Mobile Number"
                    className="w-full h-11 text-base sm:text-xs bg-white border border-slate-200 rounded-xl px-3 text-slate-900 placeholder-slate-400 focus:outline-emerald-500"
                  />
                  <input
                    type="password"
                    inputMode="numeric"
                    maxLength={4}
                    value={guestPin}
                    onChange={(e) => {
                      setGuestPin(e.target.value.replace(/\D/g, '').slice(0, 4))
                      setGuestAuthError('')
                    }}
                    placeholder="4-digit PIN (e.g. 2580)"
                    className="w-full h-11 text-base sm:text-xs bg-white border border-slate-200 rounded-xl px-3 text-slate-900 placeholder-slate-400 focus:outline-emerald-500"
                  />
                </div>

                {!(guestPhone.length >= 10 && isPhoneRegistered(guestPhone)) && (
                  <input
                    type="text"
                    value={guestName}
                    onChange={(e) => {
                      setGuestName(e.target.value)
                      setGuestAuthError('')
                    }}
                    placeholder="Your Full Name (for delivery rider)"
                    className="w-full h-11 text-base sm:text-xs bg-white border border-slate-200 rounded-xl px-3 text-slate-900 placeholder-slate-400 focus:outline-emerald-500"
                  />
                )}
              </div>
            )}

            {/* PAYMENT METHOD SELECTOR */}
            <div className="space-y-3">
              <h3 className="text-xs font-bold text-gray-500 uppercase tracking-wider">
                Select Payment Mode
              </h3>

              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => setPaymentMethod('upi_direct')}
                  className={`p-3 min-h-[76px] rounded-xl border text-left flex flex-col justify-between transition-all cursor-pointer ${
                    paymentMethod === 'upi_direct'
                      ? 'border-emerald-600 bg-emerald-50/60 ring-1 ring-emerald-500'
                      : 'border-gray-200 bg-white hover:border-gray-300'
                  }`}
                >
                  <div className="flex items-center justify-between mb-1.5">
                    <QrCode className="w-4 h-4 text-emerald-600" />
                    <span className="text-xs font-bold bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded">
                      Direct UPI
                    </span>
                  </div>
                  <span className="text-xs font-bold text-gray-900 block leading-tight">
                    Paytm / GPay / QR
                  </span>
                  <span className="text-xs text-gray-500 mt-0.5">
                    To FoodLo Sagwara
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setPaymentMethod('cod')}
                  className={`p-3 min-h-[76px] rounded-xl border text-left flex flex-col justify-between transition-all cursor-pointer ${
                    paymentMethod === 'cod'
                      ? 'border-emerald-600 bg-emerald-50/60 ring-1 ring-emerald-500'
                      : 'border-gray-200 bg-white hover:border-gray-300'
                  }`}
                >
                  <div className="flex items-center justify-between mb-1.5">
                    <Banknote className="w-4 h-4 text-emerald-600" />
                    <span className="text-xs font-bold bg-slate-100 text-slate-700 px-2 py-0.5 rounded">
                      Pay at Door
                    </span>
                  </div>
                  <span className="text-xs font-bold text-gray-900 block leading-tight">
                    Cash on Delivery
                  </span>
                  <span className="text-xs text-gray-500 mt-0.5">
                    Cash or UPI on drop
                  </span>
                </button>
              </div>

              {/* Instant UPI Details Card with Clean Tab Switch */}
              {paymentMethod === 'upi_direct' ? (
                <div className="bg-emerald-50/70 border border-emerald-200 rounded-2xl p-3.5 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <span className="text-xs font-bold uppercase tracking-wider text-emerald-800 block">
                        FoodLo Sagwara Official UPI
                      </span>
                      <span className="text-xs font-black text-slate-900 block truncate">
                        {SAGA_PAYMENT_CONFIG.upiId}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={handleCopyUpiId}
                      className="flex items-center gap-1 text-xs font-bold bg-white text-emerald-800 border border-emerald-300 px-3 py-2 min-h-[40px] rounded-xl hover:bg-emerald-100 transition-colors cursor-pointer shrink-0"
                    >
                      {copiedUpi ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-emerald-600" />
                          <span>Copied!</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5 text-emerald-600" />
                          <span>Copy UPI</span>
                        </>
                      )}
                    </button>
                  </div>

                  {/* Clean Toggle: UPI Intent vs Scan/Save QR */}
                  <div className="grid grid-cols-2 gap-1.5 bg-white p-1 rounded-xl border border-emerald-200">
                    <button
                      type="button"
                      onClick={() => setShowQrStandee(false)}
                      className={`min-h-[40px] px-2 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                        !showQrStandee
                          ? 'bg-emerald-600 text-white shadow-2xs'
                          : 'text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      Pay via UPI App
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowQrStandee(true)}
                      className={`min-h-[40px] px-2 rounded-lg text-xs font-bold flex items-center justify-center gap-1 transition-colors cursor-pointer ${
                        showQrStandee
                          ? 'bg-emerald-600 text-white shadow-2xs'
                          : 'text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      <QrCode className="w-3.5 h-3.5" />
                      <span>Scan / Save QR</span>
                    </button>
                  </div>

                  {!showQrStandee ? (
                    (() => {
                      const upiLinks = getUpiAppLinks({
                        amountInr: grandTotal,
                        orderNumber: 'NEW',
                        isIos,
                      })
                      const handleUpiLaunch = () => {
                        setTimeout(() => {
                          if (typeof document !== 'undefined' && !document.hidden) {
                            setShowIosFallback(true)
                          }
                        }, 1500)
                      }

                      return (
                        <div className="space-y-2.5">
                          <span className="text-xs font-bold text-slate-700 block">
                            Choose UPI App to Pay ₹{grandTotal.toFixed(2)}:
                          </span>

                          {/* Direct App-Specific Schemes (prevents iOS WhatsApp Pay hijack) */}
                          <div className="grid grid-cols-3 gap-2">
                            <a
                              href={upiLinks.gpay}
                              onClick={handleUpiLaunch}
                              className="min-h-[48px] px-2 py-2 bg-white hover:bg-emerald-50 border border-emerald-300 rounded-xl flex flex-col items-center justify-center gap-0.5 text-slate-900 shadow-2xs transition-colors"
                            >
                              <span className="text-xs font-black text-emerald-800">GPay</span>
                              <span className="text-xs font-medium text-slate-500">Direct</span>
                            </a>

                            <a
                              href={upiLinks.phonepe}
                              onClick={handleUpiLaunch}
                              className="min-h-[48px] px-2 py-2 bg-white hover:bg-purple-50 border border-purple-300 rounded-xl flex flex-col items-center justify-center gap-0.5 text-slate-900 shadow-2xs transition-colors"
                            >
                              <span className="text-xs font-black text-purple-800">PhonePe</span>
                              <span className="text-xs font-medium text-slate-500">Direct</span>
                            </a>

                            <a
                              href={upiLinks.paytm}
                              onClick={handleUpiLaunch}
                              className="min-h-[48px] px-2 py-2 bg-white hover:bg-sky-50 border border-sky-300 rounded-xl flex flex-col items-center justify-center gap-0.5 text-slate-900 shadow-2xs transition-colors"
                            >
                              <span className="text-xs font-black text-sky-700">Paytm</span>
                              <span className="text-xs font-medium text-slate-500">Direct</span>
                            </a>
                          </div>

                          {!isIos ? (
                            <a
                              href={upiLinks.generic}
                              className="w-full min-h-[42px] py-2 px-3 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 shadow-xs transition-colors"
                            >
                              <span>Other UPI Apps (BHIM / CRED / Any)</span>
                              <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                            </a>
                          ) : (
                            <div className="bg-white/90 border border-emerald-200 rounded-xl p-2.5 space-y-2">
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-xs text-slate-600">
                                  App didn&apos;t open on iPhone?
                                </span>
                                <button
                                  type="button"
                                  onClick={() => setShowIosFallback((prev) => !prev)}
                                  className="text-xs font-bold text-emerald-700 hover:underline cursor-pointer shrink-0"
                                >
                                  {showIosFallback ? 'Hide Options' : 'More Options'}
                                </button>
                              </div>

                              {showIosFallback && (
                                <div className="pt-1.5 border-t border-emerald-100 flex flex-wrap gap-1.5">
                                  <a
                                    href={upiLinks.gpayLegacy}
                                    className="px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-xs font-bold text-slate-800"
                                  >
                                    GPay (Alt)
                                  </a>
                                  <a
                                    href={upiLinks.phonepeAlt}
                                    className="px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-xs font-bold text-slate-800"
                                  >
                                    PhonePe (Alt)
                                  </a>
                                  <button
                                    type="button"
                                    onClick={() => setShowQrStandee(true)}
                                    className="px-2.5 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-bold cursor-pointer"
                                  >
                                    Scan QR Instead
                                  </button>
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      )
                    })()
                  ) : (
                    <div className="p-3 bg-white rounded-xl border border-emerald-200 text-center space-y-2.5">
                      <p className="text-xs font-bold text-slate-900">
                        FoodLo Sagwara Merchant QR
                      </p>
                      <div className="relative w-44 mx-auto rounded-xl overflow-hidden border border-slate-200 shadow-sm bg-white p-2">
                        <img
                          src={SAGA_PAYMENT_CONFIG.qrImageUrl}
                          alt="FoodLo Sagwara Paytm UPI Standee QR"
                          className="w-full h-auto max-h-48 object-contain"
                        />
                      </div>
                      <p className="text-xs text-slate-600">
                        Pay <strong>₹{grandTotal.toFixed(2)}</strong> • Bank statement may show proprietor name <strong>{SAGA_PAYMENT_CONFIG.merchantName}</strong>.
                      </p>
                      <a
                        href={SAGA_PAYMENT_CONFIG.qrImageUrl}
                        download="foodlo-sagwara-upi-qr.jpg"
                        className="w-full min-h-[40px] py-2 px-3 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1.5"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>Download QR to Pay from Gallery</span>
                      </a>
                    </div>
                  )}

                  {/* Optional UTR Ref Field */}
                  <div className="pt-2 border-t border-emerald-200/60 space-y-1.5">
                    <label className="text-xs font-bold text-slate-700 block">
                      12-Digit UPI Ref / UTR No. (Optional):
                    </label>
                    <input
                      type="text"
                      maxLength={12}
                      value={enteredUtr}
                      onChange={(e) => setEnteredUtr(e.target.value.replace(/\D/g, ''))}
                      placeholder="e.g. 432109876543 (from UPI receipt)"
                      className="w-full h-11 text-base sm:text-xs font-mono bg-white border border-emerald-300 rounded-xl px-3 text-slate-800 placeholder-slate-400 focus:outline-emerald-500"
                    />
                  </div>
                </div>
              ) : (
                <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 text-xs text-slate-600 space-y-1">
                  <div className="font-bold text-slate-800 flex items-center gap-1.5">
                    <Banknote className="w-4 h-4 text-emerald-600" />
                    <span>Pay at Doorstep Options:</span>
                  </div>
                  <p className="text-xs text-slate-500">
                    Pay the rider in physical cash or scan the FoodLo Doorstep UPI QR on arrival.
                  </p>
                </div>
              )}
            </div>

            {/* Bill Details */}
            <div className="bg-gray-50 rounded-2xl p-4 border border-gray-100 space-y-2">
              <h3 className="text-xs font-bold text-gray-500 uppercase tracking-wider mb-2">
                Bill Summary
              </h3>

              <div className="flex justify-between items-center text-xs text-gray-600">
                <span>Item Subtotal</span>
                <span>₹{subtotal.toFixed(2)}</span>
              </div>
              {discountAmount > 0 && (
                <div className="flex justify-between items-center text-xs text-emerald-700 font-bold bg-emerald-50 px-2.5 py-1.5 rounded-lg border border-emerald-200">
                  <span className="flex items-center gap-1">
                    <Ticket className="w-3.5 h-3.5" />
                    <span>Promo Discount ({appliedCoupon?.code})</span>
                  </span>
                  <span>-₹{discountAmount.toFixed(2)}</span>
                </div>
              )}
              <div className="flex justify-between items-center text-xs text-gray-600">
                <span>Delivery Fee ({deliveryInfo.distanceKm} km)</span>
                <span>
                  {!isDeliverable ? (
                    <span className="text-rose-600 font-bold">Unavailable</span>
                  ) : deliveryFee === 0 ? (
                    <span className="text-emerald-600 font-semibold">FREE</span>
                  ) : (
                    `₹${deliveryFee.toFixed(2)}`
                  )}
                </span>
              </div>
              {(!isDeliverable || deliveryInfo.extraFee > 0) && (
                <div className={`text-xs px-2.5 py-1.5 rounded-lg flex items-center justify-between gap-2 ${
                  isDeliverable ? 'text-emerald-800 bg-emerald-50' : 'text-rose-800 bg-rose-50'
                }`}>
                  <span>{deliveryInfo.breakdown}</span>
                  <span className="font-bold shrink-0">
                    {!isDeliverable ? 'Out of Range' : `+₹${deliveryInfo.extraFee}`}
                  </span>
                </div>
              )}
              <div className="flex justify-between items-center text-xs text-gray-600">
                <span>Platform Fee (Same menu price)</span>
                <span>₹{platformFee.toFixed(2)}</span>
              </div>

              <div className="pt-2 border-t border-dashed border-gray-200 flex justify-between items-center">
                <span className="text-sm font-bold text-gray-900">Grand Total</span>
                <span className="text-base font-extrabold text-emerald-600">
                  ₹{grandTotal.toFixed(2)}
                </span>
              </div>
            </div>

            {/* Fresh Cooking & Cancellation Policy */}
            <div className="bg-amber-50 border border-amber-200/80 rounded-xl p-3 flex items-start gap-2.5 text-xs text-amber-900">
              <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <div>
                <span className="font-bold block text-amber-950">Kitchen Preparation Policy:</span>
                <p className="text-xs text-amber-800 mt-0.5 leading-relaxed">
                  Once the kitchen confirms and begins fresh cooking, orders cannot be cancelled.
                </p>
              </div>
            </div>

            {/* Safety Protocol Badge */}
            <div className="bg-emerald-50/50 border border-emerald-100/80 rounded-xl p-3 flex items-center gap-3 mb-4">
              <div className="w-8 h-8 rounded-full bg-emerald-600 text-white flex items-center justify-center shrink-0">
                <ShieldCheck className="w-4 h-4" />
              </div>
              <div className="text-xs">
                <p className="font-bold text-emerald-900">Safe &amp; Clean Delivery</p>
                <p className="text-gray-600 text-xs">
                  Fresh food prepared cleanly &amp; delivered safely to your door.
                </p>
              </div>
            </div>
          </div>
        )}

        {/* Footer Checkout CTA */}
        {items.length > 0 && !createdOrder && (
          <div className="p-4 pb-[max(1rem,env(safe-area-inset-bottom))] border-t border-gray-100 bg-white sticky bottom-0 z-20 shadow-lg shrink-0">
            <button
              onClick={handleCheckout}
              disabled={isCheckoutDisabled}
              className={`w-full font-bold py-3.5 px-5 rounded-2xl flex items-center justify-between gap-2 transition-all tap-feedback ${
                isCheckoutDisabled
                  ? 'bg-slate-200 text-slate-700 cursor-not-allowed shadow-none'
                  : 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-[0px_4px_20px_rgba(16,185,129,0.35)] cursor-pointer'
              }`}
            >
              <div className="flex flex-col text-left">
                <span
                  className={`text-xs uppercase font-bold tracking-wider ${
                    isCheckoutDisabled ? 'text-slate-600' : 'text-emerald-100'
                  }`}
                >
                  {isStoreClosed
                    ? 'Kitchen Closed'
                    : hasOutOfStock
                    ? 'Unavailable Dish in Cart'
                    : !activeAddress
                    ? 'Set Address First'
                    : isBelowMinimumOrder
                    ? 'Min Order Value ₹200'
                    : !isDeliverable
                    ? 'Distance Exceeded'
                    : `Total Payable (${paymentMethod === 'cod' ? 'COD' : 'Paytm / UPI'})`}
                </span>
                <span className="text-base font-extrabold">₹{grandTotal.toFixed(2)}</span>
              </div>

              <div className="flex items-center gap-1.5 text-sm font-extrabold">
                <span>
                  {isPlacingOrder
                    ? 'Confirming...'
                    : isStoreClosed
                    ? 'Kitchen Closed'
                    : hasOutOfStock
                    ? 'Remove Unavailable'
                    : !activeAddress
                    ? 'Add Address'
                    : isBelowMinimumOrder
                    ? `Add ₹${amountNeededForMinimum.toFixed(0)} More`
                    : !isDeliverable
                    ? `Max ${maxDeliveryRadiusKm} km Range`
                    : 'Place Order'}
                </span>
                <ArrowRight className="w-4 h-4 shrink-0" />
              </div>
            </button>
          </div>
        )}
      </div>

      {/* Delivery Address Management Modal */}
      <AddressModal
        isOpen={isAddressModalOpen}
        onClose={() => setIsAddressModalOpen(false)}
      />
    </div>
  )
}
