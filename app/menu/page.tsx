'use client'

import React, { useState, useMemo, useEffect } from 'react'
import Link from 'next/link'
import Navbar from '@/components/Navbar'
import VegBadge from '@/components/VegBadge'
import { getCategoryIcon } from '@/lib/utils/categoryIcons'
import {
  Search,
  Plus,
  Minus,
  Store,
  RotateCcw,
  UtensilsCrossed,
} from 'lucide-react'
import { CATEGORIES, SEED_CAFES, SEED_MENU_ITEMS } from '@/lib/data/mockData'
import { useCart } from '@/lib/context/CartContext'
import {
  getStoredCafes,
  getStoredMenuItems,
  FOODLO_CAFE_EVENT,
  FOODLO_MENU_EVENT,
} from '@/lib/services/cafeService'
import type { Cafe, MenuItem } from '@/lib/supabase/types'

export default function MenuExplorerPage() {
  const { addItem, updateQuantity, getItemQuantity } = useCart()
  const [cafes, setCafes] = useState<Cafe[]>(SEED_CAFES)
  const [menuItems, setMenuItems] = useState<MenuItem[]>(SEED_MENU_ITEMS)

  const [searchQuery, setSearchQuery] = useState('')
  const [selectedCategory, setSelectedCategory] = useState('All')
  const [selectedCafeId, setSelectedCafeId] = useState<string>('all')
  const [vegOnly, setVegOnly] = useState(false)
  const [sortBy, setSortBy] = useState<'recommended' | 'price_asc' | 'price_desc'>('recommended')

  useEffect(() => {
    const sync = () => {
      setCafes(getStoredCafes())
      setMenuItems(getStoredMenuItems())
    }
    sync()
    window.addEventListener(FOODLO_CAFE_EVENT, sync)
    window.addEventListener(FOODLO_MENU_EVENT, sync)
    window.addEventListener('storage', sync)
    return () => {
      window.removeEventListener(FOODLO_CAFE_EVENT, sync)
      window.removeEventListener(FOODLO_MENU_EVENT, sync)
      window.removeEventListener('storage', sync)
    }
  }, [])

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    const filtered = menuItems.filter((item) => {
      const parentCafe = cafes.find((c) => c.id === item.cafe_id)
      const matchesCat =
        selectedCategory === 'All' ||
        item.category.toLowerCase() === selectedCategory.toLowerCase()
      const matchesCafe = selectedCafeId === 'all' || item.cafe_id === selectedCafeId
      const matchesVeg = !vegOnly || item.is_veg
      const matchesSearch =
        !q ||
        item.name.toLowerCase().includes(q) ||
        (item.description || '').toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q) ||
        (parentCafe?.name || '').toLowerCase().includes(q)

      return matchesCat && matchesCafe && matchesVeg && matchesSearch
    })
    if (sortBy === 'price_asc') {
      return [...filtered].sort((a, b) => a.price_inr - b.price_inr)
    }
    if (sortBy === 'price_desc') {
      return [...filtered].sort((a, b) => b.price_inr - a.price_inr)
    }
    return filtered
  }, [menuItems, cafes, selectedCategory, selectedCafeId, vegOnly, searchQuery, sortBy])

  const resetFilters = () => {
    setSearchQuery('')
    setSelectedCategory('All')
    setSelectedCafeId('all')
    setVegOnly(false)
    setSortBy('recommended')
  }

  return (
    <div className="min-h-screen bg-[#F9FAFB] pb-48 md:pb-16 overflow-x-clip">
      <Navbar />

      <main className="w-full max-w-4xl mx-auto px-4 sm:px-6 pt-4 sm:pt-6 space-y-4 overflow-x-clip">
        {/* Sticky Dish Search + Veg Only + Category & Cafe Filters FIRST */}
        <section className="sticky top-14 sm:top-16 z-30 bg-[#F9FAFB]/95 backdrop-blur-md pt-1 pb-3 w-full max-w-full space-y-3 border-b border-gray-200/60">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h1 className="text-xl sm:text-2xl font-black text-gray-900 tracking-tight flex items-center gap-2">
                <UtensilsCrossed className="w-5 h-5 text-emerald-600" />
                <span>Explore Menu</span>
              </h1>
              <p className="text-xs text-gray-500">
                Search dishes directly across all Sagwara kitchens
              </p>
            </div>
            <span className="text-xs font-bold text-emerald-800 bg-emerald-50 border border-emerald-200 px-3 py-1 rounded-full whitespace-nowrap">
              {filteredItems.length} {filteredItems.length === 1 ? 'dish' : 'dishes'}
            </span>
          </div>

          {/* Search Bar + Pure Veg Toggle */}
          <div className="flex items-center gap-2">
            <div className="relative flex-1">
              <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search dishes or cafes..."
                className="w-full h-11 pl-10 pr-14 bg-white border border-gray-200 rounded-xl text-base sm:text-sm font-medium text-gray-900 placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 shadow-2xs"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-xs font-bold text-gray-500 hover:text-gray-800 px-2 min-h-[40px] cursor-pointer"
                >
                  Clear
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={() => setVegOnly(!vegOnly)}
              className={`h-11 px-3.5 rounded-xl border text-xs font-bold flex items-center gap-1.5 transition-all tap-feedback cursor-pointer whitespace-nowrap shrink-0 ${
                vegOnly
                  ? 'bg-emerald-50 border-emerald-500 text-emerald-800 shadow-2xs'
                  : 'bg-white border-gray-200 text-gray-600 hover:border-emerald-300'
              }`}
              aria-pressed={vegOnly}
            >
              <VegBadge isVeg={true} />
              <span>Veg Only</span>
            </button>
          </div>

          {/* Kitchen Select + Price Sort Row (1 col stacked on narrow 375px mobile, 2 cols on >=640px) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 w-full min-w-0">
            <select
              value={selectedCafeId}
              onChange={(e) => setSelectedCafeId(e.target.value)}
              aria-label="Filter by cafe or kitchen"
              className="w-full min-w-0 h-11 px-3 bg-white border border-gray-200 rounded-xl text-xs font-bold text-slate-700 leading-none focus:outline-none focus:border-emerald-500 cursor-pointer truncate"
            >
              <option value="all">All Kitchens ({cafes.filter((c) => c.is_open).length} Open)</option>
              {cafes.map((cafe) => (
                <option key={cafe.id} value={cafe.id}>
                  {cafe.name} {cafe.is_open ? '' : '(Closed)'}
                </option>
              ))}
            </select>

            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as 'recommended' | 'price_asc' | 'price_desc')}
              aria-label="Sort dishes"
              className="w-full min-w-0 h-11 px-3 bg-white border border-gray-200 rounded-xl text-xs font-bold text-slate-700 leading-none focus:outline-none focus:border-emerald-500 cursor-pointer truncate"
            >
              <option value="recommended">Sort: Recommended</option>
              <option value="price_asc">Price: Low to High</option>
              <option value="price_desc">Price: High to Low</option>
            </select>
          </div>

          {/* Dish Category Chips */}
          <div className="w-full max-w-full overflow-hidden">
            <div className="flex gap-2 overflow-x-auto hide-scrollbar pb-0.5 w-full">
            {CATEGORIES.map((cat) => {
              const isActive = selectedCategory.toLowerCase() === cat.toLowerCase()
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setSelectedCategory(cat)}
                  className={`px-3.5 py-2 min-h-[42px] rounded-full text-xs font-bold whitespace-nowrap shrink-0 flex items-center gap-1.5 transition-all tap-feedback cursor-pointer ${
                    isActive
                      ? 'bg-emerald-600 text-white shadow-xs'
                      : 'bg-white border border-gray-200 text-gray-600 hover:border-emerald-400 hover:text-emerald-700'
                  }`}
                >
                  {getCategoryIcon(cat, `w-3.5 h-3.5 ${isActive ? 'text-white' : 'text-emerald-600'}`)}
                  <span>{cat}</span>
                </button>
              )
            })}
            </div>
          </div>

        </section>

        {/* Dish Grid */}
        {filteredItems.length === 0 ? (
          <div className="bg-white rounded-3xl p-10 text-center border border-gray-200 space-y-3">
            <UtensilsCrossed className="w-8 h-8 text-gray-400 mx-auto" />
            <h2 className="text-base font-extrabold text-gray-900">
              No dishes match your filters
            </h2>
            <p className="text-xs sm:text-sm text-gray-500 max-w-sm mx-auto">
              Try clearing your search or switching back to all kitchens &amp; categories.
            </p>
            <button
              type="button"
              onClick={resetFilters}
              className="px-5 py-2.5 min-h-[44px] rounded-full bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-xs cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset All Filters</span>
            </button>
          </div>
        ) : (
          <section className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {filteredItems.map((item) => {
              const cafe = cafes.find((c) => c.id === item.cafe_id) || cafes[0]
              const qty = getItemQuantity(item.id)
              const isStoreClosed = cafe.is_open === false
              const isOutOfStock = item.is_available === false

              return (
                <article
                  key={item.id}
                  className="bg-white rounded-2xl p-3.5 border border-gray-200/80 shadow-xs flex gap-3.5 items-center justify-between hover:border-emerald-300 transition-all"
                >
                  <div className="relative w-24 h-24 rounded-xl overflow-hidden shrink-0 bg-gray-100">
                    <img
                      src={item.image_url}
                      alt={item.name}
                      className={`w-full h-full object-cover ${
                        isOutOfStock || isStoreClosed ? 'grayscale-[45%]' : ''
                      }`}
                    />
                    <div className="absolute top-1.5 left-1.5">
                      <VegBadge isVeg={item.is_veg} />
                    </div>
                  </div>

                  <div className="flex-1 min-w-0 space-y-1.5">
                    <div className="flex items-start justify-between gap-2">
                      <h2 className="text-sm sm:text-base font-extrabold text-gray-900 leading-snug line-clamp-1">
                        {item.name}
                      </h2>
                      <span className="text-sm font-black text-emerald-700 whitespace-nowrap">
                        ₹{item.price_inr}
                      </span>
                    </div>

                    <p className="text-xs text-gray-500 line-clamp-2">{item.description}</p>

                    <div className="flex items-center justify-between gap-2 pt-1">
                      <Link
                        href={`/cafe/${cafe.slug}`}
                        className="text-xs font-semibold text-gray-600 hover:text-emerald-700 flex items-center gap-1 min-w-0 truncate"
                      >
                        <Store className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                        <span className="truncate">{cafe.name}</span>
                      </Link>

                      {isStoreClosed ? (
                        <span className="px-3 py-2 bg-gray-100 text-gray-500 rounded-xl text-xs font-bold border border-gray-200 shrink-0">
                          Closed
                        </span>
                      ) : isOutOfStock ? (
                        <span className="px-3 py-2 bg-rose-50 text-rose-600 rounded-xl text-xs font-bold border border-rose-200 shrink-0">
                          Out of Stock
                        </span>
                      ) : qty === 0 ? (
                        <button
                          type="button"
                          onClick={() =>
                            addItem(item, {
                              id: cafe.id,
                              name: cafe.name,
                              slug: cafe.slug,
                            })
                          }
                          className="min-h-[44px] px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold flex items-center gap-1 shadow-xs tap-feedback cursor-pointer shrink-0"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>ADD</span>
                        </button>
                      ) : (
                        <div className="flex items-center bg-emerald-600 text-white rounded-xl px-1 min-h-[44px] shadow-xs shrink-0">
                          <button
                            type="button"
                            onClick={() => updateQuantity(item.id, -1)}
                            className="w-10 h-10 flex items-center justify-center font-bold cursor-pointer rounded-lg hover:bg-emerald-700"
                            aria-label={`Decrease quantity of ${item.name}`}
                          >
                            <Minus className="w-3.5 h-3.5" />
                          </button>
                          <span className="px-2 text-xs font-extrabold">{qty}</span>
                          <button
                            type="button"
                            onClick={() => updateQuantity(item.id, 1)}
                            className="w-10 h-10 flex items-center justify-center font-bold cursor-pointer rounded-lg hover:bg-emerald-700"
                            aria-label={`Increase quantity of ${item.name}`}
                          >
                            <Plus className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                </article>
              )
            })}
          </section>
        )}
      </main>
    </div>
  )
}
