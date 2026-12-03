'use client'

import React, { useState, useEffect } from 'react'
import { createPortal } from 'react-dom'
import Navbar from '@/components/Navbar'
import PortalAuthGate from '@/components/PortalAuthGate'
import { useAuth } from '@/lib/context/AuthContext'
import {
  Store,
  Clock,
  CheckCircle2,
  Plus,
  Trash2,
  Bell,
  Volume2,
  FileCheck,
  Coffee,
  X,
  Power,
  Wallet as WalletIcon,
  ShieldCheck,
  Building2,
  ArrowDownRight,
  Edit3,
  Download,
  Lock,
  Ticket,
} from 'lucide-react'
import { sounds } from '@/lib/utils/soundEffects'
import { exportDailySalesCsv } from '@/lib/services/exportService'
import {
  DEFAULT_PLATFORM_CONFIG,
  getDynamicConfig,
  SAGA_CONFIG_EVENT,
  type DynamicPlatformConfig,
} from '@/lib/services/configService'
import {
  getStoredCoupons,
  createCoupon,
  toggleCoupon,
  SAGA_PROMO_EVENT,
  type PromoCoupon,
} from '@/lib/services/promoService'
import {
  CATEGORIES,
  SEED_CAFES,
  SEED_MENU_ITEMS,
  SEED_ORDERS,
  SEED_WALLETS,
  SEED_WALLET_TRANSACTIONS,
} from '@/lib/data/mockData'
import {
  getStoredOrders,
  updateOrderStatusAndAutomate,
  SAGA_ORDERS_EVENT,
  getStoredWallets,
  getStoredTransactions,
} from '@/lib/services/orderService'
import {
  CAFE_BANK_REGISTRY,
  getCafeBankDetails,
  saveCafeBankDetails,
  requestWalletWithdrawal,
  type CafeBankDetails,
} from '@/lib/services/settlementService'
import {
  getStoredCafes,
  getCafeById,
  updateCafeStatus,
  getStoredMenuItems,
  updateMenuItemAvailability,
  addCustomMenuItem,
  deleteCustomMenuItem,
  FOODLO_CAFE_EVENT,
  FOODLO_MENU_EVENT,
} from '@/lib/services/cafeService'
import type { Cafe, MenuItem, Order, OrderStatus, Wallet, WalletTransaction } from '@/lib/supabase/types'

export default function MerchantPage() {
  return (
    <PortalAuthGate
      allowedRoles={['cafe_owner', 'admin', 'platform']}
      portalTitle="Merchant Kitchen POS"
      portalSubtitle="Sign in with your partner mobile & PIN to manage live cafe orders."
    >
      <MerchantDashboard />
    </PortalAuthGate>
  )
}

function MerchantDashboard() {
  const { user } = useAuth()
  const isNetworkAdmin = user?.role === 'admin' || user?.role === 'platform'

  // Target cafe: SSR-safe default, hydrated from localStorage / assigned owner cafe on mount
  const [cafe, setCafe] = useState<Cafe>(
    () => SEED_CAFES.find((c) => c.slug === 'meesaavi-cafe') || SEED_CAFES[0]
  )

  // Filter Scope: 'this_cafe' (strict cafe isolation for cafe_owner) or 'all' (admin only)
  const [filterScope, setFilterScope] = useState<'this_cafe' | 'all'>('this_cafe')

  // Active Tab with SSR-safe initialization
  const [activeTab, setActiveTab] = useState<'pos' | 'kyc' | 'menu' | 'wallet' | 'promos'>('pos')
  const [hasHydratedTab, setHasHydratedTab] = useState(false)

  // Dynamic config for Pro Feature permissions (SSR-safe init, hydrated in useEffect)
  const [dynamicConfig, setDynamicConfig] = useState<DynamicPlatformConfig>(DEFAULT_PLATFORM_CONFIG)
  const [showProFeatureModal, setShowProFeatureModal] = useState<boolean>(false)
  const [allCafes, setAllCafes] = useState<Cafe[]>(SEED_CAFES)

  // Store Promos & Offers State
  const [coupons, setCoupons] = useState<PromoCoupon[]>([])
  const [showMerchantCouponModal, setShowMerchantCouponModal] = useState<boolean>(false)

  useEffect(() => {
    const stored = getStoredCafes()
    setAllCafes(stored)
    let activeCafeObj =
      (user?.cafe_id && stored.find((c) => c.id === user.cafe_id)) ||
      stored.find((c) => c.slug === 'meesaavi-cafe') ||
      stored[0]
    if (isNetworkAdmin) {
      const savedCafeId = localStorage.getItem('foodlo_merchant_active_cafe_id')
      if (savedCafeId) {
        const found = stored.find((c) => c.id === savedCafeId)
        if (found) activeCafeObj = found
      }
    } else {
      setFilterScope('this_cafe')
    }
    setCafe(activeCafeObj)
    const liveCafeState = getCafeById(activeCafeObj.id)
    setIsOpen(liveCafeState ? liveCafeState.is_open : activeCafeObj.is_open)
    setOrders(getStoredOrders())
    setMenuItems(getStoredMenuItems(activeCafeObj.id))
    setWallets(getStoredWallets())
    setTransactions(getStoredTransactions())
    setBankDetails(getCafeBankDetails(activeCafeObj.id))

    const savedTab = localStorage.getItem('foodlo_merchant_active_tab')
    if (savedTab && ['pos', 'kyc', 'menu', 'wallet', 'promos'].includes(savedTab)) {
      setActiveTab(savedTab as 'pos' | 'kyc' | 'menu' | 'wallet' | 'promos')
    }
    setDynamicConfig(getDynamicConfig())
    setCoupons(getStoredCoupons())
    setHasHydratedTab(true)
  }, [user?.cafe_id, isNetworkAdmin])

  useEffect(() => {
    if (!hasHydratedTab) return
    localStorage.setItem('foodlo_merchant_active_tab', activeTab)
  }, [activeTab, hasHydratedTab])
  const [newCouponCode, setNewCouponCode] = useState<string>('')
  const [newCouponType, setNewCouponType] = useState<'flat' | 'percentage'>('flat')
  const [newCouponValue, setNewCouponValue] = useState<number>(50)
  const [newCouponMinOrder, setNewCouponMinOrder] = useState<number>(250)
  const [newCouponCategory, setNewCouponCategory] = useState<string>('All')
  const [newCouponValidDays, setNewCouponValidDays] = useState<string>('All Days')
  const [newCouponDesc, setNewCouponDesc] = useState<string>('')

  // Cafe Operating Open/Closed toggle (live synced with customer storefront & admin)
  const [isOpen, setIsOpen] = useState<boolean>(cafe.is_open)

  // Live Orders state from centralized service (SSR-safe init)
  const [orders, setOrders] = useState<Order[]>(SEED_ORDERS)
  const [soundAlertEnabled, setSoundAlertEnabled] = useState<boolean>(true)
  const [hasNewAlert, setHasNewAlert] = useState<boolean>(true)
  const prevPlacedCountRef = React.useRef<number>(
    SEED_ORDERS.filter((o) => o.status === 'placed').length
  )

  // Menu Items state (SSR-safe init, hydrated in useEffect)
  const [menuItems, setMenuItems] = useState<MenuItem[]>(() =>
    SEED_MENU_ITEMS.filter((item) => item.cafe_id === cafe.id)
  )

  // KYC Form state
  const [fssaiNum, setFssaiNum] = useState(cafe.fssai_number || '11223344556677')
  const [gstinNum, setGstinNum] = useState(cafe.gstin_number || '29ABCDE1234F1Z5')
  const [kycDocUploaded, setKycDocUploaded] = useState(true)
  const [kycFileName, setKycFileName] = useState('Certificate_fssai_gstin_meesaavi.pdf')
  const [kycFileUrl, setKycFileUrl] = useState<string | null>(null)
  const kycInputRef = React.useRef<HTMLInputElement>(null)
  const [kycMessage, setKycMessage] = useState('')

  // Add Item Modal
  const [isAddModalOpen, setIsAddModalOpen] = useState(false)
  const [newItemName, setNewItemName] = useState('')
  const [newItemPrice, setNewItemPrice] = useState('')
  const [newItemCat, setNewItemCat] = useState('Pizza')
  const [newItemDesc, setNewItemDesc] = useState('')
  const [newItemVeg, setNewItemVeg] = useState(true)
  const [newItemImg, setNewItemImg] = useState('')

  // Merchant Wallet & Bank Details State (SSR-safe init)
  const [wallets, setWallets] = useState<Wallet[]>(SEED_WALLETS)
  const [transactions, setTransactions] = useState<WalletTransaction[]>(SEED_WALLET_TRANSACTIONS)
  const merchantWallet = wallets.find((w) => w.cafe_id === cafe.id) || SEED_WALLETS[1]
  const walletBalance = merchantWallet.balance_inr
  const heldFromLedger = transactions
    .filter((t) => t.wallet_id === merchantWallet.id && t.status === 'held')
    .reduce((sum, t) => sum + t.amount_inr, 0)
  const onHoldBalance = heldFromLedger > 0 ? heldFromLedger : merchantWallet.on_hold_balance_inr

  // Bank Details State (SSR-safe init)
  const [bankDetails, setBankDetails] = useState<CafeBankDetails>(
    CAFE_BANK_REGISTRY['c1111111-1111-4111-b111-111111111111']
  )
  const [isBankModalOpen, setIsBankModalOpen] = useState(false)
  const [bankFormHolder, setBankFormHolder] = useState('')
  const [bankFormName, setBankFormName] = useState('')
  const [bankFormAccNum, setBankFormAccNum] = useState('')
  const [bankFormConfirmAccNum, setBankFormConfirmAccNum] = useState('')
  const [bankFormIfsc, setBankFormIfsc] = useState('')
  const [bankFormBranch, setBankFormBranch] = useState('')
  const [bankFormUpi, setBankFormUpi] = useState('')
  const [bankFormType, setBankFormType] = useState<'Current' | 'Savings'>('Current')
  const [bankFormError, setBankFormError] = useState<string | null>(null)

  // Withdrawal Modal State
  const [isWithdrawModalOpen, setIsWithdrawModalOpen] = useState(false)
  const [withdrawAmountInput, setWithdrawAmountInput] = useState('')
  const [withdrawPayoutMode, setWithdrawPayoutMode] = useState<'bank_transfer' | 'upi'>('bank_transfer')
  const [withdrawError, setWithdrawError] = useState<string | null>(null)
  const [isSubmittingWithdrawal, setIsSubmittingWithdrawal] = useState(false)
  const [withdrawalSuccessNotice, setWithdrawalSuccessNotice] = useState<{
    ref: string
    amount: number
    bank: string
  } | null>(null)

  // Notification Toast
  const [toastNotice, setToastNotice] = useState<string | null>(null)
  const showToast = (msg: string) => {
    setToastNotice(msg)
    setTimeout(() => setToastNotice(null), 4000)
  }

  const handleSwitchCafe = (newCafe: Cafe) => {
    const live = getCafeById(newCafe.id) || newCafe
    setCafe(live)
    setIsOpen(live.is_open)
    setMenuItems(getStoredMenuItems(live.id))
    setBankDetails(getCafeBankDetails(live.id))
    if (typeof window !== 'undefined') {
      localStorage.setItem('foodlo_merchant_active_cafe_id', live.id)
    }
    showToast(`Switched active kitchen to ${live.name}`)
  }

  const handleToggleStoreStatus = () => {
    const nextStatus = !isOpen
    const updated = updateCafeStatus(cafe.id, nextStatus)
    setIsOpen(nextStatus)
    setCafe(updated)
    sounds.playNotificationChime()
    showToast(
      nextStatus
        ? `🟢 ${cafe.name} is now OPEN & accepting orders!`
        : `🔴 ${cafe.name} is now CLOSED for orders.`
    )
  }

  const effectiveScope = isNetworkAdmin ? filterScope : 'this_cafe'
  const displayOrders = effectiveScope === 'this_cafe'
    ? orders.filter((o) => o.cafe_id === cafe.id)
    : orders
  const activePlacedOrders = displayOrders.filter((o) => o.status === 'placed')

  useEffect(() => {
    const handleUpdate = () => {
      const latest = getStoredOrders()
      const targetCafeOrders = filterScope === 'this_cafe'
        ? latest.filter((o) => o.cafe_id === cafe.id)
        : latest
      const currentPlaced = targetCafeOrders.filter((o) => o.status === 'placed').length

      // Ring kitchen bell alert if new unaccepted order arrived
      if (soundAlertEnabled && currentPlaced > prevPlacedCountRef.current) {
        sounds.playKitchenBellAlert()
        setHasNewAlert(true)
      }
      prevPlacedCountRef.current = currentPlaced
      setOrders(latest)
      setWallets(getStoredWallets())
      setTransactions(getStoredTransactions())
      setBankDetails(getCafeBankDetails(cafe.id))
      setDynamicConfig(getDynamicConfig())
      setCoupons(getStoredCoupons())

      // Sync live cafe open status & menu availability
      const liveCafe = getCafeById(cafe.id)
      if (liveCafe) {
        setCafe(liveCafe)
        setIsOpen(liveCafe.is_open)
      }
      setMenuItems(getStoredMenuItems(cafe.id))
    }

    window.addEventListener(SAGA_ORDERS_EVENT, handleUpdate)
    window.addEventListener(SAGA_CONFIG_EVENT, handleUpdate)
    window.addEventListener(SAGA_PROMO_EVENT, handleUpdate)
    window.addEventListener(FOODLO_CAFE_EVENT, handleUpdate)
    window.addEventListener(FOODLO_MENU_EVENT, handleUpdate)
    window.addEventListener('storage', handleUpdate)

    return () => {
      window.removeEventListener(SAGA_ORDERS_EVENT, handleUpdate)
      window.removeEventListener(SAGA_CONFIG_EVENT, handleUpdate)
      window.removeEventListener(SAGA_PROMO_EVENT, handleUpdate)
      window.removeEventListener(FOODLO_CAFE_EVENT, handleUpdate)
      window.removeEventListener(FOODLO_MENU_EVENT, handleUpdate)
      window.removeEventListener('storage', handleUpdate)
    }
  }, [soundAlertEnabled, cafe.id, filterScope])

  const handleExportSalesCsv = () => {
    exportDailySalesCsv(displayOrders, cafe.name)
    sounds.playNotificationChime()
    showToast(`Daily Sales CSV exported for ${cafe.name}.`)
  }

  const handleCreateMerchantCoupon = (e: React.FormEvent) => {
    e.preventDefault()
    if (!newCouponCode.trim()) return

    createCoupon({
      code: newCouponCode,
      discountType: newCouponType,
      discountValue: Number(newCouponValue),
      minOrderAmount: Number(newCouponMinOrder),
      applicableCategory: newCouponCategory,
      validDays: newCouponValidDays === 'All Days' ? ['All Days'] : [newCouponValidDays],
      description:
        newCouponDesc.trim() ||
        `${newCouponType === 'flat' ? `Flat ₹${newCouponValue} OFF` : `${newCouponValue}% OFF`} on orders above ₹${newCouponMinOrder} at ${cafe.name}`,
      cafeId: cafe.id,
      cafeName: cafe.name,
      createdBy: 'cafe_owner',
    })

    setCoupons(getStoredCoupons())
    setShowMerchantCouponModal(false)
    setNewCouponCode('')
    setNewCouponDesc('')
    setNewCouponCategory('All')
    setNewCouponValidDays('All Days')
    sounds.playSuccessCelebration()
    showToast(`🎉 Exclusive offer "${newCouponCode.toUpperCase()}" created for ${cafe.name}!`)
  }

  const handleToggleMerchantCoupon = (id: string) => {
    toggleCoupon(id)
    setCoupons(getStoredCoupons())
    sounds.playNotificationChime()
    showToast('Promo status updated.')
  }

  const handleOpenBankModal = () => {
    setBankFormHolder(bankDetails.ownerName)
    setBankFormName(bankDetails.bankName)
    setBankFormAccNum(bankDetails.accountNumber)
    setBankFormConfirmAccNum(bankDetails.accountNumber)
    setBankFormIfsc(bankDetails.ifscCode)
    setBankFormBranch(bankDetails.branch || '')
    setBankFormUpi(bankDetails.upiId || '')
    setBankFormType(bankDetails.accountType || 'Current')
    setBankFormError(null)
    setIsBankModalOpen(true)
  }

  const handleSaveBankForm = (e: React.FormEvent) => {
    e.preventDefault()
    if (!bankFormHolder.trim()) {
      setBankFormError('Please enter account holder name.')
      return
    }
    if (!bankFormAccNum.trim() || bankFormAccNum.trim().length < 8) {
      setBankFormError('Please enter a valid bank account number.')
      return
    }
    if (bankFormAccNum.trim() !== bankFormConfirmAccNum.trim()) {
      setBankFormError('Account numbers do not match. Please verify.')
      return
    }
    if (!bankFormIfsc.trim() || bankFormIfsc.trim().length !== 11) {
      setBankFormError('Please enter an 11-character IFSC code (e.g. HDFC0001234).')
      return
    }

    const updated = saveCafeBankDetails(cafe.id, {
      ownerName: bankFormHolder.trim(),
      bankName: bankFormName.trim() || 'HDFC Bank',
      accountNumber: bankFormAccNum.trim(),
      ifscCode: bankFormIfsc.trim().toUpperCase(),
      branch: bankFormBranch.trim() || 'Main Branch',
      upiId: bankFormUpi.trim() || `${bankFormHolder.toLowerCase().replace(/\s+/g, '')}@okhdfcbank`,
      accountType: bankFormType,
    })

    setBankDetails(updated)
    setIsBankModalOpen(false)
    sounds.playNotificationChime()
    showToast('✅ Bank account details saved & verified!')
  }

  const handleOpenWithdrawModal = () => {
    setWithdrawAmountInput(walletBalance > 0 ? walletBalance.toString() : '')
    setWithdrawError(null)
    setIsWithdrawModalOpen(true)
  }

  const handleSubmitWithdrawal = (e: React.FormEvent) => {
    e.preventDefault()
    const amount = parseFloat(withdrawAmountInput)
    if (isNaN(amount) || amount <= 0) {
      setWithdrawError('Please enter a valid amount.')
      return
    }
    if (amount > walletBalance) {
      setWithdrawError(`Requested ₹${amount} exceeds available balance ₹${walletBalance.toFixed(2)}.`)
      return
    }
    if (amount < 100) {
      setWithdrawError('Minimum withdrawal amount is ₹100.')
      return
    }

    setIsSubmittingWithdrawal(true)
    setTimeout(() => {
      const result = requestWalletWithdrawal({
        walletId: merchantWallet.id,
        role: 'cafe_owner',
        amountInr: amount,
        mode: withdrawPayoutMode,
        bankDetails: {
          accountHolder: bankDetails.ownerName,
          bankName: bankDetails.bankName,
          accountNumber: bankDetails.accountNumber,
          ifscCode: bankDetails.ifscCode,
          upiId: bankDetails.upiId,
        },
      })

      setIsSubmittingWithdrawal(false)
      if (result.success) {
        sounds.playSuccessCelebration()
        setWithdrawalSuccessNotice({
          ref: result.referenceNumber,
          amount: result.withdrawnAmount,
          bank: bankDetails.bankName,
        })
        setWallets(getStoredWallets())
        setTransactions(getStoredTransactions())
        setIsWithdrawModalOpen(false)
        showToast(`✅ ₹${amount.toFixed(2)} payout initiated! Ref: ${result.referenceNumber}`)
      } else {
        setWithdrawError(result.message)
      }
    }, 700)
  }

  // Update Order Status
  const handleUpdateOrderStatus = (orderId: string, nextStatus: OrderStatus) => {
    const updated = updateOrderStatusAndAutomate(orderId, nextStatus)
    if (updated) {
      setOrders(getStoredOrders())
    } else {
      setOrders((prev) =>
        prev.map((ord) => (ord.id === orderId ? { ...ord, status: nextStatus } : ord))
      )
    }
    if (soundAlertEnabled) {
      if (nextStatus === 'preparing') {
        sounds.playSuccessCelebration()
      } else {
        sounds.playNotificationChime()
      }
    }
  }

  // Toggle Dish Availability (Instant sync across customer storefront & admin)
  const handleToggleItemAvailability = (itemId: string) => {
    const currentItem = menuItems.find((i) => i.id === itemId)
    if (!currentItem) return
    const nextVal = !currentItem.is_available
    updateMenuItemAvailability(itemId, nextVal)
    setMenuItems((prev) =>
      prev.map((item) =>
        item.id === itemId ? { ...item, is_available: nextVal } : item
      )
    )
    sounds.playNotificationChime()
    showToast(
      nextVal
        ? `✅ "${currentItem.name}" marked IN STOCK`
        : `⚠️ "${currentItem.name}" marked OUT OF STOCK`
    )
  }

  // Delete Dish
  const handleDeleteItem = (itemId: string) => {
    const itemToDelete = menuItems.find((i) => i.id === itemId)
    deleteCustomMenuItem(itemId)
    setMenuItems((prev) => prev.filter((i) => i.id !== itemId))
    sounds.playNotificationChime()
    showToast(`Dish "${itemToDelete?.name || ''}" removed from menu.`)
  }

  // Add Dish
  const handleCreateItem = (e: React.FormEvent) => {
    e.preventDefault()
    if (!newItemName || !newItemPrice) return

    const created: MenuItem = {
      id: 'item-custom-' + Date.now(),
      cafe_id: cafe.id,
      name: newItemName,
      price_inr: parseFloat(newItemPrice) || 199,
      category: newItemCat,
      description: newItemDesc || 'Freshly made in our kitchen',
      image_url:
        newItemImg ||
        'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?w=800',
      is_veg: newItemVeg,
      is_available: true,
      preparation_time_min: 15,
      tags: ['Chef Special'],
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    }

    addCustomMenuItem(created)
    setMenuItems([created, ...menuItems])
    setIsAddModalOpen(false)
    setNewItemName('')
    setNewItemPrice('')
    setNewItemDesc('')
    setNewItemImg('')
    sounds.playSuccessCelebration()
    showToast(`🎉 "${created.name}" added to menu!`)
  }

  // Save KYC
  const handleSaveKyc = (e: React.FormEvent) => {
    e.preventDefault()
    setCafe({
      ...cafe,
      fssai_number: fssaiNum,
      gstin_number: gstinNum,
    })
    setKycMessage('KYC credentials updated and under active platform verification.')
    setTimeout(() => setKycMessage(''), 4000)
  }

  return (
    <div className="min-h-screen bg-[#F9FAFB] pb-16">
      {/* Top App Bar */}
      <Navbar cafeName={cafe.name} deliveryTime={cafe.delivery_time_min} isOpen={isOpen} />

      <main className="w-full max-w-5xl mx-auto px-3 sm:px-6 pt-3 sm:pt-5 space-y-4 sm:space-y-6 overflow-x-clip">
        {/* Toast Alert */}
        {toastNotice && (
          <div className="p-3.5 rounded-2xl bg-slate-900 text-white text-xs font-bold flex items-center justify-between shadow-lg animate-scaleIn">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>{toastNotice}</span>
            </div>
            <button
              onClick={() => setToastNotice(null)}
              aria-label="Dismiss toast"
              className="text-slate-400 hover:text-white cursor-pointer min-w-[36px] min-h-[36px] flex items-center justify-center"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Merchant Banner Header */}
        <div className="bg-white rounded-3xl p-4 sm:p-6 border border-gray-200/80 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex items-center gap-3 sm:gap-4 min-w-0">
            <div className="w-11 h-11 sm:w-14 sm:h-14 rounded-2xl bg-emerald-600 text-white flex items-center justify-center shadow-md shrink-0">
              <Store className="w-6 h-6 sm:w-7 sm:h-7" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                {isNetworkAdmin ? (
                  <select
                    value={cafe.id}
                    onChange={(e) => {
                      const selected = allCafes.find((c) => c.id === e.target.value) || SEED_CAFES.find((c) => c.id === e.target.value)
                      if (selected) handleSwitchCafe(selected)
                    }}
                    aria-label="Select Active Kitchen"
                    className="text-base sm:text-xl font-extrabold text-gray-900 bg-transparent border-b-2 border-emerald-500/40 hover:border-emerald-600 focus:outline-none cursor-pointer py-0.5 pr-2 max-w-full"
                  >
                    {allCafes.map((c) => (
                      <option key={c.id} value={c.id} className="text-sm font-semibold text-gray-900">
                        {c.name}
                      </option>
                    ))}
                  </select>
                ) : (
                  <h1 className="text-base sm:text-xl font-extrabold text-gray-900 truncate">
                    {cafe.name}
                  </h1>
                )}
                <span
                  className={`px-2.5 py-0.5 rounded-full text-xs font-bold shrink-0 ${
                    cafe.kyc_status === 'approved'
                      ? 'bg-emerald-100 text-emerald-800'
                      : 'bg-amber-100 text-amber-800'
                  }`}
                >
                  KYC: {cafe.kyc_status.toUpperCase()}
                </span>
              </div>
              <p className="text-xs text-gray-500 mt-0.5">
                Kitchen Display POS • Commission: {cafe.commission_rate}%
              </p>
            </div>
          </div>

          {/* Operating Toggle & Chime Alert */}
          <div className="flex items-center gap-2">
            <button
              onClick={() => {
                setSoundAlertEnabled(!soundAlertEnabled)
                if (!soundAlertEnabled) sounds.playKitchenBellAlert()
              }}
              aria-label={soundAlertEnabled ? 'Mute Kitchen Bell Sound' : 'Enable Kitchen Bell Sound'}
              className={`min-w-[44px] min-h-[44px] p-2.5 rounded-xl border transition-colors tap-feedback cursor-pointer flex items-center justify-center ${
                soundAlertEnabled
                  ? 'bg-emerald-50 border-emerald-300 text-emerald-700 ring-2 ring-emerald-500/20'
                  : 'bg-gray-100 border-gray-200 text-gray-400'
              }`}
              title={soundAlertEnabled ? 'Kitchen Bell Sound ON' : 'Kitchen Bell Sound OFF'}
            >
              <Volume2 className="w-5 h-5" />
            </button>

            <button
              type="button"
              onClick={() => sounds.playKitchenBellAlert()}
              className="px-3.5 py-2 min-h-[44px] rounded-xl bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-800 text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
              title="Test Kitchen POS Alert Sound"
            >
              <Bell className="w-3.5 h-3.5 text-emerald-600" />
              <span>Test Bell</span>
            </button>

            {/* Open / Closed Toggle */}
            <button
              onClick={handleToggleStoreStatus}
              className={`px-4 py-2 min-h-[40px] rounded-2xl font-bold text-xs flex items-center gap-2 transition-all tap-feedback cursor-pointer shadow-xs ${
                isOpen
                  ? 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-emerald-500/20'
                  : 'bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700'
              }`}
              title={isOpen ? 'Click to pause orders & close kitchen' : 'Click to go online & accept orders'}
            >
              <Power className="w-4 h-4" />
              <span>{isOpen ? 'Open for Orders' : 'Kitchen Closed'}</span>
            </button>
          </div>
        </div>

        {/* Tab Navigation — wraps cleanly on 375px mobile so zero tabs clip mid-word */}
        <div className="w-full">
          <div className="flex flex-wrap gap-1.5 bg-white p-1.5 rounded-2xl border border-gray-200/80 shadow-2xs">
            <button
              onClick={() => setActiveTab('pos')}
              className={`flex-1 min-w-fit shrink-0 min-h-[40px] py-2 px-3 rounded-xl text-xs font-bold whitespace-nowrap transition-all tap-feedback cursor-pointer flex items-center justify-center gap-1.5 ${
                activeTab === 'pos'
                  ? 'bg-emerald-600 text-white shadow-xs'
                  : 'text-gray-600 hover:text-emerald-700'
              }`}
            >
              <Bell className="w-4 h-4 shrink-0" />
              <span>Live POS ({displayOrders.filter((o) => o.status !== 'delivered').length})</span>
            </button>

            <button
              onClick={() => setActiveTab('kyc')}
              className={`flex-1 min-w-fit shrink-0 min-h-[40px] py-2 px-3 rounded-xl text-xs font-bold whitespace-nowrap transition-all tap-feedback cursor-pointer flex items-center justify-center gap-1.5 ${
                activeTab === 'kyc'
                  ? 'bg-emerald-600 text-white shadow-xs'
                  : 'text-gray-600 hover:text-emerald-700'
              }`}
            >
              <FileCheck className="w-4 h-4 shrink-0" />
              <span>KYC &amp; Legal</span>
            </button>

            <button
              onClick={() => setActiveTab('menu')}
              className={`flex-1 min-w-fit shrink-0 min-h-[40px] py-2 px-3 rounded-xl text-xs font-bold whitespace-nowrap transition-all tap-feedback cursor-pointer flex items-center justify-center gap-1.5 ${
                activeTab === 'menu'
                  ? 'bg-emerald-600 text-white shadow-xs'
                  : 'text-gray-600 hover:text-emerald-700'
              }`}
            >
              <Coffee className="w-4 h-4 shrink-0" />
              <span>Menu ({menuItems.length})</span>
            </button>

            <button
              onClick={() => setActiveTab('wallet')}
              className={`flex-1 min-w-fit shrink-0 min-h-[40px] py-2 px-3 rounded-xl text-xs font-bold whitespace-nowrap transition-all tap-feedback cursor-pointer flex items-center justify-center gap-1.5 ${
                activeTab === 'wallet'
                  ? 'bg-emerald-600 text-white shadow-xs'
                  : 'text-gray-600 hover:text-emerald-700'
              }`}
            >
              <WalletIcon className="w-4 h-4 shrink-0" />
              <span>Wallet</span>
            </button>

            <button
              onClick={() => setActiveTab('promos')}
              className={`flex-1 min-w-fit shrink-0 min-h-[40px] py-2 px-3 rounded-xl text-xs font-bold whitespace-nowrap transition-all tap-feedback cursor-pointer flex items-center justify-center gap-1.5 ${
                activeTab === 'promos'
                  ? 'bg-emerald-600 text-white shadow-xs'
                  : 'text-gray-600 hover:text-emerald-700'
              }`}
            >
              <Ticket className="w-4 h-4 shrink-0" />
              <span>Offers ({coupons.filter((c) => !c.cafeId || c.cafeId === cafe.id).length})</span>
            </button>
          </div>
        </div>

        {/* TAB 1: LIVE ORDERS POS & KDS */}
        {activeTab === 'pos' && (
          <div className="space-y-4">
            {/* Filter scope switcher: Own Cafe (always) + Network View (admin/platform only) */}
            <div className="flex flex-wrap items-center justify-between gap-2 bg-white p-2.5 rounded-2xl border border-gray-200/80 shadow-2xs">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setFilterScope('this_cafe')}
                  className={`min-h-[40px] px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                    effectiveScope === 'this_cafe'
                      ? 'bg-emerald-600 text-white shadow-xs'
                      : 'text-gray-600 hover:text-emerald-700 bg-gray-100 hover:bg-gray-200'
                  }`}
                >
                  {cafe.name} ({orders.filter((o) => o.cafe_id === cafe.id).length} total • {orders.filter((o) => o.cafe_id === cafe.id && o.status !== 'delivered').length} active)
                </button>
                {isNetworkAdmin && (
                  <button
                    type="button"
                    onClick={() => setFilterScope('all')}
                    className={`min-h-[40px] px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                      effectiveScope === 'all'
                        ? 'bg-emerald-600 text-white shadow-xs'
                        : 'text-gray-600 hover:text-emerald-700 bg-gray-100 hover:bg-gray-200'
                    }`}
                  >
                    All Network Cafes ({orders.length} total)
                  </button>
                )}
              </div>

              <div className="flex items-center gap-2">
                <span className="text-xs text-gray-500 font-semibold px-2 hidden sm:inline">
                  Showing {displayOrders.length} orders
                </span>

                <button
                  type="button"
                  onClick={handleExportSalesCsv}
                  className="px-3.5 py-2 min-h-[40px] rounded-xl text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer bg-emerald-600 hover:bg-emerald-700 text-white shadow-xs"
                  title="Download Daily Sales Sheet for Bookkeeping & GST"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Export Daily Sales (CSV)</span>
                </button>
              </div>
            </div>

            {/* INCOMING NEW ORDER FLASH ALERT FOR CHEF */}
            {activePlacedOrders.length > 0 && (
              <div className="bg-gradient-to-r from-emerald-700 via-emerald-600 to-teal-700 text-white rounded-3xl p-5 shadow-lg border-2 border-emerald-400 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className="relative w-12 h-12 rounded-2xl bg-white text-emerald-700 flex items-center justify-center font-black shadow-md shrink-0">
                      <Bell className="w-6 h-6" />
                      <span className="absolute -top-1 -right-1 flex h-3 w-3">
                        <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-amber-400 opacity-75" />
                        <span className="relative inline-flex rounded-full h-3 w-3 bg-amber-500" />
                      </span>
                    </div>
                    <div>
                      <span className="text-xs font-black uppercase tracking-wider bg-black/25 px-2.5 py-0.5 rounded-full inline-block">
                        🚨 {activePlacedOrders.length} New Kitchen {activePlacedOrders.length === 1 ? 'Order' : 'Orders'} Received
                      </span>
                      <h3 className="text-lg font-black leading-tight mt-1">
                        Chef Action Required: Accept &amp; Start Preparing
                      </h3>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => sounds.playKitchenBellAlert()}
                    className="hidden sm:flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/20 hover:bg-white/30 text-white text-xs font-bold transition-colors cursor-pointer"
                  >
                    <Volume2 className="w-3.5 h-3.5" />
                    <span>Replay Bell</span>
                  </button>
                </div>

                {/* Quick 1-tap accept banner */}
                <div className="bg-white/10 backdrop-blur-xs rounded-2xl p-3 flex flex-col sm:flex-row items-center justify-between gap-3">
                  <div className="text-xs">
                    <span className="font-extrabold text-white">
                      Order #{activePlacedOrders[0].order_number}
                    </span>
                    <span className="text-emerald-100 ml-1.5">
                      ({activePlacedOrders[0].items.reduce((s, i) => s + i.quantity, 0)} items • Items ₹{activePlacedOrders[0].subtotal_inr} • Order Total ₹{activePlacedOrders[0].total_amount_inr})
                    </span>
                    <span className="block text-xs text-emerald-100 mt-0.5">
                      {activePlacedOrders[0].payment_method === 'cod'
                        ? `Cash on Delivery (Rider collects ₹${activePlacedOrders[0].total_amount_inr})`
                        : `Paid via UPI (₹${activePlacedOrders[0].total_amount_inr})`} • Fresh Prep
                    </span>
                  </div>

                  <button
                    onClick={() =>
                      handleUpdateOrderStatus(
                        activePlacedOrders[0].id,
                        'preparing'
                      )
                    }
                    className="w-full sm:w-auto min-h-[44px] px-6 py-2.5 bg-white hover:bg-emerald-50 text-emerald-800 font-black text-xs rounded-xl shadow-md transition-transform active:scale-95 cursor-pointer flex items-center justify-center gap-2"
                  >
                    <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                    <span>Accept #{activePlacedOrders[0].order_number} &amp; Cook</span>
                  </button>
                </div>
              </div>
            )}

            {hasNewAlert && activePlacedOrders.length === 0 && (
              <div className="bg-emerald-500 text-white rounded-2xl p-4 flex items-center justify-between shadow-md">
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-xl bg-white/20 flex items-center justify-center">
                    <Bell className="w-5 h-5" />
                  </div>
                  <div>
                    <h4 className="text-sm font-extrabold">Live Order Board Active</h4>
                    <p className="text-xs text-emerald-100">
                      Kitchen bell audio alert enabled for all new incoming orders.
                    </p>
                  </div>
                </div>
                <button
                  onClick={() => setHasNewAlert(false)}
                  className="px-3 py-1 bg-white/20 hover:bg-white/30 rounded-lg text-xs font-bold tap-feedback"
                >
                  Dismiss
                </button>
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {displayOrders.map((order) => {
                const isNew = order.status === 'placed'
                const isPreparing = order.status === 'preparing'
                const isReady = order.status === 'ready_for_pickup'
                const isOut = order.status === 'out_for_delivery'
                const isDelivered = order.status === 'delivered'

                return (
                  <div
                    key={order.id}
                    className={`bg-white rounded-2xl p-4 border shadow-xs transition-all flex flex-col justify-between ${
                      isNew
                        ? 'border-emerald-500 ring-2 ring-emerald-500/30 shadow-md'
                        : isPreparing
                        ? 'border-amber-400 bg-amber-50/10'
                        : isReady
                        ? 'border-blue-400 bg-blue-50/10'
                        : 'border-gray-200'
                    }`}
                  >
                    <div>
                      {/* Order Header */}
                      <div className="flex justify-between items-start mb-2">
                        <div>
                          <span className="text-xs font-bold text-gray-400">Order ID</span>
                          <h3 className="text-base font-extrabold text-gray-900">
                            #{order.order_number}
                          </h3>
                        </div>

                        {/* Status Badge */}
                        <span
                          className={`px-3 py-1 rounded-full text-xs font-extrabold uppercase tracking-wide ${
                            isNew
                              ? 'bg-emerald-600 text-white animate-pulse'
                              : isPreparing
                              ? 'bg-amber-100 text-amber-800'
                              : isReady
                              ? 'bg-blue-100 text-blue-800'
                              : isOut
                              ? 'bg-purple-100 text-purple-800'
                              : 'bg-gray-100 text-gray-600'
                          }`}
                        >
                          {order.status.replace(/_/g, ' ')}
                        </span>
                      </div>

                      {/* Customer info & Payment Badge */}
                      <div className="bg-gray-50 rounded-xl p-2.5 mb-3 text-xs text-gray-600 space-y-1.5">
                        <div className="flex justify-between items-center">
                          <div>
                            <span className="font-bold text-gray-900">
                              {order.delivery_address.recipient_name}
                            </span>
                            <span className="text-gray-400 ml-1">
                              ({order.delivery_address.phone})
                            </span>
                          </div>
                          <span className="font-extrabold text-emerald-700">
                            Items ₹{order.subtotal_inr}
                          </span>
                        </div>

                        {/* Payment Mode Badge */}
                        <div className="pt-1.5 border-t border-gray-200/60 flex items-center justify-between text-xs gap-2">
                          <span className="text-gray-500 font-medium">Payment:</span>
                          {order.payment_method === 'cod' ? (
                            <span className="font-bold text-amber-800 bg-amber-100 px-2 py-0.5 rounded flex items-center gap-1">
                              <span>COD (Collect ₹{order.total_amount_inr})</span>
                            </span>
                          ) : (
                            <span className="font-bold text-emerald-800 bg-emerald-100 px-2 py-0.5 rounded flex items-center gap-1">
                              <ShieldCheck className="w-3 h-3 text-emerald-600" />
                              <span>UPI Paid ₹{order.total_amount_inr}</span>
                              {order.payment_utr && (
                                <span className="font-mono text-xs bg-white px-1 rounded text-emerald-900">
                                  UTR: {order.payment_utr}
                                </span>
                              )}
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Items List */}
                      <div className="space-y-1.5 mb-3">
                        <span className="text-xs font-bold text-gray-500 uppercase tracking-wider">
                          Kitchen Items
                        </span>
                        {order.items.map((item, idx) => (
                          <div
                            key={idx}
                            className="flex justify-between items-center text-xs py-1 border-b border-gray-100 last:border-none"
                          >
                            <span className="font-bold text-gray-800">
                              {item.quantity}x {item.name}
                            </span>
                            <span className="text-gray-500">
                              ₹{(item.price_inr * item.quantity).toFixed(0)}
                            </span>
                          </div>
                        ))}
                      </div>

                      {/* Special Cooking Instructions */}
                      {order.special_instructions && (
                        <div className="p-2 bg-amber-50 rounded-xl border border-amber-200/60 text-xs text-amber-900 mb-3">
                          <span className="font-bold">Note: </span>
                          {order.special_instructions}
                        </div>
                      )}
                    </div>

                    {/* POS Actions */}
                    <div className="pt-3 border-t border-gray-100 flex items-center justify-between">
                      <span className="text-[11px] text-gray-400">
                        {new Date(order.created_at).toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>

                      <div className="flex gap-2">
                        {isNew && (
                          <button
                            onClick={() => handleUpdateOrderStatus(order.id, 'preparing')}
                            className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold transition-all tap-feedback cursor-pointer shadow-xs"
                          >
                            Accept &amp; Prepare
                          </button>
                        )}

                        {isPreparing && (
                          <button
                            onClick={() =>
                              handleUpdateOrderStatus(order.id, 'ready_for_pickup')
                            }
                            className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold transition-all tap-feedback cursor-pointer shadow-xs"
                          >
                            Mark Ready for Pickup
                          </button>
                        )}

                        {isReady && (
                          <span className="text-xs font-bold text-blue-700 flex items-center gap-1 bg-blue-50 px-3 py-1.5 rounded-xl">
                            <Clock className="w-3.5 h-3.5" />
                            Awaiting Student Rider Pickup
                          </span>
                        )}

                        {isOut && (
                          <span className="text-xs font-bold text-purple-700 flex items-center gap-1 bg-purple-50 px-3 py-1.5 rounded-xl">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            Rider Vikram in Transit
                          </span>
                        )}

                        {isDelivered && (
                          <span className="text-xs font-bold text-emerald-700 flex items-center gap-1 bg-emerald-50 px-3 py-1 rounded-lg">
                            Delivered &amp; Settled
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                )
              })}
            </div>
          </div>
        )}

        {/* TAB 2: CAFE DETAILS & FSSAI / GST KYC ONBOARDING */}
        {activeTab === 'kyc' && (
          <div className="bg-white rounded-3xl p-6 border border-gray-200/80 shadow-xs space-y-6">
            <div>
              <h2 className="text-lg font-bold text-gray-900">
                Cafe Compliance &amp; Regulatory KYC
              </h2>
              <p className="text-xs text-gray-500">
                Submit mandatory FSSAI Food Safety license and GSTIN registration for payout compliance.
              </p>
            </div>

            {kycMessage && (
              <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-xs font-bold text-emerald-800">
                {kycMessage}
              </div>
            )}

            <form onSubmit={handleSaveKyc} className="space-y-4 max-w-xl">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-bold uppercase tracking-wider text-gray-600">
                    FSSAI License (14 Digits)
                  </label>
                  <input
                    type="text"
                    maxLength={14}
                    value={fssaiNum}
                    onChange={(e) => setFssaiNum(e.target.value)}
                    placeholder="11223344556677"
                    className="w-full h-11 px-3.5 bg-gray-50 border border-gray-200 rounded-xl text-base sm:text-xs font-medium focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
                    required
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-bold uppercase tracking-wider text-gray-600">
                    GSTIN Number (15 Chars)
                  </label>
                  <input
                    type="text"
                    maxLength={15}
                    value={gstinNum}
                    onChange={(e) => setGstinNum(e.target.value)}
                    placeholder="29ABCDE1234F1Z5"
                    className="w-full h-11 px-3.5 bg-gray-50 border border-gray-200 rounded-xl text-base sm:text-xs font-medium uppercase focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
                    required
                  />
                </div>
              </div>

              {/* Upload document with real file picker & preview */}
              <div className="p-4 rounded-2xl border-2 border-dashed border-gray-200 text-center space-y-2.5">
                <FileCheck className="w-8 h-8 text-emerald-600 mx-auto" />
                <div className="text-xs font-medium text-gray-700 break-all">
                  {kycDocUploaded
                    ? `✓ ${kycFileName} uploaded (Verified)`
                    : 'Click to upload FSSAI Certificate & GST Registration (PDF / Image)'}
                </div>
                <input
                  ref={kycInputRef}
                  type="file"
                  accept=".pdf,image/*"
                  className="sr-only"
                  onChange={(e) => {
                    const file = e.target.files?.[0]
                    if (!file) return
                    setKycFileName(file.name)
                    setKycFileUrl(URL.createObjectURL(file))
                    setKycDocUploaded(true)
                    setKycMessage(`Document "${file.name}" attached cleanly. Click Save & Update KYC to submit.`)
                  }}
                />
                <div className="flex flex-wrap items-center justify-center gap-2">
                  <button
                    type="button"
                    onClick={() => kycInputRef.current?.click()}
                    className="px-3.5 py-2 min-h-[38px] bg-gray-100 hover:bg-gray-200 rounded-lg text-base sm:text-xs font-bold text-gray-700 tap-feedback cursor-pointer"
                  >
                    {kycDocUploaded ? 'Replace Document' : 'Select PDF / Image'}
                  </button>
                  {kycDocUploaded && kycFileUrl && (
                    <a
                      href={kycFileUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-3.5 py-2 min-h-[38px] bg-emerald-50 hover:bg-emerald-100 text-emerald-800 rounded-lg text-xs font-bold inline-flex items-center gap-1"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Preview / Download</span>
                    </a>
                  )}
                </div>
              </div>

              <div className="flex items-center justify-between pt-2">
                <div className="flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
                  <span className="text-xs font-bold text-gray-700">
                    Status: Approved by Super Admin
                  </span>
                </div>

                <button
                  type="submit"
                  className="px-6 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold transition-all shadow-xs tap-feedback cursor-pointer"
                >
                  Save &amp; Update KYC
                </button>
              </div>
            </form>
          </div>
        )}

        {/* TAB 3: MENU ITEM CRUD */}
        {activeTab === 'menu' && (
          <div className="space-y-4">
            <div className="flex justify-between items-center">
              <div>
                <h2 className="text-lg font-bold text-gray-900">Cafe Menu Dishes</h2>
                <p className="text-xs text-gray-500">
                  Update dish pricing, descriptions, and toggle live stock availability.
                </p>
              </div>

              <button
                onClick={() => setIsAddModalOpen(true)}
                className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-xs tap-feedback cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Add New Dish</span>
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
              {menuItems.map((item) => (
                <div
                  key={item.id}
                  className="bg-white rounded-2xl overflow-hidden border border-gray-200/80 shadow-xs flex flex-col justify-between"
                >
                  <div className="relative h-36 w-full bg-gray-100">
                    <img
                      src={item.image_url}
                      alt={item.name}
                      className="w-full h-full object-cover"
                    />
                    <div className="absolute top-2 right-2 bg-white/90 p-1 rounded-sm border">
                      <div
                        className={`w-2.5 h-2.5 rounded-full ${
                          item.is_veg ? 'bg-emerald-600' : 'bg-red-600'
                        }`}
                      />
                    </div>
                  </div>

                  <div className="p-3.5 space-y-2 flex-1 flex flex-col justify-between">
                    <div>
                      <div className="flex justify-between items-start">
                        <h4 className="text-sm font-bold text-gray-900 truncate">
                          {item.name}
                        </h4>
                        <span className="text-sm font-black text-emerald-700">
                          ₹{item.price_inr}
                        </span>
                      </div>
                      <p className="text-xs text-gray-500 line-clamp-2 mt-1">
                        {item.description}
                      </p>
                    </div>

                    <div className="pt-2 border-t border-gray-100 flex items-center justify-between">
                      {/* Availability Toggle */}
                      <button
                        onClick={() => handleToggleItemAvailability(item.id)}
                        className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all tap-feedback cursor-pointer flex items-center gap-1.5 ${
                          item.is_available
                            ? 'bg-emerald-50 text-emerald-800 border border-emerald-300 hover:bg-emerald-100'
                            : 'bg-rose-50 text-rose-700 border border-rose-300 hover:bg-rose-100'
                        }`}
                        title={item.is_available ? 'Click to mark Out of Stock' : 'Click to mark In Stock'}
                      >
                        <span className={`w-2 h-2 rounded-full ${item.is_available ? 'bg-emerald-600' : 'bg-rose-600'}`} />
                        <span>{item.is_available ? 'In Stock' : 'Out Of Stock'}</span>
                      </button>

                      <button
                        onClick={() => handleDeleteItem(item.id)}
                        className="text-gray-400 hover:text-red-500 p-1.5 rounded-lg transition-colors tap-feedback cursor-pointer"
                        title="Delete Dish"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* TAB 4: MERCHANT WALLET & 3-DAY ESCROW LEDGER */}
        {activeTab === 'wallet' && (
          <div className="space-y-6">
            {/* Withdrawal Success Notice */}
            {withdrawalSuccessNotice && (
              <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-900 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3 animate-scaleIn">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-emerald-600 text-white flex items-center justify-center font-bold shrink-0">
                    <CheckCircle2 className="w-5 h-5" />
                  </div>
                  <div>
                    <h4 className="font-extrabold text-sm text-slate-900">
                      Withdrawal Request Initiated Successfully
                    </h4>
                    <p className="text-xs text-slate-600 mt-0.5">
                      ₹{withdrawalSuccessNotice.amount.toLocaleString('en-IN', { minimumFractionDigits: 2 })} scheduled for transfer to {withdrawalSuccessNotice.bank}. Reference: <span className="font-mono font-bold text-emerald-800">{withdrawalSuccessNotice.ref}</span>
                    </p>
                  </div>
                </div>
                <button
                  onClick={() => setWithdrawalSuccessNotice(null)}
                  className="px-3 py-1.5 rounded-lg border border-emerald-300 text-emerald-800 font-bold text-xs hover:bg-emerald-100/50 self-start sm:self-auto cursor-pointer"
                >
                  Dismiss
                </button>
              </div>
            )}

            {/* Wallet Stat Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              {/* Available Balance */}
              <div className="bg-white rounded-3xl p-5 border border-gray-200/80 shadow-xs space-y-2 flex flex-col justify-between">
                <div>
                  <span className="text-xs font-bold text-gray-400 uppercase tracking-wider">
                    Available Payout Balance
                  </span>
                  <div className="text-2xl sm:text-3xl font-black text-emerald-700 mt-1">
                    ₹{walletBalance.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                  </div>
                  <p className="text-[11px] text-gray-500 mt-1">
                    Settled funds cleared from 72h escrow
                  </p>
                </div>
                <button
                  onClick={handleOpenWithdrawModal}
                  disabled={walletBalance <= 0}
                  className="w-full mt-3 py-2.5 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white rounded-xl text-xs font-black transition-all tap-feedback cursor-pointer shadow-xs flex items-center justify-center gap-1.5"
                >
                  <ArrowDownRight className="w-4 h-4" />
                  <span>Withdraw Money</span>
                </button>
              </div>

              {/* On-Hold Escrow Balance */}
              <div className="bg-white rounded-3xl p-5 border border-amber-200 shadow-xs space-y-2 bg-amber-50/20 flex flex-col justify-between">
                <div>
                  <div className="flex justify-between items-center">
                    <span className="text-xs font-bold text-amber-800 uppercase tracking-wider">
                      3-Day Escrow Hold
                    </span>
                    <Clock className="w-4 h-4 text-amber-600" />
                  </div>
                  <div className="text-2xl sm:text-3xl font-black text-amber-700 mt-1">
                    ₹{onHoldBalance.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                  </div>
                  <p className="text-[11px] text-amber-800/80 mt-1">
                    Customer safety escrow. Releases to Available balance automatically after 72 hours.
                  </p>
                </div>
                <div className="pt-2 text-xs font-bold text-amber-900 bg-amber-100/60 px-3 py-1.5 rounded-lg border border-amber-200/60">
                  🔒 Dispute & Quality Safeguard Active
                </div>
              </div>

              {/* Total Earned */}
              <div className="bg-white rounded-3xl p-5 border border-gray-200/80 shadow-xs space-y-2 flex flex-col justify-between">
                <div>
                  <span className="text-xs font-bold text-gray-400 uppercase tracking-wider">
                    Lifetime Net Sales
                  </span>
                  <div className="text-2xl sm:text-3xl font-black text-gray-900 mt-1">
                    ₹{merchantWallet.total_earned_inr.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                  </div>
                  <p className="text-[11px] text-gray-400 mt-1">
                    Platform commission ({cafe.commission_rate}%) automatically deducted.
                  </p>
                </div>
                <div className="pt-2 text-xs font-bold text-slate-500">
                  Total Withdrawn: ₹{(merchantWallet.total_withdrawn_inr || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                </div>
              </div>
            </div>

            {/* Registered Bank Account & Payout Method Card */}
            <div className="bg-white rounded-3xl p-6 border border-gray-200/80 shadow-xs space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="w-12 h-12 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-700 flex items-center justify-center font-bold">
                    <Building2 className="w-6 h-6" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="text-base font-extrabold text-gray-900">
                        Registered Bank Account
                      </h3>
                      <span className="text-xs font-black uppercase bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded-full border border-emerald-200">
                        Direct NEFT / IMPS Active
                      </span>
                    </div>
                    <p className="text-xs text-gray-500">
                      Disbursements and instant withdrawals are transferred directly into this account.
                    </p>
                  </div>
                </div>

                <button
                  onClick={handleOpenBankModal}
                  className="px-4 py-2 rounded-xl border border-gray-300 text-gray-700 hover:bg-gray-50 font-bold text-xs flex items-center gap-1.5 transition-colors cursor-pointer self-start sm:self-auto"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  <span>Update Bank Details</span>
                </button>
              </div>

              {/* Account Details Pill Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-2">
                <div className="p-3 bg-slate-50 rounded-xl border border-slate-100">
                  <span className="text-xs font-bold text-slate-400 uppercase block">Account Holder</span>
                  <span className="text-xs font-extrabold text-slate-900 block truncate mt-0.5">{bankDetails.ownerName}</span>
                </div>

                <div className="p-3 bg-slate-50 rounded-xl border border-slate-100">
                  <span className="text-xs font-bold text-slate-400 uppercase block">Bank Name</span>
                  <span className="text-xs font-extrabold text-slate-900 block truncate mt-0.5">{bankDetails.bankName}</span>
                </div>

                <div className="p-3 bg-slate-50 rounded-xl border border-slate-100">
                  <span className="text-xs font-bold text-slate-400 uppercase block">Account Number</span>
                  <span className="text-xs font-mono font-extrabold text-slate-900 block mt-0.5">
                    {bankDetails.accountNumber.slice(-4).padStart(bankDetails.accountNumber.length, '•')}
                  </span>
                </div>

                <div className="p-3 bg-slate-50 rounded-xl border border-slate-100">
                  <span className="text-xs font-bold text-slate-400 uppercase block">IFSC Code &amp; UPI</span>
                  <span className="text-xs font-mono font-extrabold text-slate-900 block mt-0.5 truncate">
                    {bankDetails.ifscCode}
                  </span>
                </div>
              </div>
            </div>

            {/* Escrow & Transaction Ledger Table */}
            <div className="bg-white rounded-3xl p-6 border border-gray-200/80 shadow-xs space-y-4">
              <div className="flex justify-between items-center">
                <h3 className="text-base font-bold text-gray-900">
                  Merchant Payouts &amp; Escrow Ledger
                </h3>
                <span className="text-xs text-gray-400">Live Transaction History</span>
              </div>

              {/* Mobile Card View */}
              <div className="md:hidden space-y-2.5">
                {transactions
                  .filter((t) => t.wallet_id === merchantWallet.id)
                  .slice(0, 10)
                  .map((tx) => (
                    <div key={tx.id} className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 space-y-2 text-xs">
                      <div className="flex items-start justify-between gap-2">
                        <span className="font-bold text-slate-900">{tx.description}</span>
                        <span className={`font-black shrink-0 ${tx.type === 'merchant_payout' ? 'text-rose-600' : 'text-emerald-700'}`}>
                          {tx.type === 'merchant_payout' ? '-' : '+'}₹{tx.amount_inr.toFixed(2)}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="px-2.5 py-0.5 bg-white border border-slate-200 text-slate-700 rounded-md text-xs font-bold">
                          {tx.type === 'merchant_credit'
                            ? 'Order Payout'
                            : tx.type === 'merchant_payout'
                            ? 'Bank Withdrawal'
                            : tx.type === 'rider_earning'
                            ? 'Rider Payout'
                            : 'Platform Fee'}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-full font-bold text-[11px] uppercase ${
                            tx.status === 'settled' || tx.status === 'withdrawn'
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-amber-100 text-amber-800'
                          }`}
                        >
                          {tx.status}
                        </span>
                      </div>
                    </div>
                  ))}
              </div>

              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-gray-100 text-gray-400 font-bold uppercase tracking-wider">
                      <th className="py-2.5 px-3">Transaction</th>
                      <th className="py-2.5 px-3">Type</th>
                      <th className="py-2.5 px-3">Amount</th>
                      <th className="py-2.5 px-3">Status</th>
                      <th className="py-2.5 px-3">Date</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {transactions
                      .filter((t) => t.wallet_id === merchantWallet.id)
                      .slice(0, 10)
                      .map((tx) => (
                        <tr key={tx.id} className="hover:bg-gray-50/50">
                          <td className="py-3 px-3 font-semibold text-gray-800">
                            {tx.description}
                          </td>
                          <td className="py-3 px-3">
                            <span className="px-2.5 py-0.5 bg-gray-100 text-gray-700 rounded-md text-xs font-semibold">
                              {tx.type === 'merchant_credit'
                                ? 'Order Payout'
                                : tx.type === 'merchant_payout'
                                ? 'Bank Withdrawal'
                                : tx.type === 'rider_earning'
                                ? 'Rider Payout'
                                : 'Platform Fee'}
                            </span>
                          </td>
                          <td className={`py-3 px-3 font-extrabold ${tx.type === 'merchant_payout' ? 'text-rose-600' : 'text-emerald-700'}`}>
                            {tx.type === 'merchant_payout' ? '-' : '+'}₹{tx.amount_inr.toFixed(2)}
                          </td>
                          <td className="py-3 px-3">
                            <span
                              className={`px-2 py-0.5 rounded-full font-bold text-xs uppercase ${
                                tx.status === 'settled' || tx.status === 'withdrawn'
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : 'bg-amber-100 text-amber-800'
                              }`}
                            >
                              {tx.status}
                            </span>
                          </td>
                          <td className="py-3 px-3 text-slate-400 font-medium">
                            {new Date(tx.created_at).toLocaleDateString('en-IN', {
                              day: '2-digit',
                              month: 'short',
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* TAB 5: STORE PROMOS & OFFERS */}
        {activeTab === 'promos' && (
          <div className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white p-5 rounded-3xl border border-gray-200/80 shadow-xs">
              <div>
                <h2 className="text-lg font-black text-slate-900 flex items-center gap-2">
                  <span>Store Promotions &amp; Discount Offers</span>
                  <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800">
                    {cafe.name}
                  </span>
                </h2>
                <p className="text-xs text-slate-500">
                  Boost customer orders and college student volume with exclusive discount coupons for your kitchen.
                </p>
              </div>

              <button
                type="button"
                onClick={() => setShowMerchantCouponModal(true)}
                className="px-4 py-2.5 min-h-[42px] bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs rounded-xl shadow-xs flex items-center justify-center gap-1.5 transition-colors cursor-pointer shrink-0"
              >
                <Plus className="w-4 h-4" />
                <span>Create Cafe Offer</span>
              </button>
            </div>

            {/* Coupons Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {coupons
                .filter((c) => !c.cafeId || c.cafeId === cafe.id)
                .map((cpn) => {
                  const isExclusive = cpn.cafeId === cafe.id
                  return (
                    <div
                      key={cpn.id}
                      className="bg-white rounded-2xl p-5 border border-slate-200 shadow-2xs space-y-3 flex flex-col justify-between"
                    >
                      <div className="space-y-2">
                        <div className="flex items-center justify-between">
                          <span className="font-mono font-black text-sm text-emerald-900 bg-emerald-50 px-2.5 py-1 rounded-lg border border-emerald-300">
                            {cpn.code}
                          </span>
                          <span
                            className={`text-xs font-bold px-2 py-0.5 rounded-full ${
                              isExclusive
                                ? 'bg-purple-100 text-purple-800'
                                : 'bg-slate-100 text-slate-700'
                            }`}
                          >
                            {isExclusive ? 'Exclusive to Your Cafe' : 'Platform Network Offer'}
                          </span>
                        </div>

                        <div>
                          <h4 className="text-sm font-extrabold text-slate-900">
                            {cpn.discountType === 'flat'
                              ? `Flat ₹${cpn.discountValue} OFF`
                              : `${cpn.discountValue}% OFF (Up to ₹${cpn.maxDiscountAmount || 100})`}
                          </h4>
                          <p className="text-xs text-slate-500 mt-0.5">
                            {cpn.description}
                          </p>

                          {/* Day of Week & Meal Category Badges */}
                          <div className="flex flex-wrap gap-1.5 pt-1.5">
                            {cpn.applicableCategory && cpn.applicableCategory !== 'All' && (
                              <span className="text-xs font-bold bg-amber-50 text-amber-800 border border-amber-200 px-2 py-0.5 rounded-md">
                                🍕 Valid on: {cpn.applicableCategory}
                              </span>
                            )}
                            {cpn.validDays && !cpn.validDays.includes('All Days') && (
                              <span className="text-xs font-bold bg-blue-50 text-blue-800 border border-blue-200 px-2 py-0.5 rounded-md">
                                📅 Days: {cpn.validDays.join(', ')}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-xs">
                        <div className="text-[11px] text-slate-400">
                          <span>Min Order: ₹{cpn.minOrderAmount}</span>
                          <span className="mx-1">•</span>
                          <span className="font-bold text-slate-700">{cpn.usageCount} orders redeemed</span>
                        </div>

                        {isExclusive ? (
                          <button
                            type="button"
                            onClick={() => handleToggleMerchantCoupon(cpn.id)}
                            className={`px-3 py-1 rounded-xl text-xs font-bold cursor-pointer transition-colors ${
                              cpn.isActive
                                ? 'bg-emerald-100 text-emerald-800 hover:bg-emerald-200'
                                : 'bg-slate-200 text-slate-600 hover:bg-slate-300'
                            }`}
                          >
                            {cpn.isActive ? 'Active' : 'Inactive'}
                          </button>
                        ) : (
                          <span className="text-xs text-slate-400 italic">Managed by FoodLo Admin</span>
                        )}
                      </div>
                    </div>
                  )
                })}
            </div>
          </div>
        )}
      </main>

      {/* Add Dish Modal */}
      {isAddModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/45 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-label="Add New Dish"
          onKeyDown={(e) => { if (e.key === 'Escape') setIsAddModalOpen(false) }}
        >
          <div className="bg-white rounded-t-3xl sm:rounded-3xl p-5 sm:p-6 pb-[max(1.25rem,env(safe-area-inset-bottom))] w-full sm:max-w-md shadow-2xl space-y-4 animate-slideUp sm:animate-scaleIn">
            <div className="flex justify-between items-center">
              <h3 className="text-base font-bold text-gray-900">Add New Dish</h3>
              <button
                type="button"
                onClick={() => setIsAddModalOpen(false)}
                aria-label="Close Add New Dish modal"
                className="w-10 h-10 rounded-full bg-gray-100 flex items-center justify-center text-gray-600 hover:bg-gray-200 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateItem} className="space-y-3">
              <div>
                <label className="text-xs font-bold text-gray-700 block mb-1">Dish Name</label>
                <input
                  type="text"
                  value={newItemName}
                  onChange={(e) => setNewItemName(e.target.value)}
                  placeholder="E.g., Paneer Makhani Pizza"
                  className="w-full h-11 px-3 border border-gray-200 rounded-xl text-base sm:text-xs font-medium focus:ring-1 focus:ring-emerald-500"
                  required
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-bold text-gray-700 block mb-1">Price (₹)</label>
                  <input
                    type="number"
                    value={newItemPrice}
                    onChange={(e) => setNewItemPrice(e.target.value)}
                    placeholder="299"
                    className="w-full h-11 px-3 border border-gray-200 rounded-xl text-base sm:text-xs font-medium focus:ring-1 focus:ring-emerald-500"
                    required
                  />
                </div>

                <div>
                  <label className="text-xs font-bold text-gray-700 block mb-1">Category</label>
                  <select
                    value={newItemCat}
                    onChange={(e) => setNewItemCat(e.target.value)}
                    className="w-full h-11 px-3 border border-gray-200 rounded-xl text-base sm:text-xs font-medium focus:ring-1 focus:ring-emerald-500 bg-white"
                  >
                    {CATEGORIES.filter((c) => c !== 'All').map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="text-xs font-bold text-gray-700 block mb-1">Description</label>
                <input
                  type="text"
                  value={newItemDesc}
                  onChange={(e) => setNewItemDesc(e.target.value)}
                  placeholder="Ingredients and short details"
                  className="w-full h-11 px-3 border border-gray-200 rounded-xl text-base sm:text-xs font-medium focus:ring-1 focus:ring-emerald-500"
                />
              </div>

              <div>
                <label className="text-xs font-bold text-gray-700 block mb-1">Food Image URL</label>
                <input
                  type="url"
                  value={newItemImg}
                  onChange={(e) => setNewItemImg(e.target.value)}
                  placeholder="https://images.unsplash.com/..."
                  className="w-full h-11 px-3 border border-gray-200 rounded-xl text-base sm:text-xs font-medium focus:ring-1 focus:ring-emerald-500"
                />
              </div>

              <div className="flex items-center gap-3 py-1">
                <input
                  type="checkbox"
                  id="isVegCheck"
                  checked={newItemVeg}
                  onChange={(e) => setNewItemVeg(e.target.checked)}
                  className="w-5 h-5 text-emerald-600 rounded-sm"
                />
                <label htmlFor="isVegCheck" className="text-base sm:text-xs font-bold text-gray-700 cursor-pointer">
                  Vegetarian Dish
                </label>
              </div>

              <button
                type="submit"
                className="w-full h-11 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-sm font-bold tap-feedback shadow-xs cursor-pointer"
              >
                Publish to Cafe Menu
              </button>
            </form>
          </div>
        </div>
      )}

      {/* ADD / EDIT BANK ACCOUNT MODAL */}
      {isBankModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs overflow-y-auto">
          <div className="bg-white rounded-3xl p-6 sm:p-7 w-full max-w-lg shadow-2xl space-y-4 my-8 animate-scaleIn">
            <div className="flex justify-between items-center border-b border-gray-100 pb-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center font-bold">
                  <Building2 className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-extrabold text-gray-900">
                    Add / Update Bank Account
                  </h3>
                  <p className="text-[11px] text-gray-400">
                    Direct settlements &amp; payouts for {cafe.name}
                  </p>
                </div>
              </div>
              <button
                onClick={() => setIsBankModalOpen(false)}
                className="w-8 h-8 rounded-full bg-gray-100 flex items-center justify-center text-gray-500 hover:bg-gray-200 transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {bankFormError && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold">
                ⚠️ {bankFormError}
              </div>
            )}

            <form onSubmit={handleSaveBankForm} className="space-y-3.5 text-xs">
              <div>
                <label className="font-bold text-gray-700 block mb-1">
                  Account Holder Legal Name *
                </label>
                <input
                  type="text"
                  value={bankFormHolder}
                  onChange={(e) => setBankFormHolder(e.target.value)}
                  placeholder="e.g. Rohan Mehta or FoodLo Cafe Pvt Ltd"
                  className="w-full h-10 px-3 border border-gray-200 rounded-xl font-medium focus:ring-2 focus:ring-emerald-500 outline-none"
                  required
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="font-bold text-gray-700 block mb-1">
                    Bank Name *
                  </label>
                  <input
                    type="text"
                    value={bankFormName}
                    onChange={(e) => setBankFormName(e.target.value)}
                    placeholder="e.g. HDFC Bank, ICICI Bank, SBI"
                    className="w-full h-10 px-3 border border-gray-200 rounded-xl font-medium focus:ring-2 focus:ring-emerald-500 outline-none"
                    required
                  />
                </div>

                <div>
                  <label className="font-bold text-gray-700 block mb-1">
                    Account Type
                  </label>
                  <select
                    value={bankFormType}
                    onChange={(e) => setBankFormType(e.target.value as 'Current' | 'Savings')}
                    className="w-full h-10 px-3 border border-gray-200 rounded-xl font-medium focus:ring-2 focus:ring-emerald-500 outline-none bg-white"
                  >
                    <option value="Current">Current Account (Business)</option>
                    <option value="Savings">Savings Account (Personal)</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="font-bold text-gray-700 block mb-1">
                  Bank Account Number *
                </label>
                <input
                  type="text"
                  value={bankFormAccNum}
                  onChange={(e) => setBankFormAccNum(e.target.value)}
                  placeholder="e.g. 50200088991122"
                  className="w-full h-10 px-3 border border-gray-200 rounded-xl font-mono font-medium focus:ring-2 focus:ring-emerald-500 outline-none"
                  required
                />
              </div>

              <div>
                <label className="font-bold text-gray-700 block mb-1">
                  Confirm Bank Account Number *
                </label>
                <input
                  type="text"
                  value={bankFormConfirmAccNum}
                  onChange={(e) => setBankFormConfirmAccNum(e.target.value)}
                  placeholder="Re-enter bank account number"
                  className="w-full h-10 px-3 border border-gray-200 rounded-xl font-mono font-medium focus:ring-2 focus:ring-emerald-500 outline-none"
                  required
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="font-bold text-gray-700 block mb-1">
                    IFSC Code *
                  </label>
                  <input
                    type="text"
                    value={bankFormIfsc}
                    onChange={(e) => setBankFormIfsc(e.target.value.toUpperCase())}
                    placeholder="e.g. HDFC0001234"
                    maxLength={11}
                    className="w-full h-10 px-3 border border-gray-200 rounded-xl font-mono font-medium uppercase focus:ring-2 focus:ring-emerald-500 outline-none"
                    required
                  />
                </div>

                <div>
                  <label className="font-bold text-gray-700 block mb-1">
                    Branch Name
                  </label>
                  <input
                    type="text"
                    value={bankFormBranch}
                    onChange={(e) => setBankFormBranch(e.target.value)}
                    placeholder="e.g. Sagwara Main Branch"
                    className="w-full h-10 px-3 border border-gray-200 rounded-xl font-medium focus:ring-2 focus:ring-emerald-500 outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="font-bold text-gray-700 block mb-1">
                  Preferred UPI ID (Optional - for instant settlements)
                </label>
                <input
                  type="text"
                  value={bankFormUpi}
                  onChange={(e) => setBankFormUpi(e.target.value)}
                  placeholder="e.g. cafe.payout@okhdfcbank"
                  className="w-full h-10 px-3 border border-gray-200 rounded-xl font-mono font-medium focus:ring-2 focus:ring-emerald-500 outline-none"
                />
              </div>

              <div className="pt-2 flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setIsBankModalOpen(false)}
                  className="flex-1 py-2.5 border border-gray-200 text-gray-700 rounded-xl font-bold hover:bg-gray-50 transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="flex-1 py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl font-black shadow-md transition-colors cursor-pointer"
                >
                  Save &amp; Verify Account
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* WITHDRAW MONEY MODAL */}
      {isWithdrawModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs overflow-y-auto"
          role="dialog"
          aria-modal="true"
          aria-label="Withdraw Payout Funds"
        >
          <div className="bg-white rounded-3xl p-6 sm:p-7 w-full max-w-md shadow-2xl space-y-4 my-8 animate-scaleIn">
            <div className="flex justify-between items-center border-b border-gray-100 pb-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center font-bold">
                  <ArrowDownRight className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-extrabold text-gray-900">
                    Withdraw Payout Funds
                  </h3>
                  <p className="text-xs text-gray-500">
                    Direct transfer to verified cafe bank account
                  </p>
                </div>
              </div>
              <button
                onClick={() => setIsWithdrawModalOpen(false)}
                aria-label="Close withdraw modal"
                className="w-10 h-10 rounded-full bg-gray-100 flex items-center justify-center text-gray-600 hover:bg-gray-200 transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Available Balance Header */}
            <div className="p-3.5 bg-emerald-50 border border-emerald-200 rounded-2xl flex items-center justify-between">
              <div>
                <span className="text-xs font-bold text-emerald-800 uppercase block">Available for Withdrawal</span>
                <span className="text-xl font-black text-emerald-900">
                  ₹{walletBalance.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setWithdrawAmountInput(walletBalance.toString())}
                className="text-[11px] font-black text-emerald-700 bg-white px-2.5 py-1 rounded-lg border border-emerald-200 hover:bg-emerald-50 cursor-pointer"
              >
                Max All
              </button>
            </div>

            {withdrawError && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold">
                ⚠️ {withdrawError}
              </div>
            )}

            <form onSubmit={handleSubmitWithdrawal} className="space-y-4 text-xs">
              <div>
                <label className="font-bold text-gray-700 block mb-1">
                  Enter Amount to Withdraw (₹)
                </label>
                <div className="relative">
                  <span className="absolute left-3.5 top-1/2 -translate-y-1/2 font-black text-gray-400 text-sm">₹</span>
                  <input
                    type="number"
                    step="0.01"
                    min="100"
                    max={walletBalance}
                    value={withdrawAmountInput}
                    onChange={(e) => setWithdrawAmountInput(e.target.value)}
                    placeholder="e.g. 500"
                    className="w-full h-11 pl-8 pr-3 border border-gray-200 rounded-xl font-black text-base text-gray-900 focus:ring-2 focus:ring-emerald-500 outline-none"
                    required
                  />
                </div>

                {/* Quick amount chips */}
                <div className="flex items-center gap-1.5 mt-2 overflow-x-auto">
                  {[500, 1000, 2000].map((amt) => (
                    <button
                      key={amt}
                      type="button"
                      disabled={walletBalance < amt}
                      onClick={() => setWithdrawAmountInput(amt.toString())}
                      className="px-2.5 py-1 rounded-lg bg-gray-100 hover:bg-gray-200 disabled:opacity-40 text-gray-700 font-bold text-[11px] transition-colors cursor-pointer"
                    >
                      +₹{amt}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => setWithdrawAmountInput(walletBalance.toString())}
                    className="px-2.5 py-1 rounded-lg bg-emerald-100 hover:bg-emerald-200 text-emerald-800 font-bold text-[11px] transition-colors cursor-pointer"
                  >
                    Full Balance
                  </button>
                </div>
              </div>

              {/* Destination Bank Summary */}
              <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl space-y-1.5">
                <span className="text-xs font-bold text-slate-400 uppercase tracking-wider block">
                  Destination Account
                </span>
                <div className="flex items-center justify-between">
                  <span className="font-extrabold text-slate-900 text-xs">
                    {bankDetails.bankName} · {bankDetails.accountNumber.slice(-4).padStart(bankDetails.accountNumber.length, '•')}
                  </span>
                  <span className="text-xs font-mono font-bold text-emerald-700 bg-emerald-100/60 px-2 py-0.5 rounded">
                    {bankDetails.ifscCode}
                  </span>
                </div>
                <div className="text-[11px] text-slate-500">
                  Beneficiary: <span className="font-bold text-slate-700">{bankDetails.ownerName}</span>
                </div>
              </div>

              {/* Payout Transfer Mode */}
              <div>
                <label className="font-bold text-gray-700 block mb-1">
                  Payout Method
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setWithdrawPayoutMode('bank_transfer')}
                    className={`p-2.5 rounded-xl border text-left cursor-pointer transition-all ${
                      withdrawPayoutMode === 'bank_transfer'
                        ? 'border-emerald-600 bg-emerald-50 text-emerald-950 font-bold'
                        : 'border-gray-200 hover:bg-gray-50 text-gray-700'
                    }`}
                  >
                    <span className="text-xs font-bold block">Bank NEFT / IMPS</span>
                    <span className="text-xs text-gray-500 block">Next clearing cycle</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setWithdrawPayoutMode('upi')}
                    className={`p-2.5 rounded-xl border text-left cursor-pointer transition-all ${
                      withdrawPayoutMode === 'upi'
                        ? 'border-emerald-600 bg-emerald-50 text-emerald-950 font-bold'
                        : 'border-gray-200 hover:bg-gray-50 text-gray-700'
                    }`}
                  >
                    <span className="text-xs font-bold block">Instant UPI VPA</span>
                    <span className="text-xs text-gray-500 block">Immediate 24x7</span>
                  </button>
                </div>
              </div>

              <div className="pt-2 flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setIsWithdrawModalOpen(false)}
                  className="flex-1 py-2.5 border border-gray-200 text-gray-700 rounded-xl font-bold hover:bg-gray-50 transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingWithdrawal || walletBalance <= 0}
                  className="flex-1 py-2.5 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white rounded-xl font-black shadow-md transition-colors cursor-pointer flex items-center justify-center gap-1.5"
                >
                  {isSubmittingWithdrawal ? (
                    <span>Processing Payout...</span>
                  ) : (
                    <span>Confirm Withdrawal</span>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* PRO FEATURE LOCKED UPGRADE MODAL */}
      {showProFeatureModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs animate-fadeIn">
          <div className="bg-white rounded-3xl max-w-md w-full shadow-2xl border border-slate-200 overflow-hidden animate-scaleIn text-center p-6 space-y-4">
            <div className="w-16 h-16 rounded-2xl bg-amber-50 text-amber-600 flex items-center justify-center mx-auto shadow-xs border border-amber-200">
              <Lock className="w-8 h-8" />
            </div>

            <div>
              <span className="text-xs font-black uppercase tracking-wider bg-amber-100 text-amber-800 px-2.5 py-0.5 rounded-full">
                FoodLo Pro Feature
              </span>
              <h3 className="text-lg font-black text-slate-900 mt-2">
                Daily Sales &amp; Tax Reconciliation Export
              </h3>
              <p className="text-xs text-slate-500 mt-1.5 leading-relaxed">
                1-Click Excel / CSV sales reporting for bookkeeping and GST filing is part of the <strong>FoodLo Merchant Pro</strong> tier.
              </p>
            </div>

            <div className="bg-slate-50 rounded-2xl p-4 border border-slate-200 text-left text-xs space-y-2 text-slate-700">
              <span className="font-bold block text-slate-900">What&apos;s Included in FoodLo Pro:</span>
              <div className="flex items-center gap-2 text-[11px]">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                <span>Automated daily GST, subtotal, and net payout CSV sheets</span>
              </div>
              <div className="flex items-center gap-2 text-[11px]">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                <span>Tally / QuickBooks compatible transaction imports</span>
              </div>
              <div className="flex items-center gap-2 text-[11px]">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                <span>Priority student courier fleet dispatch</span>
              </div>
            </div>

            <p className="text-[11px] text-slate-500">
              To unlock this feature for <strong>{cafe.name}</strong>, toggle it on in Admin Dynamic Controls or contact support.
            </p>

            <div className="flex gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowProFeatureModal(false)}
                className="flex-1 py-2.5 border border-slate-200 hover:bg-slate-50 text-slate-700 font-bold text-xs rounded-xl cursor-pointer"
              >
                Close
              </button>
              <a
                href="https://wa.me/919876543210?text=Hello%20FoodLo%20Admin,%20I%20want%20to%20unlock%20Daily%20Sales%20CSV%20Export%20for%20my%20cafe."
                target="_blank"
                rel="noopener noreferrer"
                className="flex-1 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-black text-xs rounded-xl shadow-xs transition-colors flex items-center justify-center gap-1.5"
              >
                <span>Contact Admin</span>
              </a>
            </div>
          </div>
        </div>
      )}

      {/* MERCHANT CREATE CAFE OFFER MODAL (Opaque Portal above all sticky layers) */}
      {showMerchantCouponModal && typeof document !== 'undefined' && createPortal(
        <div
          className="fixed inset-0 z-[80] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-slate-950/80 animate-fadeIn"
          role="dialog"
          aria-modal="true"
          aria-label="Create Cafe Exclusive Offer"
          onKeyDown={(e) => { if (e.key === 'Escape') setShowMerchantCouponModal(false) }}
        >
          <div
            style={{ backgroundColor: '#ffffff' }}
            className="bg-white rounded-t-3xl sm:rounded-3xl sm:max-w-md w-full max-h-[90dvh] flex flex-col shadow-2xl border border-slate-200 overflow-hidden animate-slideUp sm:animate-scaleIn"
          >
            <div className="px-5 sm:px-6 py-4 border-b border-slate-100 flex items-center justify-between bg-slate-50 shrink-0">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-emerald-100 text-emerald-800 flex items-center justify-center font-bold shrink-0">
                  <Ticket className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <h3 className="font-extrabold text-slate-900 text-sm">Create Cafe Offer</h3>
                  <p className="text-xs text-slate-500 truncate">Drive orders for {cafe.name}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowMerchantCouponModal(false)}
                aria-label="Close Create Offer modal"
                className="w-10 h-10 rounded-full hover:bg-slate-200 text-slate-500 flex items-center justify-center cursor-pointer shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form
              onSubmit={handleCreateMerchantCoupon}
              style={{ backgroundColor: '#ffffff' }}
              className="flex-1 min-h-0 flex flex-col bg-white"
            >
              <div className="flex-1 min-h-0 overflow-y-auto p-5 sm:p-6 space-y-4">
              <div>
                <label className="text-xs font-bold text-slate-700 block mb-1">
                  Coupon Code (e.g. SPECIAL50, FEAST20)
                </label>
                <input
                  type="text"
                  required
                  value={newCouponCode}
                  onChange={(e) => setNewCouponCode(e.target.value.toUpperCase())}
                  placeholder="e.g. SPECIAL50"
                  className="w-full h-11 px-3 border border-slate-200 rounded-xl text-base sm:text-xs font-mono font-bold text-slate-900 placeholder:font-sans placeholder:font-normal placeholder:normal-case focus:ring-2 focus:ring-emerald-500 outline-none"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-bold text-slate-700 block mb-1">
                    Discount Type
                  </label>
                  <select
                    value={newCouponType}
                    onChange={(e) => setNewCouponType(e.target.value as 'flat' | 'percentage')}
                    className="w-full h-11 px-3 border border-slate-200 rounded-xl text-base sm:text-xs font-bold bg-white text-slate-800 focus:outline-none cursor-pointer"
                  >
                    <option value="flat">Flat ₹ (Rupees)</option>
                    <option value="percentage">% Percentage Off</option>
                  </select>
                </div>

                <div>
                  <label className="text-xs font-bold text-slate-700 block mb-1">
                    {newCouponType === 'flat' ? 'Discount (₹ INR)' : 'Discount Rate (%)'}
                  </label>
                  <input
                    type="number"
                    min="1"
                    max={newCouponType === 'flat' ? 500 : 70}
                    required
                    value={newCouponValue}
                    onChange={(e) => setNewCouponValue(Number(e.target.value))}
                    className="w-full h-11 px-3 border border-slate-200 rounded-xl text-base sm:text-xs font-bold text-slate-900 focus:ring-2 focus:ring-emerald-500 outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="text-xs font-bold text-slate-700 block mb-1">
                  Minimum Order Value (₹)
                </label>
                <input
                  type="number"
                  min="100"
                  step="50"
                  required
                  value={newCouponMinOrder}
                  onChange={(e) => setNewCouponMinOrder(Number(e.target.value))}
                  className="w-full h-11 px-3 border border-slate-200 rounded-xl text-base sm:text-xs font-bold text-slate-900 focus:ring-2 focus:ring-emerald-500 outline-none"
                />
                <span className="text-xs text-slate-500 mt-1 block">
                  Encourages customers to add more dishes to unlock the discount.
                </span>
              </div>

              {/* Day of the Week & Meal Category Targeting */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-bold text-slate-700 block mb-1">
                    Valid Days
                  </label>
                  <select
                    value={newCouponValidDays}
                    onChange={(e) => setNewCouponValidDays(e.target.value)}
                    className="w-full h-11 px-3 border border-slate-200 rounded-xl text-base sm:text-xs font-bold bg-white text-slate-800 focus:outline-none cursor-pointer"
                  >
                    <option value="All Days">All 7 Days</option>
                    <option value="Weekends">Weekends (Sat &amp; Sun)</option>
                    <option value="Weekdays">Weekdays (Mon–Fri)</option>
                    <option value="Sunday">Sundays Only</option>
                    <option value="Saturday">Saturdays Only</option>
                    <option value="Friday">Fridays Only</option>
                    <option value="Wednesday">Wednesdays Only</option>
                  </select>
                </div>

                <div>
                  <label className="text-xs font-bold text-slate-700 block mb-1">
                    Applicable Item
                  </label>
                  <select
                    value={newCouponCategory}
                    onChange={(e) => setNewCouponCategory(e.target.value)}
                    className="w-full h-11 px-3 border border-slate-200 rounded-xl text-base sm:text-xs font-bold bg-white text-slate-800 focus:outline-none cursor-pointer"
                  >
                    <option value="All">All Menu Items</option>
                    <option value="Pizza">Pizza Only</option>
                    <option value="Burger">Burger Only</option>
                    <option value="Maggi">Maggi &amp; Noodles</option>
                    <option value="Beverages">Cold Coffee &amp; Drinks</option>
                    <option value="Snacks">Snacks &amp; Fast Food</option>
                    <option value="Thali">Thali &amp; Meals</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="text-xs font-bold text-slate-700 block mb-1">
                  Offer Description
                </label>
                <input
                  type="text"
                  value={newCouponDesc}
                  onChange={(e) => setNewCouponDesc(e.target.value)}
                  placeholder={`e.g. Flat ₹${newCouponValue} OFF at ${cafe.name}`}
                  className="w-full h-11 px-3 border border-slate-200 rounded-xl text-base sm:text-xs text-slate-900 focus:ring-2 focus:ring-emerald-500 outline-none"
                />
              </div>

              {/* Educational Margin Guide Box */}
              <div className="bg-emerald-50/80 border border-emerald-200 rounded-2xl p-3 text-xs text-emerald-950 space-y-1">
                <span className="font-extrabold flex items-center gap-1 text-emerald-800">
                  💡 Zero Price Markup Guarantee
                </span>
                <p className="text-emerald-800 leading-relaxed">
                  FoodLo keeps your honest counter prices (e.g. ₹120 Pizza, ₹60 Cold Coffee). Minimum Order Value (₹{newCouponMinOrder}) encourages 2–3 items per order.
                </p>
              </div>
              </div>

              <div className="px-5 sm:px-6 py-3.5 pb-[max(1rem,env(safe-area-inset-bottom))] border-t border-slate-100 bg-white flex items-center justify-end gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setShowMerchantCouponModal(false)}
                  className="px-4 h-11 border border-slate-200 hover:bg-slate-50 text-slate-700 font-bold text-xs rounded-xl cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 h-11 bg-emerald-600 hover:bg-emerald-700 text-white font-black text-xs rounded-xl shadow-md transition-all cursor-pointer"
                >
                  Publish Offer
                </button>
              </div>
            </form>
          </div>
        </div>,
        document.body
      )}
    </div>
  )
}
