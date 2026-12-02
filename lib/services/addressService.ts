'use client'

import type { UserAddress } from '@/lib/supabase/types'
import { createBrowserClient, isSupabaseConfigured } from '@/lib/supabase/client'
import { getDynamicConfig } from '@/lib/services/configService'

export const ADDRESS_STORAGE_KEY = 'foodlo_user_addresses_v2'
export const ACTIVE_ADDRESS_KEY = 'foodlo_active_address_id_v2'
export const SAGA_ADDRESS_EVENT = 'saga:address-updated'

// Platform Delivery Fee & Minimum Order Configuration Fallbacks
export const MIN_ORDER_VALUE_INR = 200
export const BASE_DISTANCE_KM = 5
export const BASE_DELIVERY_FEE_INR = 25
export const EXTRA_KM_RATE_INR = 6
export const MAX_DELIVERY_RANGE_KM = 10

export interface DeliveryCalculation {
  fee: number
  isDeliverable: boolean
  distanceKm: number
  breakdown: string
  extraKm: number
  extraFee: number
}

/**
 * Calculates delivery fee based on dynamic platform rules:
 * - Up to baseDeliveryRadiusKm: Fixed baseDeliveryFeeInr
 * - Above baseDeliveryRadiusKm up to maxDeliveryRadiusKm: baseDeliveryFeeInr + extraFeePerKmInr per additional km
 * - Beyond maxDeliveryRadiusKm: Outside delivery range
 */
export function calculateDeliveryFee(distanceKm: number = 2.8): DeliveryCalculation {
  const config = getDynamicConfig()
  const dist = Math.max(0.1, Math.round(distanceKm * 10) / 10)
  const maxRange = config.maxDeliveryRadiusKm || MAX_DELIVERY_RANGE_KM
  const baseKm = config.baseDeliveryRadiusKm || BASE_DISTANCE_KM
  const baseFee = config.baseDeliveryFeeInr || BASE_DELIVERY_FEE_INR
  const extraRate = config.extraFeePerKmInr || EXTRA_KM_RATE_INR

  if (dist > maxRange) {
    return {
      fee: 0,
      isDeliverable: false,
      distanceKm: dist,
      breakdown: `Location is ${dist.toFixed(1)} km away. Maximum delivery range is ${maxRange} km.`,
      extraKm: Math.max(0, dist - baseKm),
      extraFee: 0,
    }
  }

  if (dist <= baseKm) {
    return {
      fee: baseFee,
      isDeliverable: true,
      distanceKm: dist,
      breakdown: `Fixed ₹${baseFee} under ${baseKm} km (${dist.toFixed(1)} km)`,
      extraKm: 0,
      extraFee: 0,
    }
  }

  const extraKm = Math.round((dist - baseKm) * 10) / 10
  const extraFee = Math.round(extraKm * extraRate)
  const totalFee = baseFee + extraFee

  return {
    fee: totalFee,
    isDeliverable: true,
    distanceKm: dist,
    breakdown: `₹${baseFee} base (first ${baseKm} km) + ₹${extraFee} (${extraKm.toFixed(1)} km × ₹${extraRate}/km)`,
    extraKm,
    extraFee,
  }
}

export const INITIAL_USER_ADDRESSES: UserAddress[] = [
  {
    id: 'addr-home-1',
    label: 'Home',
    recipient_name: 'Ajay Kalal',
    phone: '+91 99000 12345',
    flat_house_no: 'House No. 42',
    building_name: 'Punarvas Colony',
    area_street: 'Near Keval Kirana, Dungarpur Road',
    landmark: 'Near Reliance Smart Mall',
    city: 'Sagwara',
    postal_code: '314025',
    distance_km: 1.8,
    is_default: true,
    created_at: '2026-11-21T10:00:00.000Z',
  },
  {
    id: 'addr-work-2',
    label: 'Work',
    recipient_name: 'Ajay Kalal',
    phone: '+91 99000 12345',
    flat_house_no: 'Shop 14, Ground Floor',
    building_name: 'Gamleshwar Commercial Complex',
    area_street: 'Gamleshwar Talab Road',
    landmark: 'Near Bhawani Bhel',
    city: 'Sagwara',
    postal_code: '314025',
    distance_km: 2.4,
    is_default: false,
    created_at: '2026-11-25T10:00:00.000Z',
  },
  {
    id: 'addr-college-3',
    label: 'Hostel',
    recipient_name: 'Vikram Patel',
    phone: '+91 98800 54321',
    flat_house_no: 'Campus Main Gate',
    building_name: 'Govt. College Sagwara',
    area_street: 'Banswara Road, Pal Par',
    landmark: 'Opposite Devnarayan Chowk',
    city: 'Sagwara',
    postal_code: '314025',
    distance_km: 3.2,
    is_default: false,
    created_at: '2026-11-27T10:00:00.000Z',
  },
]

const DEMO_CUSTOMER_ID = '88888888-8888-4888-a888-888888888888'

function getAddressOwnerId(): string {
  if (typeof window === 'undefined') return 'guest'
  try {
    const rawAuth = localStorage.getItem('saga_auth_user_v2')
    if (rawAuth) {
      const parsed = JSON.parse(rawAuth) as { id?: string }
      if (parsed?.id) return parsed.id
    }
  } catch {
    // ignore
  }
  return 'guest'
}

function getScopedAddressesKey(ownerId: string): string {
  return `${ADDRESS_STORAGE_KEY}_${ownerId}`
}

function getScopedActiveKey(ownerId: string): string {
  return `${ACTIVE_ADDRESS_KEY}_${ownerId}`
}

export function migrateGuestAddressesToUser(targetUserId: string): void {
  if (typeof window === 'undefined' || !targetUserId) return
  try {
    const guestKey = getScopedAddressesKey('guest')
    const guestActiveKey = getScopedActiveKey('guest')
    const targetKey = getScopedAddressesKey(targetUserId)
    const targetActiveKey = getScopedActiveKey(targetUserId)

    const guestRaw = localStorage.getItem(guestKey)
    if (!guestRaw) return
    const guestAddresses = JSON.parse(guestRaw) as UserAddress[]
    if (!Array.isArray(guestAddresses) || guestAddresses.length === 0) return

    const existingTargetRaw = localStorage.getItem(targetKey)
    const existingTarget = existingTargetRaw ? (JSON.parse(existingTargetRaw) as UserAddress[]) : []
    const taggedGuest = guestAddresses.map((addr) => ({ ...addr, user_id: targetUserId }))

    const merged = [...taggedGuest, ...existingTarget]
    localStorage.setItem(targetKey, JSON.stringify(merged))

    const guestActiveId = localStorage.getItem(guestActiveKey) || taggedGuest[0].id
    localStorage.setItem(targetActiveKey, guestActiveId)

    localStorage.removeItem(guestKey)
    localStorage.removeItem(guestActiveKey)
    window.dispatchEvent(new CustomEvent(SAGA_ADDRESS_EVENT, { detail: { activeAddress: taggedGuest[0] } }))
  } catch {
    // ignore
  }
}

export function getStoredAddresses(): UserAddress[] {
  if (typeof window === 'undefined') return []
  const ownerId = getAddressOwnerId()
  const key = getScopedAddressesKey(ownerId)
  try {
    const raw = localStorage.getItem(key)
    if (raw) {
      const parsed = JSON.parse(raw) as UserAddress[]
      if (Array.isArray(parsed)) return parsed
    }
  } catch {
    // fallback
  }

  // Only pre-seed demo addresses for the built-in demo customer account — never for cold guests or new signups
  if (ownerId === DEMO_CUSTOMER_ID) {
    try {
      localStorage.setItem(key, JSON.stringify(INITIAL_USER_ADDRESSES))
    } catch {
      // ignore
    }
    return INITIAL_USER_ADDRESSES
  }
  return []
}

export function getActiveAddress(): UserAddress | null {
  const addresses = getStoredAddresses()
  if (addresses.length === 0) return null
  if (typeof window === 'undefined') return addresses[0]

  const ownerId = getAddressOwnerId()
  try {
    const activeId = localStorage.getItem(getScopedActiveKey(ownerId))
    if (activeId) {
      const found = addresses.find((a) => a.id === activeId)
      if (found) return found
    }
  } catch {
    // fallback
  }

  // Fallback to default address or first address
  return addresses.find((a) => a.is_default) || addresses[0]
}

export function setActiveAddress(addressId: string): UserAddress | null {
  const addresses = getStoredAddresses()
  const found = addresses.find((a) => a.id === addressId)
  if (!found) return null

  const ownerId = getAddressOwnerId()
  if (typeof window !== 'undefined') {
    try {
      localStorage.setItem(getScopedActiveKey(ownerId), addressId)
      window.dispatchEvent(
        new CustomEvent(SAGA_ADDRESS_EVENT, { detail: { activeAddress: found } })
      )
    } catch {
      // ignore
    }
  }
  return found
}

export function saveUserAddress(
  payload: Omit<UserAddress, 'id' | 'created_at'> & { id?: string }
): UserAddress {
  const ownerId = getAddressOwnerId()
  const addresses = getStoredAddresses()
  const isEditing = Boolean(payload.id)
  const id = payload.id || `addr-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`

  let updatedAddresses: UserAddress[]
  let savedAddress: UserAddress

  if (isEditing) {
    savedAddress = {
      ...payload,
      user_id: payload.user_id || ownerId,
      id,
      created_at: new Date().toISOString(),
    }
    updatedAddresses = addresses.map((a) => {
      if (a.id === id) return savedAddress
      return payload.is_default ? { ...a, is_default: false } : a
    })
  } else {
    savedAddress = {
      ...payload,
      user_id: payload.user_id || ownerId,
      id,
      created_at: new Date().toISOString(),
    }
    // If set as default, remove default from others
    if (payload.is_default || addresses.length === 0) {
      savedAddress.is_default = true
      updatedAddresses = [
        savedAddress,
        ...addresses.map((a) => ({ ...a, is_default: false })),
      ]
    } else {
      updatedAddresses = [savedAddress, ...addresses]
    }
  }

  if (typeof window !== 'undefined') {
    try {
      localStorage.setItem(getScopedAddressesKey(ownerId), JSON.stringify(updatedAddresses))
      localStorage.setItem(getScopedActiveKey(ownerId), savedAddress.id)
      window.dispatchEvent(
        new CustomEvent(SAGA_ADDRESS_EVENT, { detail: { activeAddress: savedAddress } })
      )
    } catch {
      // ignore
    }
  }

  // Async sync to Supabase if available
  syncAddressToSupabase(savedAddress).catch(() => {})

  return savedAddress
}

export function deleteUserAddress(addressId: string): boolean {
  const ownerId = getAddressOwnerId()
  const addresses = getStoredAddresses()
  const filtered = addresses.filter((a) => a.id !== addressId)

  if (filtered.length === 0) {
    // Keep at least one address once saved
    return false
  }

  if (typeof window !== 'undefined') {
    try {
      localStorage.setItem(getScopedAddressesKey(ownerId), JSON.stringify(filtered))
      const activeKey = getScopedActiveKey(ownerId)
      const currentActiveId = localStorage.getItem(activeKey)
      if (currentActiveId === addressId) {
        localStorage.setItem(activeKey, filtered[0].id)
      }
      window.dispatchEvent(new CustomEvent(SAGA_ADDRESS_EVENT))
    } catch {
      // ignore
    }
  }
  return true
}

interface UpsertableTable {
  upsert: (values: Record<string, unknown>, options?: Record<string, unknown>) => Promise<unknown>
}

export async function syncAddressToSupabase(address: UserAddress): Promise<void> {
  if (!isSupabaseConfigured()) return
  try {
    const supabase = createBrowserClient()
    await (supabase.from('addresses') as unknown as UpsertableTable).upsert(
      {
        id: address.id,
        user_id: address.user_id,
        label: address.label,
        recipient_name: address.recipient_name,
        phone: address.phone,
        flat_house_no: address.flat_house_no,
        building_name: address.building_name,
        area_street: address.area_street,
        landmark: address.landmark,
        city: address.city,
        postal_code: address.postal_code,
        distance_km: address.distance_km,
        is_default: address.is_default,
        created_at: address.created_at,
      },
      { onConflict: 'id' }
    )
  } catch {
    // Fallback gracefully
  }
}
