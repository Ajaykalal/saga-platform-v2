'use client'

import React, { useState, useMemo, useEffect } from 'react'
import Link from 'next/link'
import Navbar from '@/components/Navbar'
import VegBadge from '@/components/VegBadge'
import { getCategoryIcon } from '@/lib/utils/categoryIcons'
import {
  Search,
  Star,
  Clock,
  MapPin,
  ChevronRight,
  ChevronLeft,
  Plus,
  Minus,
  Megaphone,
  Store,
  Flame,
  Copy,
  Check,
  RotateCcw,
  UtensilsCrossed,
  BadgePercent,
  Zap,
  ArrowRight,
  SlidersHorizontal,
  IndianRupee,
  Phone,
} from 'lucide-react'
import { SEED_CAFES, SEED_MENU_ITEMS, CATEGORIES } from '@/lib/data/mockData'
import { useCart } from '@/lib/context/CartContext'
import {
  getStoredCafes,
  getStoredMenuItems,
  FOODLO_CAFE_EVENT,
  FOODLO_MENU_EVENT,
} from '@/lib/services/cafeService'
import {
  DEFAULT_HERO_BANNERS,
  DEFAULT_PLATFORM_CONFIG,
  fetchDynamicConfigFromSupabase,
  getDynamicConfig,
  SAGA_CONFIG_EVENT,
  type DynamicPlatformConfig,
  type HeroBannerTheme,
} from '@/lib/services/configService'
import type { Cafe, MenuItem } from '@/lib/supabase/types'

const HERO_THEME_CLASSES: Record<HeroBannerTheme, string> = {
  emerald: 'from-emerald-900 via-emerald-800 to-teal-700',
  amber: 'from-amber-800 via-orange-700 to-amber-600',
  violet: 'from-indigo-900 via-purple-800 to-violet-700',
  slate: 'from-slate-900 via-slate-800 to-emerald-900',
  rose: 'from-rose-900 via-rose-800 to-orange-700',
}

export default function Home() {
  const [searchQuery, setSearchQuery] = useState('')
  const [selectedCategory, setSelectedCategory] = useState('All')
  const [vegOnly, setVegOnly] = useState(false)
  const [fastDeliveryOnly, setFastDeliveryOnly] = useState(false)
  const [combosOnly, setCombosOnly] = useState(false)
  const [budgetOnly, setBudgetOnly] = useState(false)

  const { addItem, getItemQuantity, updateQuantity } = useCart()
  const [platformConfig, setPlatformConfig] = useState<DynamicPlatformConfig>(DEFAULT_PLATFORM_CONFIG)
  const [heroIndex, setHeroIndex] = useState(0)
  const [copiedPromo, setCopiedPromo] = useState<string | null>(null)

  // Dynamic Cafes & Menu Items state (SSR-safe initializers, hydrated on mount)
  const [cafes, setCafes] = useState<Cafe[]>(SEED_CAFES)
  const [menuItems, setMenuItems] = useState<MenuItem[]>(SEED_MENU_ITEMS)

  // Hydrate & listen to cafe and menu item status updates in real-time
  useEffect(() => {
    const handleSync = () => {
      setCafes(getStoredCafes())
      setMenuItems(getStoredMenuItems())
    }
    handleSync()

    window.addEventListener(FOODLO_CAFE_EVENT, handleSync)
    window.addEventListener(FOODLO_MENU_EVENT, handleSync)
    window.addEventListener('storage', handleSync)

    return () => {
      window.removeEventListener(FOODLO_CAFE_EVENT, handleSync)
      window.removeEventListener(FOODLO_MENU_EVENT, handleSync)
      window.removeEventListener('storage', handleSync)
    }
  }, [])

  useEffect(() => {
    const handleConfig = () => setPlatformConfig(getDynamicConfig())
    handleConfig()
    fetchDynamicConfigFromSupabase()

    window.addEventListener(SAGA_CONFIG_EVENT, handleConfig)
    window.addEventListener('storage', handleConfig)
    return () => {
      window.removeEventListener(SAGA_CONFIG_EVENT, handleConfig)
      window.removeEventListener('storage', handleConfig)
    }
  }, [])

  const activeHeroBanners = useMemo(() => {
    const configured = (platformConfig.heroBanners || []).filter((b) => b.enabled)
    return configured.length > 0 ? configured : [DEFAULT_HERO_BANNERS[0]]
  }, [platformConfig.heroBanners])

  useEffect(() => {
    if (heroIndex >= activeHeroBanners.length) {
      setHeroIndex(0)
    }
  }, [activeHeroBanners.length, heroIndex])

  useEffect(() => {
    if (activeHeroBanners.length <= 1) return
    const timer = setInterval(() => {
      setHeroIndex((prev) => (prev + 1) % activeHeroBanners.length)
    }, 6500)
    return () => clearInterval(timer)
  }, [activeHeroBanners.length])

  const currentHero = activeHeroBanners[heroIndex] || activeHeroBanners[0]
  const heroThemeClass = HERO_THEME_CLASSES[currentHero.theme] || HERO_THEME_CLASSES.emerald

  const handleCopyHeroPromo = (code: string) => {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      navigator.clipboard.writeText(code).catch(() => {})
    }
    setCopiedPromo(code)
    setTimeout(() => setCopiedPromo(null), 2000)
  }

  const hasActiveFilter =
    searchQuery.trim().length > 0 ||
    selectedCategory !== 'All' ||
    vegOnly ||
    fastDeliveryOnly ||
    combosOnly ||
    budgetOnly

  // Filter menu items by search, category, veg toggle & differentiating delivery/price/combo pills
  const filteredMenuItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    return menuItems.filter((item) => {
      const parentCafe = cafes.find((c) => c.id === item.cafe_id)
      const matchesCategory =
        selectedCategory === 'All' || item.category.toLowerCase() === selectedCategory.toLowerCase()
      const matchesVeg = !vegOnly || item.is_veg
      const matchesFast = !fastDeliveryOnly || (parentCafe ? parentCafe.delivery_time_min <= 15 : true)
      const matchesCombo =
        !combosOnly ||
        item.category.toLowerCase() === 'combos' ||
        item.category.toLowerCase() === 'thali' ||
        item.name.toLowerCase().includes('combo') ||
        item.name.toLowerCase().includes('meal')
      const matchesBudget = !budgetOnly || item.price_inr <= 150
      const matchesSearch =
        !q ||
        item.name.toLowerCase().includes(q) ||
        (item.description || '').toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q) ||
        (parentCafe?.name || '').toLowerCase().includes(q)
      return (
        matchesCategory &&
        matchesVeg &&
        matchesFast &&
        matchesCombo &&
        matchesBudget &&
        matchesSearch
      )
    })
  }, [menuItems, cafes, selectedCategory, vegOnly, fastDeliveryOnly, combosOnly, budgetOnly, searchQuery])

  // Filter cafes by search query + category + veg + quick filter pills
  const filteredCafes = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    return cafes.filter((cafe) => {
      const cafeDishes = menuItems.filter((item) => item.cafe_id === cafe.id)
      const matchesCategory =
        selectedCategory === 'All' ||
        cafeDishes.some((item) => item.category.toLowerCase() === selectedCategory.toLowerCase())
      const matchesVeg = !vegOnly || cafeDishes.some((item) => item.is_veg)
      const matchesFast = !fastDeliveryOnly || cafe.delivery_time_min <= 15
      const matchesCombo =
        !combosOnly ||
        cafeDishes.some(
          (item) =>
            item.category.toLowerCase() === 'combos' ||
            item.category.toLowerCase() === 'thali' ||
            item.name.toLowerCase().includes('combo')
        )
      const matchesBudget = !budgetOnly || cafeDishes.some((item) => item.price_inr <= 150)
      const matchesSearch =
        !q ||
        cafe.name.toLowerCase().includes(q) ||
        cafe.tagline?.toLowerCase().includes(q) ||
        cafe.address.toLowerCase().includes(q) ||
        cafeDishes.some((item) => item.name.toLowerCase().includes(q))
      return (
        matchesCategory &&
        matchesVeg &&
        matchesFast &&
        matchesCombo &&
        matchesBudget &&
        matchesSearch
      )
    })
  }, [cafes, menuItems, searchQuery, selectedCategory, vegOnly, fastDeliveryOnly, combosOnly, budgetOnly])

  // Best Sellers (only shown cleanly on unfiltered Home or filtered matching set)
  const bestSellers = useMemo(() => {
    const base = hasActiveFilter ? filteredMenuItems : menuItems
    return base.filter((item) => item.tags.includes('Bestseller')).slice(0, 4)
  }, [menuItems, filteredMenuItems, hasActiveFilter])

  const handleAddItemFromHome = (item: MenuItem) => {
    const cafe = cafes.find((c) => c.id === item.cafe_id) || cafes[0]
    addItem(item, { id: cafe.id, name: cafe.name, slug: cafe.slug })
  }

  const resetFilters = () => {
    setSearchQuery('')
    setSelectedCategory('All')
    setVegOnly(false)
    setFastDeliveryOnly(false)
    setCombosOnly(false)
    setBudgetOnly(false)
  }

  const renderDishesSection = () => (
    <section className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <h2 className="text-lg sm:text-xl font-bold text-gray-900 truncate">
            {selectedCategory !== 'All'
              ? `${selectedCategory} Dishes`
              : searchQuery.trim()
              ? `Matching Dishes`
              : 'Popular Dishes Near You'}
          </h2>
          {hasActiveFilter && (
            <button
              type="button"
              onClick={resetFilters}
              className="text-xs font-bold text-emerald-700 hover:text-emerald-800 underline cursor-pointer shrink-0 min-h-[40px] px-2 flex items-center"
            >
              Reset
            </button>
          )}
        </div>
        <span className="text-xs font-semibold text-gray-500 whitespace-nowrap shrink-0">
          {filteredMenuItems.length} {filteredMenuItems.length === 1 ? 'item' : 'items'}
        </span>
      </div>

      {filteredMenuItems.length === 0 ? (
        <div className="bg-white rounded-2xl p-8 text-center border border-gray-200 space-y-3">
          <UtensilsCrossed className="w-8 h-8 text-gray-400 mx-auto" />
          <p className="text-sm font-bold text-gray-900">
            No dishes found{searchQuery.trim() ? ` for "${searchQuery.trim()}"` : ''}
          </p>
          <p className="text-xs text-gray-500 max-w-sm mx-auto">
            Try another dish name, clear category selection, or explore the full menu.
          </p>
          <div className="flex flex-wrap justify-center gap-2.5 pt-1">
            <button
              type="button"
              onClick={resetFilters}
              className="min-h-[44px] px-5 py-2 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset Filters</span>
            </button>
            <Link
              href="/menu"
              className="min-h-[44px] px-5 py-2 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold inline-flex items-center"
            >
              Open Full Menu
            </Link>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          {filteredMenuItems.map((item) => {
            const qty = getItemQuantity(item.id)
            const cafe = cafes.find((c) => c.id === item.cafe_id) || cafes[0]
            const isStoreClosed = !cafe.is_open
            const isOutOfStock = item.is_available === false

            return (
              <div
                key={item.id}
                className="bg-white rounded-2xl p-3 border border-gray-200/70 shadow-xs flex gap-3.5 items-center hover:border-emerald-200 transition-all"
              >
                <div className="relative w-22 h-22 rounded-xl overflow-hidden flex-shrink-0 bg-gray-100">
                  <img
                    src={item.image_url}
                    alt={item.name}
                    className={`w-full h-full object-cover ${isStoreClosed || isOutOfStock ? 'grayscale-[40%]' : ''}`}
                  />
                  <div className="absolute top-1.5 left-1.5 shadow-2xs">
                    <VegBadge isVeg={item.is_veg} />
                  </div>
                </div>

                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-1">
                    <h4 className="text-sm font-bold text-gray-900 truncate">{item.name}</h4>
                    <span className="text-sm font-extrabold text-emerald-700 whitespace-nowrap">
                      ₹{item.price_inr}
                    </span>
                  </div>

                  <p className="text-xs text-gray-500 line-clamp-1 mt-0.5">
                    {item.description}
                  </p>

                  <div className="flex items-center justify-between gap-2 mt-2.5">
                    <Link
                      href={`/cafe/${cafe.slug}`}
                      className="text-xs text-gray-600 hover:text-emerald-700 truncate flex-1 min-w-0 font-medium"
                    >
                      {cafe.name}
                    </Link>

                    {isStoreClosed ? (
                      <span className="px-3 py-2 bg-gray-100 text-gray-500 rounded-xl text-xs font-bold border border-gray-200 shrink-0">
                        Closed
                      </span>
                    ) : isOutOfStock ? (
                      <span className="px-3 py-2 bg-rose-50 text-rose-600 rounded-xl text-xs font-bold border border-rose-200 shrink-0">
                        Out Of Stock
                      </span>
                    ) : qty === 0 ? (
                      <button
                        type="button"
                        onClick={() => handleAddItemFromHome(item)}
                        className="min-h-[42px] px-4 py-2 bg-white hover:bg-emerald-600 text-emerald-700 hover:text-white border border-emerald-600 rounded-xl text-xs font-black tracking-wide transition-all tap-feedback cursor-pointer shrink-0 shadow-2xs"
                      >
                        + ADD
                      </button>
                    ) : (
                      <div className="flex items-center bg-emerald-600 text-white rounded-xl px-1 py-0.5 min-h-[42px] shrink-0 shadow-xs">
                        <button
                          type="button"
                          onClick={() => updateQuantity(item.id, -1)}
                          className="w-9 h-9 flex items-center justify-center font-bold text-sm cursor-pointer rounded-lg hover:bg-emerald-700"
                          aria-label={`Decrease quantity of ${item.name}`}
                        >
                          <Minus className="w-3.5 h-3.5" />
                        </button>
                        <span className="px-2 text-xs font-extrabold">{qty}</span>
                        <button
                          type="button"
                          onClick={() => updateQuantity(item.id, 1)}
                          className="w-9 h-9 flex items-center justify-center font-bold text-sm cursor-pointer rounded-lg hover:bg-emerald-700"
                          aria-label={`Increase quantity of ${item.name}`}
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      )}
    </section>
  )

  const renderCafesSection = () => (
    <section className="space-y-4">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h2 className="text-lg sm:text-xl font-bold text-gray-900">
            Restaurants &amp; Cafes in Sagwara
          </h2>
          <p className="text-xs text-gray-500">
            Same menu price as dine-in • Live kitchen status
          </p>
        </div>
        <span className="text-xs font-bold text-emerald-700 bg-emerald-50 px-3 py-1 rounded-full whitespace-nowrap shrink-0">
          {filteredCafes.length} {filteredCafes.length === 1 ? 'Place' : 'Places'}
        </span>
      </div>

      {filteredCafes.length === 0 ? (
        <div className="bg-white rounded-2xl p-6 text-center border border-gray-200 space-y-2">
          <p className="text-sm font-bold text-gray-800">
            No cafes matched your active filters
          </p>
          <button
            type="button"
            onClick={resetFilters}
            className="text-xs font-bold text-emerald-700 underline cursor-pointer"
          >
            Clear filters to view all Sagwara cafes
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredCafes.map((cafe) => (
            <Link
              key={cafe.id}
              href={`/cafe/${cafe.slug}`}
              className="group bg-white rounded-2xl overflow-hidden border border-gray-200/80 shadow-xs hover:shadow-md hover:border-emerald-300 transition-all tap-feedback flex flex-col justify-between"
            >
              {/* Banner image */}
              <div className="relative h-40 w-full overflow-hidden bg-gray-100">
                <img
                  src={cafe.banner_url || ''}
                  alt={cafe.name}
                  className={`w-full h-full object-cover group-hover:scale-103 transition-transform duration-500 ${
                    !cafe.is_open ? 'grayscale-[45%]' : ''
                  }`}
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/65 via-transparent to-transparent" />

                {/* Swiggy/Zomato Offer Strip on Bottom Left */}
                <div className="absolute bottom-2.5 left-3 right-24 flex items-center gap-1.5 text-white text-xs font-extrabold truncate drop-shadow-xs">
                  <BadgePercent className="w-4 h-4 text-amber-300 shrink-0" />
                  <span className="truncate">₹50 OFF • Use FOODLO50</span>
                </div>

                {/* Open/Closed Pill */}
                <div className="absolute top-3 left-3 flex items-center gap-1.5">
                  <span
                    className={`px-2.5 py-1 rounded-full text-xs font-bold backdrop-blur-md flex items-center gap-1.5 ${
                      cafe.is_open
                        ? 'bg-white/95 text-emerald-700 shadow-xs'
                        : 'bg-rose-950/85 text-rose-200 border border-rose-500/30'
                    }`}
                  >
                    <span
                      className={`w-1.5 h-1.5 rounded-full ${
                        cafe.is_open ? 'bg-emerald-500 animate-pulse' : 'bg-rose-500'
                      }`}
                    />
                    {cafe.is_open ? 'Open Now' : 'Closed'}
                  </span>
                </div>

                {/* Zomato-style Emerald Rating Pill */}
                <div className="absolute top-3 right-3 bg-emerald-700 text-white px-2.5 py-1 rounded-lg text-xs font-black flex items-center gap-1 shadow-xs">
                  <span>{cafe.rating.toFixed(1)}</span>
                  <Star className="w-3 h-3 fill-white text-white" />
                </div>

                {/* Delivery time pill */}
                <div className="absolute bottom-2.5 right-3 bg-white/95 backdrop-blur-md text-slate-900 text-xs font-bold px-2.5 py-1 rounded-lg flex items-center gap-1 shadow-xs">
                  <Clock className="w-3 h-3 text-emerald-600" />
                  <span>{cafe.delivery_time_min}m</span>
                </div>
              </div>

              {/* Cafe Meta */}
              <div className="p-4 flex-1 flex flex-col justify-between">
                <div>
                  <h3 className="text-base font-extrabold text-gray-900 group-hover:text-emerald-700 transition-colors">
                    {cafe.name}
                  </h3>
                  <p className="text-xs text-gray-500 line-clamp-1 mt-0.5">{cafe.tagline}</p>
                  <p className="text-xs text-gray-500 flex items-center gap-1 mt-1 truncate">
                    <MapPin className="w-3.5 h-3.5 text-emerald-500 flex-shrink-0" />
                    {cafe.address}
                  </p>
                </div>

                <div className="mt-3 pt-3 border-t border-gray-100 flex items-center justify-between">
                  <span className="text-xs font-semibold text-gray-500">
                    Min ₹{platformConfig.minOrderAmountInr || cafe.min_order_amount_inr || 200} • {cafe.rating_count}+ ratings
                  </span>
                  <span className="text-xs font-bold text-emerald-600 flex items-center gap-1 group-hover:translate-x-0.5 transition-transform">
                    Menu
                    <ChevronRight className="w-3.5 h-3.5" />
                  </span>
                </div>
              </div>
            </Link>
          ))}
        </div>
      )}
    </section>
  )

  return (
    <div className="min-h-screen bg-[#F9FAFB]">
      {/* Top Navbar */}
      <Navbar />

      <main className="w-full max-w-4xl mx-auto px-4 sm:px-6 pt-4 sm:pt-6 pb-48 md:pb-16 space-y-5 overflow-x-clip">
        {/* Dynamic Admin Announcement Banner */}
        {platformConfig.announcementBanner?.enabled && (
          <div
            className={`p-3 rounded-2xl flex items-center justify-between gap-3 shadow-xs border transition-all animate-fadeIn ${
              platformConfig.announcementBanner.type === 'alert'
                ? 'bg-rose-50 text-rose-900 border-rose-200'
                : platformConfig.announcementBanner.type === 'warning'
                ? 'bg-amber-50 text-amber-900 border-amber-200'
                : platformConfig.announcementBanner.type === 'celebration'
                ? 'bg-emerald-50 text-emerald-900 border-emerald-200'
                : 'bg-blue-50 text-blue-900 border-blue-200'
            }`}
          >
            <div className="flex items-center gap-2 min-w-0">
              <Megaphone className="w-4 h-4 shrink-0 text-current" />
              <span className="text-xs sm:text-sm font-bold leading-snug">
                {platformConfig.announcementBanner.message}
              </span>
            </div>
            <span className="text-xs font-black uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-black/5 whitespace-nowrap shrink-0">
              Live
            </span>
          </div>
        )}

        {/* Fixed-Height Swiggy/Zomato-Style Dynamic Feature Banner Carousel */}
        <section
          aria-label="Featured Offers & Announcements"
          className={`relative h-[168px] sm:h-[196px] overflow-hidden rounded-2xl sm:rounded-3xl bg-gradient-to-r ${heroThemeClass} text-white px-4 py-4 sm:p-6 shadow-md flex flex-col justify-between transition-all`}
        >
          {currentHero.imageUrl && (
            <>
              <img
                src={currentHero.imageUrl}
                alt={currentHero.title}
                className="absolute inset-0 w-full h-full object-cover opacity-25 pointer-events-none"
              />
              <div className="absolute inset-0 bg-gradient-to-r from-black/65 via-black/40 to-transparent pointer-events-none" />
            </>
          )}
          <div className="absolute top-0 right-0 w-64 h-64 bg-white/5 rounded-full blur-2xl transform translate-x-16 -translate-y-16 pointer-events-none" />

          {/* Top Row: Compact Badge + Optional Promo Chip */}
          <div className="relative z-10 flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-white/15 backdrop-blur-md text-emerald-50 text-xs font-bold rounded-full border border-white/15 whitespace-nowrap truncate max-w-[60%]">
              {currentHero.promoCode ? (
                <BadgePercent className="w-3.5 h-3.5 text-amber-300 shrink-0" />
              ) : (
                <Store className="w-3.5 h-3.5 text-emerald-200 shrink-0" />
              )}
              <span className="truncate">{currentHero.badge}</span>
            </span>

            {currentHero.promoCode && (
              <button
                type="button"
                onClick={() => handleCopyHeroPromo(currentHero.promoCode!)}
                className="min-h-[36px] px-3 py-1 rounded-xl bg-white/20 hover:bg-white/30 border border-white/25 text-white text-xs font-mono font-bold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0 transition-colors"
              >
                {copiedPromo === currentHero.promoCode ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-300" />
                    <span>Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    <span>{currentHero.promoCode}</span>
                  </>
                )}
              </button>
            )}
          </div>

          {/* Middle Row: Tight Fixed-Space Headline & Concise Subtitle */}
          <div className="relative z-10 max-w-xl space-y-0.5 my-auto py-1">
            <h1 className="text-base sm:text-2xl font-bold tracking-tight leading-snug line-clamp-2">
              {currentHero.title}
            </h1>
            <p className="text-white/90 text-xs sm:text-sm font-normal line-clamp-1">
              {currentHero.subtitle}
            </p>
          </div>

          {/* Bottom Row: Compact CTA + Accessible 40px Pagination Dots */}
          <div className="relative z-10 flex items-center justify-between gap-3">
            <Link
              href={currentHero.ctaHref || '/menu'}
              className="min-h-[40px] px-4 py-2 rounded-xl bg-white text-slate-900 hover:bg-emerald-50 text-xs font-bold inline-flex items-center gap-1.5 shadow-sm transition-colors whitespace-nowrap shrink-0"
            >
              <span>{currentHero.ctaLabel || 'Order Now'}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>

            {activeHeroBanners.length > 1 && (
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() =>
                    setHeroIndex(
                      (prev) => (prev - 1 + activeHeroBanners.length) % activeHeroBanners.length
                    )
                  }
                  aria-label="Previous banner"
                  className="hidden sm:flex w-9 h-9 rounded-full bg-white/15 hover:bg-white/25 items-center justify-center text-white cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <div className="flex items-center">
                  {activeHeroBanners.map((b, idx) => (
                    <button
                      key={b.id}
                      type="button"
                      onClick={() => setHeroIndex(idx)}
                      aria-label={`Show banner ${idx + 1}: ${b.title}`}
                      className="min-w-[36px] min-h-[40px] flex items-center justify-center cursor-pointer"
                    >
                      <span
                        className={`h-2 rounded-full transition-all block ${
                          idx === heroIndex ? 'w-5 bg-white' : 'w-2 bg-white/45'
                        }`}
                      />
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => setHeroIndex((prev) => (prev + 1) % activeHeroBanners.length)}
                  aria-label="Next banner"
                  className="hidden sm:flex w-9 h-9 rounded-full bg-white/15 hover:bg-white/25 items-center justify-center text-white cursor-pointer"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            )}
          </div>
        </section>

        {/* Search Bar + Pure Veg Quick Toggle */}
        <section className="space-y-2.5">
          <div className="flex items-center gap-2">
            <div className="relative flex-1 group">
              <Search className="w-5 h-5 absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400 group-focus-within:text-emerald-600 transition-colors" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search dishes..."
                className="w-full h-12 pl-10 pr-14 bg-white border border-gray-200/90 rounded-2xl text-base sm:text-sm font-medium text-gray-900 placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 shadow-xs transition-all"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-bold text-gray-500 hover:text-gray-800 cursor-pointer min-h-[40px] px-2"
                >
                  Clear
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={() => setVegOnly(!vegOnly)}
              aria-pressed={vegOnly}
              className={`h-12 px-3.5 rounded-2xl border text-xs font-bold flex items-center gap-1.5 transition-all tap-feedback cursor-pointer whitespace-nowrap shrink-0 shadow-xs ${
                vegOnly
                  ? 'bg-emerald-50 border-emerald-600 text-emerald-800'
                  : 'bg-white border-gray-200/90 text-gray-700 hover:border-emerald-400'
              }`}
            >
              <VegBadge isVeg={true} />
              <span>Veg Only</span>
            </button>
          </div>

          {/* Swiggy / Zomato Quick Sort & Filter Chips */}
          <div className="flex items-center gap-2 overflow-x-auto hide-scrollbar pb-0.5">
            <span className="text-xs font-bold text-gray-500 flex items-center gap-1 shrink-0">
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span>Filters:</span>
            </span>
            <button
              type="button"
              onClick={() => setFastDeliveryOnly(!fastDeliveryOnly)}
              aria-pressed={fastDeliveryOnly}
              className={`px-3 py-2 min-h-[40px] rounded-xl border text-xs font-bold flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                fastDeliveryOnly
                  ? 'bg-slate-900 text-white border-slate-900'
                  : 'bg-white text-gray-700 border-gray-200 hover:border-emerald-400'
              }`}
            >
              <Zap className="w-3.5 h-3.5 text-amber-500" />
              <span>Under 15 mins</span>
            </button>
            <button
              type="button"
              onClick={() => setBudgetOnly(!budgetOnly)}
              aria-pressed={budgetOnly}
              className={`px-3 py-2 min-h-[40px] rounded-xl border text-xs font-bold flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                budgetOnly
                  ? 'bg-slate-900 text-white border-slate-900'
                  : 'bg-white text-gray-700 border-gray-200 hover:border-emerald-400'
              }`}
            >
              <IndianRupee className="w-3.5 h-3.5 text-emerald-600" />
              <span>Under ₹150</span>
            </button>
            <button
              type="button"
              onClick={() => setCombosOnly(!combosOnly)}
              aria-pressed={combosOnly}
              className={`px-3 py-2 min-h-[40px] rounded-xl border text-xs font-bold flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                combosOnly
                  ? 'bg-slate-900 text-white border-slate-900'
                  : 'bg-white text-gray-700 border-gray-200 hover:border-emerald-400'
              }`}
            >
              <Flame className="w-3.5 h-3.5 text-orange-500" />
              <span>Combos &amp; Thalis</span>
            </button>
          </div>
        </section>

        {/* Category Horizontal Chips with Crisp Food Icons */}
        <section className="relative w-full max-w-full overflow-hidden py-0.5">
          <div className="flex gap-2 overflow-x-auto hide-scrollbar scroll-smooth px-1 pr-6 sm:pr-1 w-full">
            {CATEGORIES.map((cat) => {
              const isActive = selectedCategory.toLowerCase() === cat.toLowerCase()
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setSelectedCategory(cat)}
                  className={`px-3.5 py-2 min-h-[42px] rounded-full text-xs font-bold flex items-center gap-1.5 transition-all tap-feedback cursor-pointer shrink-0 ${
                    isActive
                      ? 'bg-emerald-600 text-white shadow-xs'
                      : 'bg-white border border-gray-200 text-gray-700 hover:border-emerald-400 hover:text-emerald-700'
                  }`}
                >
                  {getCategoryIcon(cat, `w-3.5 h-3.5 ${isActive ? 'text-white' : 'text-emerald-600'}`)}
                  <span>{cat}</span>
                </button>
              )
            })}
          </div>
          <div className="pointer-events-none absolute right-0 top-0 bottom-0 w-8 bg-gradient-to-l from-[#F9FAFB] to-transparent sm:hidden" />
        </section>

        {/* Promote Matching Dishes FIRST when searching or filtering, and keep matching Cafes visible */}
        {hasActiveFilter ? (
          <>
            {renderDishesSection()}
            {renderCafesSection()}
          </>
        ) : (
          <>
            {renderCafesSection()}

            {/* Best Sellers (Horizontal Scroll on Mobile, Clean 4-Col Grid on Desktop) */}
            {bestSellers.length > 0 && (
              <section className="space-y-3 w-full max-w-full overflow-hidden">
                <div className="flex justify-between items-center">
                  <div className="flex items-center gap-2">
                    <div className="w-6 h-6 rounded-md bg-amber-100 text-amber-700 flex items-center justify-center">
                      <Flame className="w-4 h-4" />
                    </div>
                    <h2 className="text-lg font-bold text-gray-900">Best Sellers</h2>
                  </div>
                  <Link href="/menu" className="text-xs font-bold text-emerald-700 hover:underline flex items-center gap-1 min-h-[40px] px-2">
                    <span>Full Menu</span>
                    <ChevronRight className="w-3.5 h-3.5" />
                  </Link>
                </div>

                <div className="flex gap-4 overflow-x-auto hide-scrollbar w-full py-1 lg:grid lg:grid-cols-4 lg:overflow-visible">
                  {bestSellers.map((item) => {
                    const qty = getItemQuantity(item.id)
                    const parentCafe = cafes.find((c) => c.id === item.cafe_id) || cafes[0]
                    const isStoreClosed = !parentCafe.is_open
                    const isOutOfStock = item.is_available === false

                    return (
                      <div
                        key={item.id}
                        className="w-[240px] sm:w-[250px] lg:w-full min-w-0 bg-white rounded-2xl overflow-hidden border border-gray-200/80 shadow-xs flex-shrink-0 flex flex-col justify-between"
                      >
                        <div className="h-38 w-full relative bg-gray-100 overflow-hidden">
                          <img
                            src={item.image_url}
                            alt={item.name}
                            className="w-full h-full object-cover"
                          />
                          <div className="absolute top-2.5 right-2.5 shadow-xs">
                            <VegBadge isVeg={item.is_veg} />
                          </div>
                        </div>

                        <div className="p-3.5 flex-1 flex flex-col justify-between">
                          <div>
                            <div className="flex justify-between items-start gap-1">
                              <h3 className="text-sm font-bold text-gray-900 leading-snug line-clamp-1">
                                {item.name}
                              </h3>
                              <span className="text-sm font-extrabold text-emerald-700 whitespace-nowrap">
                                ₹{item.price_inr}
                              </span>
                            </div>
                            <p className="text-xs font-medium text-emerald-700 truncate mt-0.5">
                              {parentCafe.name}
                            </p>
                            <p className="text-xs text-gray-500 line-clamp-1 mt-0.5">
                              {item.description}
                            </p>
                          </div>

                          <div className="mt-3">
                            {isStoreClosed ? (
                              <button
                                disabled
                                className="w-full min-h-[42px] py-2 bg-gray-100 text-gray-500 rounded-xl text-xs font-bold cursor-not-allowed border border-gray-200"
                              >
                                Store Closed
                              </button>
                            ) : isOutOfStock ? (
                              <span className="w-full min-h-[42px] py-2 bg-rose-50 text-rose-600 border border-rose-200 rounded-xl text-xs font-bold flex items-center justify-center">
                                Out Of Stock
                              </span>
                            ) : qty === 0 ? (
                              <button
                                type="button"
                                onClick={() => handleAddItemFromHome(item)}
                                className="w-full min-h-[42px] py-2 bg-white hover:bg-emerald-600 text-emerald-700 hover:text-white border border-emerald-600 rounded-xl text-xs font-black tracking-wide transition-colors tap-feedback flex items-center justify-center gap-1 shadow-2xs cursor-pointer"
                              >
                                <Plus className="w-3.5 h-3.5" />
                                ADD TO CART
                              </button>
                            ) : (
                              <div className="flex items-center justify-between bg-emerald-600 text-white rounded-xl px-1.5 py-0.5 min-h-[42px]">
                                <button
                                  type="button"
                                  onClick={() => updateQuantity(item.id, -1)}
                                  className="w-9 h-9 flex items-center justify-center font-bold text-sm cursor-pointer rounded-lg hover:bg-emerald-700"
                                  aria-label={`Decrease quantity of ${item.name}`}
                                >
                                  <Minus className="w-3.5 h-3.5" />
                                </button>
                                <span className="text-xs font-extrabold">{qty} added</span>
                                <button
                                  type="button"
                                  onClick={() => updateQuantity(item.id, 1)}
                                  className="w-9 h-9 flex items-center justify-center font-bold text-sm cursor-pointer rounded-lg hover:bg-emerald-700"
                                  aria-label={`Increase quantity of ${item.name}`}
                                >
                                  <Plus className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            )}
                          </div>
                        </div>
                      </div>
                    )
                  })}
                </div>
              </section>
            )}

            {/* Curated CTA to Full Menu instead of dumping 33 duplicate rows on Home */}
            <section className="bg-white rounded-2xl p-4 sm:p-5 border border-emerald-100 shadow-xs flex items-center justify-between gap-3">
              <div className="min-w-0">
                <h2 className="text-sm sm:text-base font-bold text-gray-900">
                  Craving something specific?
                </h2>
                <p className="text-xs text-gray-500 mt-0.5">
                  Browse all {menuItems.length} fresh dishes with price sort &amp; kitchen filters.
                </p>
              </div>
              <Link
                href="/menu"
                className="min-h-[44px] px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 shadow-xs"
              >
                <span>Browse All</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </section>
          </>
        )}

        {/* Storefront Footer */}
        <footer className="pt-4 border-t border-gray-200/80 text-xs text-gray-500 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <span className="font-bold text-gray-800">FoodLo Sagwara</span> • Same dine-in prices
            </div>
            <a
              href={`tel:${platformConfig.supportPhone}`}
              className="inline-flex items-center gap-1 font-semibold text-emerald-700 hover:underline min-h-[36px]"
            >
              <Phone className="w-3.5 h-3.5" />
              <span>{platformConfig.supportPhone}</span>
            </a>
          </div>
          <div className="flex flex-wrap items-center gap-4 font-semibold text-gray-600">
            <Link href="/menu" className="hover:text-emerald-700 py-1">
              Full Menu
            </Link>
            <Link href="/orders" className="hover:text-emerald-700 py-1">
              Track Order
            </Link>
            <Link href="/profile" className="hover:text-emerald-700 py-1">
              Account
            </Link>
            <Link href="/login" className="hover:text-emerald-700 py-1">
              Partner Login
            </Link>
          </div>
        </footer>
      </main>
    </div>
  )
}
