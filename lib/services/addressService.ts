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
export const MAX_DELIVERY_RANGE_KM = 5
export const SAGWARA_POSTAL_CODE = '314025'
export const SAGWARA_HUB_COORDS = { lat: 23.6806, lng: 74.0242 } as const

export interface GeoCoords {
  lat: number
  lng: number
}

export interface SagwaraLocalityPreset {
  area: string
  landmark: string
  postalCode: string
  lat: number
  lng: number
  keywords: string[]
}

export const SAGWARA_LOCALITIES: SagwaraLocalityPreset[] = [
  {
    area: 'Nursery Mode (Near Reliance Smart)',
    landmark: 'Near Reliance Smart Mall',
    postalCode: '314025',
    lat: 23.6808,
    lng: 74.0246,
    keywords: ['nursery', 'reliance smart'],
  },
  {
    area: 'Gamleshwar Talab Road',
    landmark: 'Near Bhawani Bhel',
    postalCode: '314025',
    lat: 23.6791,
    lng: 74.0229,
    keywords: ['gamleshwar', 'bhawani'],
  },
  {
    area: 'Punarvas Colony',
    landmark: 'Near Keval Kirana',
    postalCode: '314025',
    lat: 23.6852,
    lng: 74.0205,
    keywords: ['punarvas', 'keval'],
  },
  {
    area: 'Dungarpur Road (Opp. JMB)',
    landmark: 'Near Champ Saloon',
    postalCode: '314025',
    lat: 23.6885,
    lng: 74.0158,
    keywords: ['dungarpur', 'jmb', 'champ'],
  },
  {
    area: 'Banswara Road (Pal Par)',
    landmark: 'Near Devnarayan Chowk',
    postalCode: '314025',
    lat: 23.675,
    lng: 74.0362,
    keywords: ['banswara', 'pal par', 'devnarayan'],
  },
  {
    area: 'Gameriya Talab Chopati',
    landmark: 'Chopati Corner',
    postalCode: '314025',
    lat: 23.687,
    lng: 74.0338,
    keywords: ['gameriya', 'chopati'],
  },
  {
    area: 'Gol Choupal / Main Market',
    landmark: 'Near Clock Tower Market',
    postalCode: '314025',
    lat: 23.6815,
    lng: 74.0285,
    keywords: ['gol choupal', 'main market', 'clock tower'],
  },
  {
    area: 'College Road / Bus Stand',
    landmark: 'Near Govt. College Gate',
    postalCode: '314025',
    lat: 23.6728,
    lng: 74.0185,
    keywords: ['college', 'bus stand'],
  },
]

export function calculateHaversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180
  const R = 6371
  const dLat = toRad(lat2 - lat1)
  const dLng = toRad(lng2 - lng1)
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2)
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))
  return R * c
}

/**
 * Estimates urban Sagwara road distance from straight-line GPS distance
 * using a 1.28x road-winding factor.
 */
export function estimateRoadDistanceKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const straight = calculateHaversineKm(lat1, lng1, lat2, lng2)
  const roadKm = straight * 1.28
  return Math.max(0.2, Math.round(roadKm * 10) / 10)
}

export function getPresetDistanceFromHub(preset: SagwaraLocalityPreset, target: GeoCoords = SAGWARA_HUB_COORDS): number {
  return estimateRoadDistanceKm(preset.lat, preset.lng, target.lat, target.lng)
}

export function resolveAddressCoordinates(
  address: Pick<UserAddress, 'latitude' | 'longitude' | 'area_street' | 'building_name' | 'landmark'> | null | undefined
): GeoCoords | null {
  if (!address) return null
  if (
    typeof address.latitude === 'number' &&
    typeof address.longitude === 'number' &&
    !Number.isNaN(address.latitude) &&
    !Number.isNaN(address.longitude)
  ) {
    return { lat: address.latitude, lng: address.longitude }
  }
  const haystack = `${address.area_street || ''} ${address.building_name || ''} ${address.landmark || ''}`.toLowerCase()
  const matched = SAGWARA_LOCALITIES.find((loc) =>
    loc.keywords.some((kw) => haystack.includes(kw))
  )
  return matched ? { lat: matched.lat, lng: matched.lng } : null
}

export function getDistanceFromCafeKm(
  address: UserAddress | null | undefined,
  cafeCoords?: GeoCoords | null
): number {
  if (!address) return 2.8
  const target = cafeCoords && cafeCoords.lat && cafeCoords.lng ? cafeCoords : SAGWARA_HUB_COORDS
  const coords = resolveAddressCoordinates(address)
  if (coords) {
    return estimateRoadDistanceKm(coords.lat, coords.lng, target.lat, target.lng)
  }
  return Math.max(0.2, Math.round((address.distance_km || 2.8) * 10) / 10)
}

export interface LocationEligibilityResult {
  eligible: boolean
  code: 'ok' | 'missing_address' | 'outside_city' | 'invalid_pincode' | 'beyond_radius'
  distanceKm: number
  maxRangeKm: number
  reason: string
}

export function validateLocationEligibility(
  address: UserAddress | null | undefined,
  cafeCoords?: GeoCoords | null
): LocationEligibilityResult {
  const config = getDynamicConfig()
  const maxRangeKm = config.maxDeliveryRadiusKm || MAX_DELIVERY_RANGE_KM

  if (!address) {
    return {
      eligible: false,
      code: 'missing_address',
      distanceKm: 0,
      maxRangeKm,
      reason: `Please add a Sagwara delivery address within ${maxRangeKm} km.`,
    }
  }

  const normalizedCity = (address.city || '').trim()
  if (normalizedCity && !/sagwara/i.test(normalizedCity)) {
    return {
      eligible: false,
      code: 'outside_city',
      distanceKm: getDistanceFromCafeKm(address, cafeCoords),
      maxRangeKm,
      reason: `Service is only available in Sagwara right now (address city: "${normalizedCity}").`,
    }
  }

  const cleanPin = (address.postal_code || '').replace(/\D/g, '')
  if (cleanPin && cleanPin !== SAGWARA_POSTAL_CODE) {
    return {
      eligible: false,
      code: 'invalid_pincode',
      distanceKm: getDistanceFromCafeKm(address, cafeCoords),
      maxRangeKm,
      reason: `Delivery is limited to Sagwara PIN ${SAGWARA_POSTAL_CODE} (entered PIN ${cleanPin}).`,
    }
  }

  const distanceKm = getDistanceFromCafeKm(address, cafeCoords)
  if (distanceKm > maxRangeKm) {
    return {
      eligible: false,
      code: 'beyond_radius',
      distanceKm,
      maxRangeKm,
      reason: `Selected address is ${distanceKm.toFixed(1)} km away. FoodLo delivers strictly within ${maxRangeKm} km.`,
    }
  }

  return {
    eligible: true,
    code: 'ok',
    distanceKm,
    maxRangeKm,
    reason: '',
  }
}

export interface GpsDetectionResult {
  success: boolean
  coords?: GeoCoords
  accuracyMeters?: number
  distanceKm?: number
  maxRangeKm: number
  withinRange: boolean
  formattedArea: string
  landmarkSuggestion?: string
  city: string
  postalCode: string
  distanceSource: 'osrm' | 'haversine'
  errorMessage?: string
}

async function fetchOsrmDrivingDistanceKm(from: GeoCoords, to: GeoCoords): Promise<number | null> {
  try {
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), 2500)
    const url = `https://router.project-osrm.org/route/v1/driving/${from.lng},${from.lat};${to.lng},${to.lat}?overview=false`
    const res = await fetch(url, { signal: controller.signal })
    clearTimeout(timer)
    if (!res.ok) return null
    const data = (await res.json()) as { routes?: Array<{ distance?: number }> }
    const meters = data?.routes?.[0]?.distance
    if (typeof meters === 'number' && meters > 0) {
      return Math.max(0.2, Math.round((meters / 1000) * 10) / 10)
    }
    return null
  } catch {
    return null
  }
}

async function reverseGeocodeNominatim(
  coords: GeoCoords
): Promise<{ area: string; landmark: string; city: string; postalCode: string } | null> {
  try {
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), 3500)
    const url = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${coords.lat}&lon=${coords.lng}&zoom=18&addressdetails=1`
    const res = await fetch(url, {
      signal: controller.signal,
      headers: { Accept: 'application/json' },
    })
    clearTimeout(timer)
    if (!res.ok) return null
    const data = (await res.json()) as {
      display_name?: string
      address?: {
        road?: string
        neighbourhood?: string
        suburb?: string
        village?: string
        town?: string
        city?: string
        county?: string
        postcode?: string
        amenity?: string
        shop?: string
      }
    }
    const a = data.address || {}
    const areaParts = [a.road, a.neighbourhood, a.suburb].filter(Boolean)
    const area =
      areaParts.length > 0
        ? areaParts.join(', ')
        : data.display_name?.split(',').slice(0, 2).join(', ') || 'GPS Location'
    const city = a.town || a.city || a.village || a.county || 'Sagwara'
    const postalCode = (a.postcode || '').replace(/\D/g, '').slice(0, 6) || SAGWARA_POSTAL_CODE
    const landmark = a.amenity || a.shop || a.neighbourhood || ''
    return { area, landmark, city, postalCode }
  } catch {
    return null
  }
}

/**
 * Zero-cost browser GPS + OpenStreetMap Nominatim + OSRM road-distance verifier
 */
export async function detectCurrentBrowserLocation(
  cafeCoords: GeoCoords = SAGWARA_HUB_COORDS
): Promise<GpsDetectionResult> {
  const maxRangeKm = getDynamicConfig().maxDeliveryRadiusKm || MAX_DELIVERY_RANGE_KM

  if (typeof window === 'undefined' || !navigator.geolocation) {
    return {
      success: false,
      maxRangeKm,
      withinRange: false,
      formattedArea: '',
      city: 'Sagwara',
      postalCode: SAGWARA_POSTAL_CODE,
      distanceSource: 'haversine',
      errorMessage: 'GPS geolocation is not supported on this device/browser.',
    }
  }

  return new Promise((resolve) => {
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const coords: GeoCoords = {
          lat: Number(pos.coords.latitude.toFixed(6)),
          lng: Number(pos.coords.longitude.toFixed(6)),
        }
        const accuracyMeters = Math.round(pos.coords.accuracy || 0)

        const [osrmDist, geo] = await Promise.all([
          fetchOsrmDrivingDistanceKm(cafeCoords, coords),
          reverseGeocodeNominatim(coords),
        ])

        const fallbackDist = estimateRoadDistanceKm(coords.lat, coords.lng, cafeCoords.lat, cafeCoords.lng)
        const distanceKm = osrmDist ?? fallbackDist
        const distanceSource: 'osrm' | 'haversine' = osrmDist !== null ? 'osrm' : 'haversine'

        const city = geo?.city || 'Sagwara'
        const postalCode = geo?.postalCode || SAGWARA_POSTAL_CODE
        const formattedArea = geo?.area || `Sagwara GPS (${coords.lat.toFixed(4)}, ${coords.lng.toFixed(4)})`
        const withinRange =
          distanceKm <= maxRangeKm &&
          (!postalCode || postalCode === SAGWARA_POSTAL_CODE || distanceKm <= maxRangeKm)

        resolve({
          success: true,
          coords,
          accuracyMeters,
          distanceKm,
          maxRangeKm,
          withinRange,
          formattedArea,
          landmarkSuggestion: geo?.landmark,
          city,
          postalCode,
          distanceSource,
          errorMessage:
            distanceKm > maxRangeKm
              ? `Your GPS location is ${distanceKm.toFixed(1)} km from Sagwara cafes, beyond the ${maxRangeKm} km delivery radius.`
              : undefined,
        })
      },
      (err) => {
        const msg =
          err.code === err.PERMISSION_DENIED
            ? 'Location permission denied. Enable GPS access or choose a Sagwara locality below.'
            : err.code === err.TIMEOUT
            ? 'GPS signal timed out. Try again outdoors or pick a Sagwara locality below.'
            : 'Unable to fetch GPS location. Pick a verified Sagwara locality below.'
        resolve({
          success: false,
          maxRangeKm,
          withinRange: false,
          formattedArea: '',
          city: 'Sagwara',
          postalCode: SAGWARA_POSTAL_CODE,
          distanceSource: 'haversine',
          errorMessage: msg,
        })
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 30000 }
    )
  })
}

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
    distance_km: 0.8,
    latitude: 23.6852,
    longitude: 74.0205,
    verification_method: 'locality',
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
    distance_km: 0.3,
    latitude: 23.6791,
    longitude: 74.0229,
    verification_method: 'locality',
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
    distance_km: 1.8,
    latitude: 23.675,
    longitude: 74.0362,
    verification_method: 'locality',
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
