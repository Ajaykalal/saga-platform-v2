'use client'

import React, { useState, useEffect } from 'react'
import { createPortal } from 'react-dom'
import Link from 'next/link'
import {
  User,
  Phone,
  Lock,
  ArrowRight,
  ArrowLeft,
  MapPin,
  Home,
  Briefcase,
  GraduationCap,
  Plus,
  Trash2,
  Edit2,
  Check,
  ShoppingBag,
  Receipt,
  LogOut,
  ChevronRight,
  Store,
  Bike,
  MessageCircle,
  Headphones,
  CheckCircle2,
  Eye,
  EyeOff,
  CreditCard,
  Download,
  RotateCw,
  LocateFixed,
  Loader2,
  ShieldCheck,
  Navigation,
} from 'lucide-react'
import { useAuth, recordSupportRequest } from '@/lib/context/AuthContext'
import { useCart } from '@/lib/context/CartContext'
import { getPaymentConfig } from '@/lib/config/paymentConfig'
import { getStoredCafes, getStoredMenuItems } from '@/lib/services/cafeService'
import { getOrdersForUser, SAGA_ORDERS_EVENT } from '@/lib/services/orderService'
import {
  getStoredAddresses,
  getActiveAddress,
  setActiveAddress,
  saveUserAddress,
  deleteUserAddress,
  detectCurrentBrowserLocation,
  getPresetDistanceFromHub,
  calculateDeliveryFee,
  SAGWARA_LOCALITIES,
  SAGWARA_POSTAL_CODE,
  MAX_DELIVERY_RANGE_KM,
  SAGA_ADDRESS_EVENT,
  type GpsDetectionResult,
} from '@/lib/services/addressService'
import { getDynamicConfig } from '@/lib/services/configService'
import type { Order, UserAddress } from '@/lib/supabase/types'
import Navbar from '@/components/Navbar'

export default function ProfilePage() {
  const { user, loginWithPhonePin, registerWithPhonePin, logout, isPhoneRegistered } = useAuth()
  const { activeAddress: cartAddress, addItem, openCart } = useCart()

  // Authentication State for Logged Out users
  const [isRegisterMode, setIsRegisterMode] = useState(false)
  const [phoneNumber, setPhoneNumber] = useState('')
  const [fullName, setFullName] = useState('')
  const [pin, setPin] = useState('')
  const [showPin, setShowPin] = useState(false)
  const [authLoading, setAuthLoading] = useState(false)
  const [authError, setAuthError] = useState('')
  const [authSuccess, setAuthSuccess] = useState('')

  // Swiggy/Zomato Drill-Down Account Section (null = calm Account Hub list)
  const [activeSection, setActiveSection] = useState<'orders' | 'payments' | 'addresses' | 'support' | null>(null)

  // Real data state
  const [orders, setOrders] = useState<Order[]>([])
  const [addresses, setAddresses] = useState<UserAddress[]>([])
  const [selectedAddressId, setSelectedAddressId] = useState<string>('')

  // Address form modal/state
  const [isEditingAddress, setIsEditingAddress] = useState(false)
  const [editingAddressId, setEditingAddressId] = useState<string | null>(null)
  const [addrLabel, setAddrLabel] = useState<'Home' | 'Work' | 'Hostel' | 'Other'>('Home')
  const [addrRecipient, setAddrRecipient] = useState('')
  const [addrPhone, setAddrPhone] = useState('')
  const [addrFlat, setAddrFlat] = useState('')
  const [addrBuilding, setAddrBuilding] = useState('')
  const [addrStreet, setAddrStreet] = useState('')
  const [addrLandmark, setAddrLandmark] = useState('')
  const [addrCity, setAddrCity] = useState('Sagwara')
  const [addrPostalCode, setAddrPostalCode] = useState(SAGWARA_POSTAL_CODE)
  const [addrDistanceKm, setAddrDistanceKm] = useState<number>(0.6)
  const [addrLatitude, setAddrLatitude] = useState<number | undefined>(23.6808)
  const [addrLongitude, setAddrLongitude] = useState<number | undefined>(74.0246)
  const [addrVerificationMethod, setAddrVerificationMethod] = useState<'gps' | 'locality' | 'manual'>('locality')
  const [isDetectingGps, setIsDetectingGps] = useState(false)
  const [gpsStatus, setGpsStatus] = useState<GpsDetectionResult | null>(null)
  const [addrIsDefault, setAddrIsDefault] = useState(false)
  const [addrError, setAddrError] = useState('')
  const [addrSuccess, setAddrSuccess] = useState('')
  const [mounted, setMounted] = useState(false)
  const addrScrollRef = React.useRef<HTMLDivElement>(null)
  const maxRangeKm = getDynamicConfig().maxDeliveryRadiusKm || MAX_DELIVERY_RANGE_KM

  useEffect(() => {
    setMounted(true)
  }, [])

  useEffect(() => {
    if (!isEditingAddress) return
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsEditingAddress(false)
        setEditingAddressId(null)
      }
    }
    window.addEventListener('keydown', handleKey)
    return () => {
      document.body.style.overflow = prevOverflow
      window.removeEventListener('keydown', handleKey)
    }
  }, [isEditingAddress])

  // Load orders and addresses
  const loadData = React.useCallback(() => {
    const storedOrders = getOrdersForUser(user)
    setOrders(storedOrders)

    const storedAddresses = getStoredAddresses()
    setAddresses(storedAddresses)

    const active = getActiveAddress()
    setSelectedAddressId(active?.id || (storedAddresses[0]?.id ?? ''))
  }, [user])

  useEffect(() => {
    loadData()
    window.addEventListener(SAGA_ORDERS_EVENT, loadData)
    window.addEventListener(SAGA_ADDRESS_EVENT, loadData)
    window.addEventListener('storage', loadData)

    return () => {
      window.removeEventListener(SAGA_ORDERS_EVENT, loadData)
      window.removeEventListener(SAGA_ADDRESS_EVENT, loadData)
      window.removeEventListener('storage', loadData)
    }
  }, [loadData, activeSection])

  const handleRepeatOrder = (order: Order) => {
    const cafes = getStoredCafes()
    const menuItems = getStoredMenuItems()
    const cafe = cafes.find((c) => c.id === order.cafe_id) || cafes[0]
    order.items.forEach((orderItem) => {
      const menuItem = menuItems.find((m) => m.id === orderItem.menu_item_id) || {
        id: orderItem.menu_item_id,
        cafe_id: order.cafe_id,
        name: orderItem.name,
        description: '',
        price_inr: orderItem.price_inr,
        category: 'Meals',
        image_url: orderItem.image_url || cafe.banner_url || '',
        is_veg: orderItem.is_veg ?? true,
        is_available: true,
        preparation_time_min: 15,
        tags: [],
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      }
      for (let i = 0; i < orderItem.quantity; i++) {
        addItem(menuItem, { id: cafe.id, name: cafe.name, slug: cafe.slug })
      }
    })
    openCart()
  }

  // Handle Log In / Register Submit
  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setAuthError('')
    setAuthSuccess('')
    setAuthLoading(true)

    try {
      if (isRegisterMode) {
        const res = await registerWithPhonePin(fullName, phoneNumber, pin)
        if (!res.success) {
          setAuthError(res.message || 'Registration failed. Please check your details.')
        } else {
          setAuthSuccess('Account created successfully!')
        }
      } else {
        const res = await loginWithPhonePin(phoneNumber, pin)
        if (!res.success) {
          setAuthError(res.message || 'Invalid mobile number or 4-digit PIN.')
        } else {
          setAuthSuccess('Welcome back!')
        }
      }
    } catch {
      setAuthError('An unexpected error occurred. Please try again.')
    } finally {
      setAuthLoading(false)
    }
  }

  // Handle Address Save
  const handleSaveAddress = (e: React.FormEvent) => {
    e.preventDefault()
    setAddrError('')
    setAddrSuccess('')

    const showValidationError = (msg: string) => {
      setAddrError(msg)
      addrScrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' })
    }

    if (!addrRecipient.trim()) {
      showValidationError('Please enter recipient name')
      return
    }
    if (!addrPhone.trim() || addrPhone.replace(/\D/g, '').length < 10) {
      showValidationError('Please enter a valid 10-digit mobile number')
      return
    }
    if (!addrFlat.trim()) {
      showValidationError('Please enter flat/house number')
      return
    }
    if (!addrStreet.trim()) {
      showValidationError('Please enter street or area in Sagwara')
      return
    }
    const cleanCity = addrCity.trim() || 'Sagwara'
    if (!/sagwara/i.test(cleanCity)) {
      showValidationError(`Sorry, delivery is only available inside Sagwara (entered city: "${cleanCity}").`)
      return
    }
    const cleanPin = addrPostalCode.replace(/\D/g, '')
    if (cleanPin !== SAGWARA_POSTAL_CODE) {
      showValidationError(`Delivery is limited to Sagwara PIN ${SAGWARA_POSTAL_CODE}.`)
      return
    }
    if (addrDistanceKm > maxRangeKm) {
      showValidationError(
        `This location is ${addrDistanceKm.toFixed(1)} km away. Delivery is only available within ${maxRangeKm} km.`
      )
      return
    }

    const payload = {
      id: editingAddressId || undefined,
      label: addrLabel,
      recipient_name: addrRecipient.trim(),
      phone: addrPhone.trim(),
      flat_house_no: addrFlat.trim(),
      building_name: addrBuilding.trim(),
      area_street: addrStreet.trim(),
      landmark: addrLandmark.trim(),
      city: cleanCity,
      postal_code: cleanPin,
      distance_km: Number(addrDistanceKm) || 1.5,
      latitude: addrLatitude,
      longitude: addrLongitude,
      verification_method: addrVerificationMethod,
      is_default: addrIsDefault,
    }

    const saved = saveUserAddress(payload)
    if (addrIsDefault) {
      setActiveAddress(saved.id)
      setSelectedAddressId(saved.id)
    }

    setAddrSuccess('Address saved successfully!')
    setTimeout(() => {
      setIsEditingAddress(false)
      setEditingAddressId(null)
      resetAddressForm()
      loadData()
    }, 800)
  }

  const handleStartEdit = (addr: UserAddress) => {
    setEditingAddressId(addr.id)
    setAddrLabel(addr.label)
    setAddrRecipient(addr.recipient_name)
    setAddrPhone(addr.phone)
    setAddrFlat(addr.flat_house_no)
    setAddrBuilding(addr.building_name || '')
    setAddrStreet(addr.area_street)
    setAddrLandmark(addr.landmark || '')
    setAddrCity(addr.city || 'Sagwara')
    setAddrPostalCode(addr.postal_code || SAGWARA_POSTAL_CODE)
    setAddrDistanceKm(addr.distance_km || 1.5)
    setAddrLatitude(addr.latitude)
    setAddrLongitude(addr.longitude)
    setAddrVerificationMethod(addr.verification_method || 'locality')
    setGpsStatus(null)
    setAddrIsDefault(addr.is_default)
    setIsEditingAddress(true)
  }

  const handleStartAdd = () => {
    resetAddressForm()
    setEditingAddressId(null)
    setIsEditingAddress(true)
  }

  const resetAddressForm = () => {
    const defaultPreset = SAGWARA_LOCALITIES[0]
    setAddrLabel('Home')
    setAddrRecipient(user?.full_name || '')
    setAddrPhone(user?.phone || '')
    setAddrFlat('')
    setAddrBuilding('')
    setAddrStreet(defaultPreset.area)
    setAddrLandmark(defaultPreset.landmark)
    setAddrCity('Sagwara')
    setAddrPostalCode(SAGWARA_POSTAL_CODE)
    setAddrDistanceKm(getPresetDistanceFromHub(defaultPreset))
    setAddrLatitude(defaultPreset.lat)
    setAddrLongitude(defaultPreset.lng)
    setAddrVerificationMethod('locality')
    setGpsStatus(null)
    setAddrIsDefault(false)
    setAddrError('')
    setAddrSuccess('')
  }

  const handleDetectAddressGps = async () => {
    setAddrError('')
    setIsDetectingGps(true)
    const result = await detectCurrentBrowserLocation()
    setIsDetectingGps(false)
    setGpsStatus(result)

    if (!result.success || !result.coords) {
      setAddrError(result.errorMessage || 'Unable to detect GPS location.')
      addrScrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' })
      return
    }

    setAddrLatitude(result.coords.lat)
    setAddrLongitude(result.coords.lng)
    setAddrVerificationMethod('gps')
    setAddrDistanceKm(result.distanceKm ?? 0.5)
    if (result.formattedArea) setAddrStreet(result.formattedArea)
    if (result.landmarkSuggestion && !addrLandmark) setAddrLandmark(result.landmarkSuggestion)
    if (result.city) setAddrCity(result.city)
    if (result.postalCode) setAddrPostalCode(result.postalCode)

    if (!result.withinRange) {
      setAddrError(
        result.errorMessage ||
          `GPS location is ${result.distanceKm?.toFixed(1)} km away — beyond our ${maxRangeKm} km Sagwara zone.`
      )
      addrScrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' })
    }
  }

  const handleDeleteAddress = (id: string) => {
    if (addresses.length <= 1) return
    if (confirm('Are you sure you want to delete this address?')) {
      deleteUserAddress(id)
      loadData()
    }
  }

  const handleSelectActiveAddress = (id: string) => {
    const target = addresses.find((a) => a.id === id)
    if (target) {
      saveUserAddress({
        ...target,
        is_default: true,
      })
    }
    setActiveAddress(id)
    setSelectedAddressId(id)
    loadData()
  }

  const paymentConfig = getPaymentConfig()

  return (
    <div className="min-h-screen bg-[#F9FAFB] pb-48 md:pb-16">
      {/* Top Navbar */}
      <Navbar />

      <main className="max-w-4xl mx-auto px-4 sm:px-6 pt-6 space-y-6">
        {/* ========================================================= */}
        {/* CASE 1: USER IS NOT LOGGED IN (CUSTOMER SIGN UP / LOGIN) */}
        {/* ========================================================= */}
        {!user ? (
          <div className="bg-white rounded-3xl p-6 sm:p-8 shadow-xs border border-gray-100 space-y-6">
            <div className="text-center space-y-2">
              <div className="w-16 h-16 rounded-3xl bg-gradient-to-br from-emerald-500 to-teal-700 text-white flex items-center justify-center font-black text-2xl mx-auto shadow-md">
                FL
              </div>
              <h2 className="text-xl sm:text-2xl font-black text-gray-900">
                {isRegisterMode ? 'Create Customer Account' : 'Welcome to FoodLo'}
              </h2>
              <p className="text-xs sm:text-sm text-gray-500">
                {isRegisterMode
                  ? 'Sign up with your mobile number to start ordering in Sagwara'
                  : 'Enter your 10-digit mobile number and 4-digit PIN'}
              </p>
            </div>

            {/* Error / Success Messages */}
            {authError && (
              <div className="p-3.5 bg-rose-50 border border-rose-200 text-rose-800 rounded-2xl text-xs font-semibold animate-shake">
                {authError}
              </div>
            )}
            {authSuccess && (
              <div className="p-3.5 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-2xl text-xs font-semibold flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                <span>{authSuccess}</span>
              </div>
            )}

            <form onSubmit={handleAuthSubmit} noValidate className="space-y-4">
              {/* Full Name (Sign Up only) */}
              {isRegisterMode && (
                <div className="space-y-1.5">
                  <label className="text-xs font-bold uppercase tracking-wider text-gray-600">
                    Full Name
                  </label>
                  <div className="relative">
                    <User className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400" />
                    <input
                      type="text"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="e.g. Rahul Sharma"
                      className="w-full h-12 pl-10 pr-4 bg-gray-50 border border-gray-200 rounded-2xl text-base sm:text-sm font-medium focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 transition-all"
                    />
                  </div>
                </div>
              )}

              {/* Mobile Number */}
              <div className="space-y-1.5">
                <label className="text-xs font-bold uppercase tracking-wider text-gray-600">
                  Mobile Number
                </label>
                <div className="relative">
                  <div className="absolute left-3.5 top-1/2 -translate-y-1/2 flex items-center gap-1 text-gray-500 font-bold text-sm">
                    <Phone className="w-4 h-4 text-gray-400" />
                    <span>+91</span>
                  </div>
                  <input
                    type="tel"
                    inputMode="numeric"
                    value={phoneNumber}
                    onChange={(e) => setPhoneNumber(e.target.value.replace(/\D/g, '').slice(0, 10))}
                    placeholder="98765 43210"
                    maxLength={10}
                    className="w-full h-12 pl-18 pr-4 bg-gray-50 border border-gray-200 rounded-2xl text-base sm:text-sm font-bold tracking-wider focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 transition-all"
                  />
                </div>
              </div>

              {/* 4-Digit Password / PIN */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold uppercase tracking-wider text-gray-600">
                    4-Digit Secret PIN
                  </label>
                  {!isRegisterMode && (
                    <a
                      href={`https://wa.me/${paymentConfig.supportWhatsApp}?text=${encodeURIComponent(
                        `Hello FoodLo Support, I need help resetting my login PIN for mobile: ${phoneNumber || '+91'}. Please assist!`
                      )}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={(e) => {
                        const cleanNum = phoneNumber.replace(/\D/g, '')
                        if (cleanNum.length < 10) {
                          e.preventDefault()
                          setAuthError('Enter your 10-digit mobile number above before requesting a PIN reset.')
                          return
                        }
                        recordSupportRequest(cleanNum, 'forgot_pin')
                      }}
                      className="text-xs font-bold text-emerald-700 hover:text-emerald-800 flex items-center gap-1 min-h-[40px] px-2 -mr-2"
                    >
                      <MessageCircle className="w-3.5 h-3.5 text-emerald-500" />
                      Forgot PIN?
                    </a>
                  )}
                </div>

                <div className="relative">
                  <Lock className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400" />
                  <input
                    type={showPin ? 'text' : 'password'}
                    inputMode="numeric"
                    value={pin}
                    onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
                    placeholder="Enter 4-digit PIN"
                    maxLength={4}
                    className="w-full h-12 pl-10 pr-12 bg-gray-50 border border-gray-200 rounded-2xl text-left text-base font-black tracking-widest focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 transition-all font-mono placeholder:tracking-normal placeholder:font-sans placeholder:font-medium placeholder:text-sm"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPin(!showPin)}
                    aria-label={showPin ? 'Hide PIN' : 'Show PIN'}
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-gray-500 hover:text-gray-700 p-2 min-w-[40px] min-h-[40px] flex items-center justify-center cursor-pointer"
                  >
                    {showPin ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
                <p className="text-xs text-gray-500">
                  {isRegisterMode
                    ? 'Choose any 4-digit PIN (like an ATM PIN) — no waiting for SMS OTPs.'
                    : 'Enter your 4-digit PIN (no SMS OTP needed).'}
                </p>
              </div>

              {/* Submit CTA */}
              <button
                type="submit"
                disabled={authLoading}
                className="w-full h-12 bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-sm rounded-2xl shadow-md flex items-center justify-center gap-2 tap-feedback transition-all cursor-pointer disabled:opacity-60"
              >
                <span>
                  {authLoading
                    ? 'Verifying...'
                    : isRegisterMode
                    ? 'Create Account'
                    : 'Sign In to FoodLo'}
                </span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </form>

            {/* Toggle Mode */}
            <div className="pt-2 text-center">
              <button
                type="button"
                onClick={() => {
                  setIsRegisterMode(!isRegisterMode)
                  setAuthError('')
                  setAuthSuccess('')
                }}
                className="text-xs font-bold text-gray-600 hover:text-emerald-700 transition-colors min-h-[40px] px-3 inline-flex items-center"
              >
                {isRegisterMode ? (
                  <span>
                    Already have an account? <strong className="text-emerald-600 underline">Sign In</strong>
                  </span>
                ) : (
                  <span>
                    New customer on FoodLo? <strong className="text-emerald-600 underline">Create Account</strong>
                  </span>
                )}
              </button>
            </div>
          </div>
        ) : (
          /* ========================================================= */
          /* CASE 2: USER IS LOGGED IN (SWIGGY / ZOMATO ACCOUNT HUB)   */
          /* ========================================================= */
          <div className="space-y-5">
            {activeSection === null ? (
              <>
                {/* Customer Profile Card */}
                <div className="bg-white rounded-3xl p-5 sm:p-6 shadow-xs border border-gray-100 flex items-center justify-between gap-4">
                  <div className="flex items-center gap-3.5 min-w-0">
                    <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-emerald-500 to-teal-700 text-white flex items-center justify-center font-black text-xl shadow-md shrink-0">
                      {user.full_name?.slice(0, 2).toUpperCase() || 'CU'}
                    </div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h1 className="text-base sm:text-lg font-black text-gray-900 truncate">
                          {user.full_name || 'Customer'}
                        </h1>
                        <span className="text-xs font-bold bg-emerald-100 text-emerald-800 px-2.5 py-0.5 rounded-full shrink-0">
                          FoodLo Diner
                        </span>
                      </div>
                      <p className="text-xs sm:text-sm text-gray-600 font-medium mt-0.5">
                        {user.phone || '+91 99000 12345'}
                      </p>
                      <p className="text-xs text-emerald-700 font-semibold mt-0.5 flex items-center gap-1">
                        <MapPin className="w-3.5 h-3.5 text-emerald-600" />
                        <span>Sagwara, Rajasthan</span>
                      </p>
                    </div>
                  </div>

                  {/* Logout Button */}
                  <button
                    onClick={logout}
                    aria-label="Log Out"
                    className="min-w-[44px] min-h-[44px] px-3.5 py-2 rounded-xl bg-gray-50 hover:bg-rose-50 text-gray-700 hover:text-rose-600 border border-gray-200 hover:border-rose-200 text-xs font-bold flex items-center justify-center gap-1.5 transition-all tap-feedback cursor-pointer shrink-0"
                    title="Log Out"
                  >
                    <LogOut className="w-4 h-4" />
                    <span className="hidden sm:inline">Logout</span>
                  </button>
                </div>

                {/* Swiggy / Zomato Clean Grouped Account Menu List */}
                <div className="bg-white rounded-3xl border border-gray-100 shadow-xs overflow-hidden divide-y divide-gray-100">
                  <button
                    type="button"
                    onClick={() => setActiveSection('orders')}
                    className="w-full p-4 sm:px-5 min-h-[72px] flex items-center justify-between gap-3 hover:bg-slate-50 transition-colors text-left cursor-pointer group"
                  >
                    <div className="flex items-center gap-3.5 min-w-0">
                      <div className="w-11 h-11 rounded-2xl bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0 group-hover:bg-emerald-100 transition-colors">
                        <ShoppingBag className="w-5 h-5" />
                      </div>
                      <div className="min-w-0">
                        <span className="text-sm font-extrabold text-gray-900 block">
                          Your Orders
                        </span>
                        <span className="text-xs text-gray-500 block truncate">
                          Track live deliveries, view receipts &amp; repeat favorites
                        </span>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="text-xs font-bold bg-slate-100 text-slate-700 px-2.5 py-1 rounded-full">
                        {orders.length}
                      </span>
                      <ChevronRight className="w-4 h-4 text-gray-400 group-hover:text-emerald-600 group-hover:translate-x-0.5 transition-all" />
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setActiveSection('payments')}
                    className="w-full p-4 sm:px-5 min-h-[72px] flex items-center justify-between gap-3 hover:bg-slate-50 transition-colors text-left cursor-pointer group"
                  >
                    <div className="flex items-center gap-3.5 min-w-0">
                      <div className="w-11 h-11 rounded-2xl bg-blue-50 text-blue-700 flex items-center justify-center shrink-0 group-hover:bg-blue-100 transition-colors">
                        <CreditCard className="w-5 h-5" />
                      </div>
                      <div className="min-w-0">
                        <span className="text-sm font-extrabold text-gray-900 block">
                          Payments &amp; History
                        </span>
                        <span className="text-xs text-gray-500 block truncate">
                          View UPI receipts, COD settlements &amp; transaction status
                        </span>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="text-xs font-semibold text-gray-500 hidden sm:inline">
                        UPI / Cash
                      </span>
                      <ChevronRight className="w-4 h-4 text-gray-400 group-hover:text-emerald-600 group-hover:translate-x-0.5 transition-all" />
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setActiveSection('addresses')}
                    className="w-full p-4 sm:px-5 min-h-[72px] flex items-center justify-between gap-3 hover:bg-slate-50 transition-colors text-left cursor-pointer group"
                  >
                    <div className="flex items-center gap-3.5 min-w-0">
                      <div className="w-11 h-11 rounded-2xl bg-amber-50 text-amber-700 flex items-center justify-center shrink-0 group-hover:bg-amber-100 transition-colors">
                        <MapPin className="w-5 h-5" />
                      </div>
                      <div className="min-w-0">
                        <span className="text-sm font-extrabold text-gray-900 block">
                          Saved Addresses
                        </span>
                        <span className="text-xs text-gray-500 block truncate">
                          Add, edit or switch Home, Hostel &amp; Work drop pins
                        </span>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="text-xs font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 px-2.5 py-1 rounded-full">
                        {addresses.length} saved
                      </span>
                      <ChevronRight className="w-4 h-4 text-gray-400 group-hover:text-emerald-600 group-hover:translate-x-0.5 transition-all" />
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setActiveSection('support')}
                    className="w-full p-4 sm:px-5 min-h-[72px] flex items-center justify-between gap-3 hover:bg-slate-50 transition-colors text-left cursor-pointer group"
                  >
                    <div className="flex items-center gap-3.5 min-w-0">
                      <div className="w-11 h-11 rounded-2xl bg-purple-50 text-purple-700 flex items-center justify-center shrink-0 group-hover:bg-purple-100 transition-colors">
                        <Headphones className="w-5 h-5" />
                      </div>
                      <div className="min-w-0">
                        <span className="text-sm font-extrabold text-gray-900 block">
                          Help &amp; Support
                        </span>
                        <span className="text-xs text-gray-500 block truncate">
                          Chat on WhatsApp, check support hours &amp; helpline
                        </span>
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-gray-400 group-hover:text-emerald-600 group-hover:translate-x-0.5 transition-all" />
                  </button>

                  <button
                    type="button"
                    onClick={() => window.dispatchEvent(new CustomEvent('foodlo:open-install-prompt'))}
                    className="w-full p-4 sm:px-5 min-h-[72px] flex items-center justify-between gap-3 hover:bg-slate-50 transition-colors text-left cursor-pointer group"
                  >
                    <div className="flex items-center gap-3.5 min-w-0">
                      <div className="w-11 h-11 rounded-2xl bg-teal-50 text-teal-700 flex items-center justify-center shrink-0 group-hover:bg-teal-100 transition-colors">
                        <Download className="w-5 h-5" />
                      </div>
                      <div className="min-w-0">
                        <span className="text-sm font-extrabold text-gray-900 block">
                          Install FoodLo App
                        </span>
                        <span className="text-xs text-gray-500 block truncate">
                          Add shortcut to Home Screen for 1-tap ordering
                        </span>
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-gray-400 group-hover:text-emerald-600 group-hover:translate-x-0.5 transition-all" />
                  </button>
                </div>
              </>
            ) : (
              /* Focused Drill-Down Sub-View Back Header */
              <div className="bg-white rounded-2xl px-4 py-3 border border-gray-100 shadow-xs flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setActiveSection(null)}
                  aria-label="Back to Account"
                  className="min-w-[44px] min-h-[44px] rounded-xl bg-slate-50 hover:bg-emerald-50 text-slate-700 hover:text-emerald-700 border border-slate-200 flex items-center justify-center transition-colors cursor-pointer shrink-0"
                >
                  <ArrowLeft className="w-4 h-4" />
                </button>
                <div className="min-w-0">
                  <h1 className="text-base font-black text-gray-900 truncate">
                    {activeSection === 'orders'
                      ? 'Your Orders'
                      : activeSection === 'payments'
                      ? 'Payments & History'
                      : activeSection === 'addresses'
                      ? 'Saved Addresses'
                      : 'Help & Support'}
                  </h1>
                  <p className="text-xs text-gray-500 truncate">
                    {user.full_name} • Account
                  </p>
                </div>
              </div>
            )}

            {/* DRILL-DOWN 1: MY ORDERS */}
            {activeSection === 'orders' && (
              <div className="space-y-4 animate-fadeIn">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-black text-gray-900">Recent Food Orders</h2>
                  <span className="text-xs text-gray-500">{orders.length} total</span>
                </div>

                {orders.length === 0 ? (
                  <div className="bg-white rounded-3xl p-8 text-center border border-gray-100 space-y-3">
                    <div className="w-12 h-12 rounded-2xl bg-gray-50 text-gray-400 flex items-center justify-center mx-auto">
                      <ShoppingBag className="w-6 h-6" />
                    </div>
                    <p className="text-sm font-bold text-gray-800">No orders placed yet</p>
                    <p className="text-xs text-gray-500">
                      Explore cafes and order fresh food right to your doorstep in Sagwara!
                    </p>
                    <Link
                      href="/menu"
                      className="inline-flex items-center gap-1.5 bg-emerald-600 text-white font-extrabold text-xs px-5 py-2.5 min-h-[44px] rounded-xl shadow-xs hover:bg-emerald-700 transition-colors"
                    >
                      Browse Menu
                    </Link>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {orders.map((order) => (
                      <div
                        key={order.id}
                        className="bg-white rounded-2xl p-4 border border-gray-100 shadow-xs space-y-3"
                      >
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-xs font-black text-gray-900">
                              #{order.order_number}
                            </span>
                            <span
                              className={`text-xs font-black uppercase px-2 py-0.5 rounded-full ${
                                order.status === 'delivered'
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : order.status === 'cancelled'
                                  ? 'bg-rose-100 text-rose-800'
                                  : 'bg-amber-100 text-amber-800'
                              }`}
                            >
                              {order.status.replace(/_/g, ' ')}
                            </span>
                          </div>
                          <span className="text-xs font-black text-gray-900">
                            ₹{order.total_amount_inr}
                          </span>
                        </div>

                        {/* Order Items summary */}
                        <div className="text-xs text-gray-600 divide-y divide-gray-50">
                          {order.items?.map((it, idx) => (
                            <div key={idx} className="py-1 flex justify-between">
                              <span>
                                {it.quantity}x {it.name}
                              </span>
                              <span className="text-gray-400">₹{it.price_inr * it.quantity}</span>
                            </div>
                          ))}
                        </div>

                        {/* Date, Reorder & Track Action */}
                        <div className="pt-2 border-t border-gray-100 flex flex-wrap items-center justify-between gap-2 text-xs text-gray-500">
                          <span>{new Date(order.created_at).toLocaleDateString()}</span>
                          <div className="flex items-center gap-2">
                            <Link
                              href={`/orders/${order.id}`}
                              className="font-bold text-emerald-700 hover:text-emerald-800 flex items-center gap-1 py-2 px-2 min-h-[40px]"
                            >
                              <span>{order.status === 'delivered' ? 'View Receipt & Rate' : 'Track Live'}</span>
                              <ChevronRight className="w-3.5 h-3.5" />
                            </Link>
                            <button
                              type="button"
                              onClick={() => handleRepeatOrder(order)}
                              className="min-h-[40px] px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs flex items-center gap-1.5 cursor-pointer shadow-2xs"
                            >
                              <RotateCw className="w-3.5 h-3.5" />
                              <span>Reorder</span>
                            </button>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* DRILL-DOWN 2: PAYMENT HISTORY */}
            {activeSection === 'payments' && (
              <div className="space-y-4 animate-fadeIn">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-black text-gray-900">Transaction Receipts</h2>
                  <span className="text-xs text-gray-500">Direct UPI / Cash</span>
                </div>

                {orders.length === 0 ? (
                  <div className="bg-white rounded-3xl p-8 text-center border border-gray-100 space-y-2">
                    <Receipt className="w-8 h-8 text-gray-300 mx-auto" />
                    <p className="text-xs text-gray-500">No payment transactions yet.</p>
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {orders.map((order) => (
                      <div
                        key={order.id}
                        className="bg-white rounded-2xl p-3.5 border border-gray-100 shadow-xs flex items-center justify-between"
                      >
                        <div className="flex items-center gap-3">
                          <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center font-bold">
                            <Receipt className="w-5 h-5" />
                          </div>
                          <div>
                            <h4 className="text-xs font-bold text-gray-900">
                              Order #{order.order_number}
                            </h4>
                            <p className="text-xs text-gray-500">
                              {order.payment_method === 'upi_direct' || order.payment_method === 'upi'
                                ? 'Direct UPI'
                                : order.payment_method === 'cod'
                                ? 'Cash on Delivery'
                                : order.payment_method?.toUpperCase() || 'Direct UPI'}{' '}
                              • {new Date(order.created_at).toLocaleDateString()}
                            </p>
                          </div>
                        </div>

                        <div className="text-right">
                          <span className="text-xs font-black text-gray-900 block">
                            ₹{order.total_amount_inr}
                          </span>
                          <span
                            className={`text-xs font-bold px-2.5 py-0.5 rounded-full inline-block mt-0.5 border ${
                              order.payment_status === 'paid'
                                ? 'text-emerald-700 bg-emerald-50 border-emerald-200'
                                : 'text-amber-800 bg-amber-50 border-amber-200'
                            }`}
                          >
                            {order.payment_status === 'paid' ? 'PAID' : 'PENDING'}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* DRILL-DOWN 3: ADDRESSES */}
            {activeSection === 'addresses' && (
              <div className="space-y-4">
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <h3 className="text-sm font-black text-gray-900">Saved Delivery Addresses</h3>
                    <p className="text-xs text-gray-500">
                      Manage your home, hostel, work, and family addresses in Sagwara
                    </p>
                  </div>
                  <button
                    onClick={handleStartAdd}
                    className="bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-xs px-4 py-2 min-h-[40px] rounded-xl shadow-xs flex items-center gap-1.5 transition-all tap-feedback cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add New</span>
                  </button>
                </div>

                {/* Mobile Bottom Sheet / Modal Add & Edit Address Form */}
                {isEditingAddress && mounted && createPortal(
                  <div
                    className="fixed inset-0 z-[70] flex items-end sm:items-center justify-center p-0 sm:p-4"
                    role="dialog"
                    aria-modal="true"
                    aria-label={editingAddressId ? 'Edit Address' : 'Add New Address'}
                  >
                    <div
                      className="fixed inset-0 bg-black/55 backdrop-blur-xs animate-fadeIn"
                      onClick={() => {
                        setIsEditingAddress(false)
                        setEditingAddressId(null)
                      }}
                    />
                    <form
                      onSubmit={handleSaveAddress}
                      noValidate
                      className="relative z-10 w-full sm:max-w-lg bg-white rounded-t-3xl sm:rounded-3xl shadow-2xl max-h-[88dvh] sm:max-h-[90vh] flex flex-col overflow-hidden animate-slideUp sm:animate-scaleIn"
                    >
                      <div className="sm:hidden flex justify-center pt-2.5 pb-1 shrink-0">
                        <div className="w-10 h-1 rounded-full bg-gray-300" />
                      </div>
                      <div className="px-5 py-3.5 border-b border-gray-100 flex items-center justify-between shrink-0">
                        <h4 className="text-base font-black text-gray-900">
                          {editingAddressId ? 'Edit Address' : 'Add New Address'}
                        </h4>
                        <button
                          type="button"
                          onClick={() => {
                            setIsEditingAddress(false)
                            setEditingAddressId(null)
                          }}
                          className="w-10 h-10 rounded-full bg-gray-100 hover:bg-gray-200 text-gray-600 flex items-center justify-center cursor-pointer"
                          aria-label="Close address form"
                        >
                          <Plus className="w-5 h-5 rotate-45" />
                        </button>
                      </div>

                      <div ref={addrScrollRef} className="p-5 pb-8 flex-1 min-h-0 min-w-0 overflow-y-auto overflow-x-hidden space-y-4">
                        {addrError && (
                          <p className="text-xs text-rose-700 bg-rose-50 p-3 rounded-xl border border-rose-200 font-medium">
                            {addrError}
                          </p>
                        )}
                        {addrSuccess && (
                          <p className="text-xs text-emerald-800 bg-emerald-100 p-3 rounded-xl font-bold">
                            {addrSuccess}
                          </p>
                        )}

                        {/* Label Chips */}
                        <div className="space-y-1.5">
                          <label className="text-xs font-bold text-gray-700">
                            Address Label
                          </label>
                          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                            {(['Home', 'Work', 'Hostel', 'Other'] as const).map((lbl) => (
                              <button
                                key={lbl}
                                type="button"
                                onClick={() => setAddrLabel(lbl)}
                                className={`min-h-[42px] px-3 py-2 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                                  addrLabel === lbl
                                    ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs'
                                    : 'bg-white text-gray-700 border-gray-200 hover:border-emerald-300'
                                }`}
                              >
                                {lbl}
                              </button>
                            ))}
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div className="space-y-1">
                            <label className="text-xs font-bold text-gray-700">
                              Recipient Name *
                            </label>
                            <input
                              type="text"
                              value={addrRecipient}
                              onChange={(e) => setAddrRecipient(e.target.value)}
                              placeholder="Recipient Name"
                              className="w-full h-11 px-3 bg-gray-50 border border-gray-200 rounded-xl text-base sm:text-xs font-semibold focus:bg-white focus:outline-none focus:ring-1 focus:ring-emerald-500"
                              required
                            />
                          </div>
                          <div className="space-y-1">
                            <label className="text-xs font-bold text-gray-700">
                              Phone Number *
                            </label>
                            <input
                              type="tel"
                              value={addrPhone}
                              onChange={(e) => setAddrPhone(e.target.value)}
                              placeholder="+91 99000 12345"
                              className="w-full h-11 px-3 bg-gray-50 border border-gray-200 rounded-xl text-base sm:text-xs font-semibold focus:bg-white focus:outline-none focus:ring-1 focus:ring-emerald-500"
                              required
                            />
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div className="space-y-1">
                            <label className="text-xs font-bold text-gray-700">
                              House / Flat No *
                            </label>
                            <input
                              type="text"
                              value={addrFlat}
                              onChange={(e) => setAddrFlat(e.target.value)}
                              placeholder="e.g. House No. 42"
                              className="w-full h-11 px-3 bg-gray-50 border border-gray-200 rounded-xl text-base sm:text-xs font-semibold focus:bg-white focus:outline-none focus:ring-1 focus:ring-emerald-500"
                              required
                            />
                          </div>
                          <div className="space-y-1">
                            <label className="text-xs font-bold text-gray-700">
                              Building / Society
                            </label>
                            <input
                              type="text"
                              value={addrBuilding}
                              onChange={(e) => setAddrBuilding(e.target.value)}
                              placeholder="e.g. Punarvas Colony"
                              className="w-full h-11 px-3 bg-gray-50 border border-gray-200 rounded-xl text-base sm:text-xs font-semibold focus:bg-white focus:outline-none focus:ring-1 focus:ring-emerald-500"
                            />
                          </div>
                        </div>

                        {/* Free GPS + OpenStreetMap Verification */}
                        <div className="bg-emerald-50/60 border border-emerald-200 rounded-2xl p-3 space-y-2">
                          <div className="flex items-center justify-between gap-2">
                            <div className="min-w-0">
                              <span className="text-xs font-extrabold text-emerald-950 flex items-center gap-1.5">
                                <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                                <span>Check {maxRangeKm} km Range via GPS</span>
                              </span>
                              <p className="text-xs text-emerald-800 mt-0.5">
                                Device GPS + OpenStreetMap check (no card needed)
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={handleDetectAddressGps}
                              disabled={isDetectingGps}
                              className="px-3 py-2 min-h-[40px] rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-xs font-bold flex items-center gap-1.5 shrink-0 cursor-pointer"
                            >
                              {isDetectingGps ? (
                                <>
                                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                  <span>Locating...</span>
                                </>
                              ) : (
                                <>
                                  <LocateFixed className="w-3.5 h-3.5" />
                                  <span>Use GPS</span>
                                </>
                              )}
                            </button>
                          </div>

                          {gpsStatus?.success && (
                            <p
                              className={`text-xs font-semibold rounded-xl px-2.5 py-1.5 border ${
                                gpsStatus.withinRange
                                  ? 'bg-white border-emerald-200 text-emerald-900'
                                  : 'bg-red-50 border-red-200 text-red-800'
                              }`}
                            >
                              {gpsStatus.withinRange
                                ? `Verified ${gpsStatus.distanceKm?.toFixed(1)} km from Sagwara Hub (within ${maxRangeKm} km)`
                                : `Out of Range: ${gpsStatus.distanceKm?.toFixed(1)} km away (exceeds ${maxRangeKm} km)`}
                            </p>
                          )}
                        </div>

                        {/* Sagwara Locality Quick Presets */}
                        <div className="space-y-1.5">
                          <label className="text-xs font-bold text-gray-700 block">
                            Verified Sagwara Localities
                          </label>
                          <div className="flex flex-wrap gap-1.5">
                            {SAGWARA_LOCALITIES.map((item) => {
                              const zoneKm = getPresetDistanceFromHub(item)
                              const isPicked = addrStreet === item.area && addrVerificationMethod === 'locality'
                              return (
                                <button
                                  key={item.area}
                                  type="button"
                                  onClick={() => {
                                    setAddrStreet(item.area)
                                    setAddrDistanceKm(zoneKm)
                                    setAddrLatitude(item.lat)
                                    setAddrLongitude(item.lng)
                                    setAddrVerificationMethod('locality')
                                    setAddrCity('Sagwara')
                                    setAddrPostalCode(item.postalCode)
                                    setGpsStatus(null)
                                    setAddrError('')
                                    if (item.landmark && !addrLandmark) setAddrLandmark(item.landmark)
                                  }}
                                  className={`px-2.5 py-2 min-h-[38px] text-xs font-semibold rounded-xl border transition-colors cursor-pointer ${
                                    isPicked
                                      ? 'bg-emerald-600 text-white border-emerald-600'
                                      : 'bg-gray-100 hover:bg-emerald-50 text-gray-700 border-gray-200'
                                  }`}
                                >
                                  {item.area.split('(')[0].trim()} ({zoneKm} km)
                                </button>
                              )
                            })}
                          </div>
                        </div>

                        <div className="space-y-1">
                          <label className="text-xs font-bold text-gray-700">
                            Street / Area in Sagwara *
                          </label>
                          <input
                            type="text"
                            value={addrStreet}
                            onChange={(e) => setAddrStreet(e.target.value)}
                            placeholder="e.g. Near Keval Kirana, Dungarpur Road"
                            className="w-full h-11 px-3 bg-gray-50 border border-gray-200 rounded-xl text-base sm:text-xs font-semibold focus:bg-white focus:outline-none focus:ring-1 focus:ring-emerald-500"
                            required
                          />
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div className="space-y-1">
                            <label className="text-xs font-bold text-gray-700">City *</label>
                            <input
                              type="text"
                              value={addrCity}
                              onChange={(e) => setAddrCity(e.target.value)}
                              placeholder="Sagwara"
                              className="w-full h-11 px-3 bg-gray-50 border border-gray-200 rounded-xl text-base sm:text-xs font-semibold focus:bg-white focus:outline-none focus:ring-1 focus:ring-emerald-500"
                            />
                          </div>
                          <div className="space-y-1">
                            <label className="text-xs font-bold text-gray-700">Postal PIN *</label>
                            <input
                              type="text"
                              inputMode="numeric"
                              maxLength={6}
                              value={addrPostalCode}
                              onChange={(e) => setAddrPostalCode(e.target.value)}
                              placeholder="314025"
                              className="w-full h-11 px-3 bg-gray-50 border border-gray-200 rounded-xl text-base sm:text-xs font-semibold focus:bg-white focus:outline-none focus:ring-1 focus:ring-emerald-500"
                            />
                          </div>
                        </div>

                        <div className="bg-slate-50 border border-slate-200 rounded-2xl p-3 flex items-center justify-between gap-2 text-xs">
                          <span className="text-slate-700 font-semibold">
                            Calculated Zone Distance
                          </span>
                          <span
                            className={`font-black font-mono px-2.5 py-1 rounded-md border bg-white ${
                              addrDistanceKm <= maxRangeKm
                                ? 'text-emerald-700 border-slate-200'
                                : 'text-red-700 border-red-300'
                            }`}
                          >
                            {addrDistanceKm.toFixed(1)} km / {maxRangeKm} km max
                          </span>
                        </div>

                        <div className="space-y-1">
                          <label className="text-xs font-bold text-gray-700">
                            Nearby Landmark (Optional)
                          </label>
                          <input
                            type="text"
                            value={addrLandmark}
                            onChange={(e) => setAddrLandmark(e.target.value)}
                            placeholder="e.g. Near Reliance Smart Mall"
                            className="w-full h-11 px-3 bg-gray-50 border border-gray-200 rounded-xl text-base sm:text-xs font-semibold focus:bg-white focus:outline-none focus:ring-1 focus:ring-emerald-500"
                          />
                        </div>

                        <label className="flex items-center gap-2.5 py-1 cursor-pointer text-xs font-semibold text-gray-700">
                          <input
                            type="checkbox"
                            checked={addrIsDefault}
                            onChange={(e) => setAddrIsDefault(e.target.checked)}
                            className="rounded text-emerald-600 focus:ring-emerald-500 w-5 h-5"
                          />
                          <span>Set as Default Delivery Address</span>
                        </label>
                      </div>

                      {/* Sticky Pinned Footer Actions */}
                      <div className="px-5 py-3.5 pb-[max(1rem,env(safe-area-inset-bottom))] border-t border-gray-100 bg-white flex gap-2.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            setIsEditingAddress(false)
                            setEditingAddressId(null)
                          }}
                          className="w-1/3 h-11 bg-gray-100 hover:bg-gray-200 text-gray-700 font-bold text-sm rounded-xl transition-colors cursor-pointer"
                        >
                          Cancel
                        </button>
                        <button
                          type="submit"
                          className="w-2/3 h-11 bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-sm rounded-xl shadow-xs transition-colors cursor-pointer"
                        >
                          Save Address
                        </button>
                      </div>
                    </form>
                  </div>,
                  document.body
                )}

                {/* Addresses List */}
                <div className="space-y-3">
                  {addresses.length === 0 ? (
                    <div className="bg-white rounded-3xl p-8 text-center border border-gray-100 space-y-3">
                      <MapPin className="w-8 h-8 text-gray-300 mx-auto" />
                      <p className="text-sm font-bold text-gray-800">No saved addresses yet</p>
                      <p className="text-xs text-gray-500">
                        Add your Sagwara delivery drop address to speed up checkout.
                      </p>
                    </div>
                  ) : addresses.map((addr) => {
                    const isSelected = selectedAddressId === addr.id
                    return (
                      <div
                        key={addr.id}
                        className={`bg-white rounded-2xl p-4 border transition-all ${
                          isSelected
                            ? 'border-emerald-500 shadow-sm ring-1 ring-emerald-500/30'
                            : 'border-gray-200 hover:border-gray-300'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                            <span className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
                              {addr.label === 'Home' ? (
                                <Home className="w-4 h-4" />
                              ) : addr.label === 'Work' ? (
                                <Briefcase className="w-4 h-4" />
                              ) : addr.label === 'Hostel' ? (
                                <GraduationCap className="w-4 h-4" />
                              ) : (
                                <MapPin className="w-4 h-4" />
                              )}
                            </span>
                            <span className="text-xs font-black text-gray-900">{addr.label}</span>
                            {calculateDeliveryFee(addr.distance_km).isDeliverable ? (
                              <span className="text-xs font-bold bg-emerald-50 text-emerald-700 px-2 py-0.5 rounded-full inline-flex items-center gap-1 whitespace-nowrap">
                                <Navigation className="w-3 h-3" />
                                {addr.distance_km} km
                              </span>
                            ) : (
                              <span className="text-xs font-bold bg-red-100 text-red-700 px-2 py-0.5 rounded-full whitespace-nowrap">
                                {addr.distance_km} km • Beyond {maxRangeKm} km
                              </span>
                            )}
                            {addr.is_default && (
                              <span className="text-xs font-bold uppercase bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded-full whitespace-nowrap">
                                Default
                              </span>
                            )}
                            {isSelected && (
                              <span className="text-xs font-bold uppercase bg-teal-100 text-teal-800 px-2 py-0.5 rounded-full inline-flex items-center gap-0.5 whitespace-nowrap">
                                <Check className="w-3 h-3" /> Active for Cart
                              </span>
                            )}
                          </div>

                          {/* Actions */}
                          <div className="flex items-center gap-1 shrink-0">
                            {addresses.length <= 1 && (
                              <span className="text-xs text-gray-400 mr-1 hidden sm:inline">
                                Primary (kept)
                              </span>
                            )}
                            <button
                              onClick={() => handleStartEdit(addr)}
                              className="w-10 h-10 text-gray-400 hover:text-emerald-600 rounded-xl hover:bg-gray-50 flex items-center justify-center transition-colors cursor-pointer"
                              title="Edit Address"
                              aria-label={`Edit ${addr.label} address`}
                            >
                              <Edit2 className="w-4 h-4" />
                            </button>
                            <button
                              onClick={() => handleDeleteAddress(addr.id)}
                              disabled={addresses.length <= 1}
                              className="w-10 h-10 text-gray-400 hover:text-rose-600 disabled:opacity-35 disabled:cursor-not-allowed disabled:hover:text-gray-400 rounded-xl hover:bg-gray-50 flex items-center justify-center transition-colors cursor-pointer"
                              title={addresses.length <= 1 ? 'At least one saved address is required' : 'Delete Address'}
                              aria-label={addresses.length <= 1 ? 'Cannot delete the only saved address' : `Delete ${addr.label} address`}
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </div>

                        {/* Address Details */}
                        <div className="mt-2 text-xs text-gray-600 space-y-0.5">
                          <p className="font-bold text-gray-900">
                            {addr.recipient_name} • {addr.phone}
                          </p>
                          <p>
                            {addr.flat_house_no}, {addr.building_name && `${addr.building_name}, `}
                            {addr.area_street}
                          </p>
                          {addr.landmark && (
                            <p className="text-gray-500">Landmark: {addr.landmark}</p>
                          )}
                          <p className="text-xs text-emerald-700 font-medium">
                            {addr.city} • PIN {addr.postal_code}
                          </p>
                        </div>

                        {/* Set Active Button */}
                        {!isSelected && (
                          <div className="mt-3 pt-2.5 border-t border-gray-100 flex justify-end">
                            <button
                              onClick={() => handleSelectActiveAddress(addr.id)}
                              className="min-h-[40px] px-3 py-2 rounded-xl text-xs font-bold text-emerald-700 hover:bg-emerald-50 flex items-center gap-1 cursor-pointer transition-colors"
                            >
                              <span>Use for Deliveries</span>
                              <ChevronRight className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )}
                      </div>
                    )
                  })}
                </div>
              </div>
            )}

            {/* DRILL-DOWN 4: HELP & SUPPORT */}
            {activeSection === 'support' && (
              <div className="bg-white rounded-3xl p-6 border border-gray-100 shadow-xs space-y-4 animate-fadeIn">
                <div className="text-center space-y-2">
                  <div className="w-12 h-12 bg-emerald-100 text-emerald-700 rounded-2xl flex items-center justify-center mx-auto shadow-inner">
                    <Headphones className="w-6 h-6" />
                  </div>
                  <h3 className="text-base font-black text-gray-900">
                    FoodLo Sagwara Customer Care
                  </h3>
                  <p className="text-xs text-gray-500">
                    Need help with an ongoing order, delivery delay, or login PIN? We are available on WhatsApp!
                  </p>
                </div>

                <a
                  href={`https://wa.me/${paymentConfig.supportWhatsApp}?text=${encodeURIComponent(
                    `Hello FoodLo Support, I need assistance with my account/order. Mobile: ${user.phone}`
                  )}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full min-h-[46px] bg-[#25D366] hover:bg-[#20ba5a] text-white font-extrabold text-sm py-3 px-4 rounded-2xl shadow-md flex items-center justify-center gap-2 tap-feedback transition-all cursor-pointer"
                >
                  <MessageCircle className="w-4 h-4 fill-white" />
                  <span>Chat on WhatsApp (+91 {paymentConfig.supportWhatsApp?.slice(-10)})</span>
                </a>

                <div className="bg-gray-50 rounded-2xl p-3.5 text-xs text-gray-600 space-y-1.5">
                  <p className="font-bold text-gray-900">Support Hours:</p>
                  <p>Daily: 10:00 AM – 11:00 PM (Matching Sagwara cafe kitchen hours)</p>
                  <p>
                    Helpline:{' '}
                    <a
                      href={`tel:${paymentConfig.supportPhone || '+919351956481'}`}
                      className="font-bold text-emerald-700 hover:underline"
                    >
                      {paymentConfig.supportPhone || '+91 9351956481'}
                    </a>
                  </p>
                </div>
              </div>
            )}

            {/* PARTNER PORTALS (Shown ONLY to Staff/Admin Accounts, hidden from regular customers) */}
            {activeSection === null && user.role !== 'customer' && (
            <div className="pt-4 border-t border-gray-200 space-y-3">
              <p className="text-xs font-bold uppercase tracking-wider text-gray-500 text-center">
                FoodLo Partner Portals
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {/* Cafe Owner Portal */}
                <Link
                  href="/merchant"
                  className="p-3 bg-white hover:bg-emerald-50/50 border border-gray-200 hover:border-emerald-200 rounded-2xl flex items-center justify-between transition-all tap-feedback group"
                >
                  <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center">
                      <Store className="w-4 h-4" />
                    </div>
                    <div>
                      <h4 className="text-xs font-bold text-gray-900 group-hover:text-emerald-700">
                        Cafe Owner POS
                      </h4>
                      <p className="text-xs text-gray-400">Kitchen &amp; Order Dashboard</p>
                    </div>
                  </div>
                  <ChevronRight className="w-4 h-4 text-gray-400 group-hover:text-emerald-600" />
                </Link>

                {/* Rider App */}
                <Link
                  href="/rider"
                  className="p-3 bg-white hover:bg-blue-50/50 border border-gray-200 hover:border-blue-200 rounded-2xl flex items-center justify-between transition-all tap-feedback group"
                >
                  <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-xl bg-blue-100 text-blue-700 flex items-center justify-center">
                      <Bike className="w-4 h-4" />
                    </div>
                    <div>
                      <h4 className="text-xs font-bold text-gray-900 group-hover:text-blue-700">
                        Student Rider App
                      </h4>
                      <p className="text-xs text-gray-400">Delivery &amp; Courier Jobs</p>
                    </div>
                  </div>
                  <ChevronRight className="w-4 h-4 text-gray-400 group-hover:text-blue-600" />
                </Link>
              </div>
            </div>
            )}
          </div>
        )}
      </main>
    </div>
  )
}
