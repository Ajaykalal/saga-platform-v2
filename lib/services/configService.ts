'use client'

import { createBrowserClient, isSupabaseConfigured } from '@/lib/supabase/client'

export type HeroBannerTheme = 'emerald' | 'amber' | 'violet' | 'slate' | 'rose'

export interface HeroFeatureBanner {
  id: string
  enabled: boolean
  badge: string
  title: string
  subtitle: string
  ctaLabel: string
  ctaHref: string
  promoCode?: string
  theme: HeroBannerTheme
  imageUrl?: string
}

export interface DynamicPlatformConfig {
  minOrderAmountInr: number
  platformFeeInr: number
  baseDeliveryFeeInr: number
  baseDeliveryRadiusKm: number
  extraFeePerKmInr: number
  maxDeliveryRadiusKm: number
  configVersion?: number
  riderPayoutPerOrderInr: number
  riderCashLimitInr: number
  defaultCommissionRate: number
  allowMerchantCsvExport: boolean
  paymentUpiId: string
  merchantName: string
  supportPhone: string
  supportWhatsApp: string
  qrImageUrl?: string
  announcementBanner: {
    enabled: boolean
    message: string
    type: 'info' | 'warning' | 'alert' | 'celebration'
  }
  heroBanners: HeroFeatureBanner[]
}

export const DEFAULT_HERO_BANNERS: HeroFeatureBanner[] = [
  {
    id: 'hero-foodlo50-offer',
    enabled: true,
    badge: 'Student Deal • FOODLO50',
    title: 'Flat ₹50 OFF on Orders ₹250+',
    subtitle: 'Menu prices match dine-in. Apply FOODLO50 at checkout.',
    ctaLabel: 'Order with FOODLO50',
    ctaHref: '/menu',
    promoCode: 'FOODLO50',
    theme: 'emerald',
  },
  {
    id: 'hero-sagwara-express',
    enabled: true,
    badge: 'Sagwara Express',
    title: "Sagwara's Top Cafes & Street Bites",
    subtitle: 'Fresh pizzas, thalis & snacks delivered fast to your door.',
    ctaLabel: 'Explore Menu',
    ctaHref: '/menu',
    theme: 'amber',
  },
]

export const DEFAULT_PLATFORM_CONFIG: DynamicPlatformConfig = {
  minOrderAmountInr: 200,
  platformFeeInr: 5,
  baseDeliveryFeeInr: 25,
  baseDeliveryRadiusKm: 5,
  extraFeePerKmInr: 6,
  maxDeliveryRadiusKm: 5,
  configVersion: 2,
  riderPayoutPerOrderInr: 55,
  riderCashLimitInr: 1500,
  defaultCommissionRate: 15,
  allowMerchantCsvExport: false,
  paymentUpiId: 'paytm.s2hlgrh@pty',
  merchantName: 'Ajay Kalal',
  supportPhone: '+919351956481',
  supportWhatsApp: '919351956481',
  qrImageUrl: '/images/paytm-qr.jpg',
  announcementBanner: {
    enabled: false,
    message: '🌧️ Monsoon Alert in Sagwara: Delivery may take 10–15 mins extra for rider safety.',
    type: 'warning',
  },
  heroBanners: DEFAULT_HERO_BANNERS,
}

export const SAGA_CONFIG_STORAGE_KEY = 'foodlo_dynamic_config_v2'
export const SAGA_CONFIG_EVENT = 'saga:config:updated'

function sanitizeConfig(raw: Partial<DynamicPlatformConfig>): DynamicPlatformConfig {
  const announcement = {
    ...DEFAULT_PLATFORM_CONFIG.announcementBanner,
    ...(raw.announcementBanner || {}),
  }

  // Clean legacy Bengaluru string if inherited from an older Supabase row
  if (/koramangala|bengaluru/i.test(announcement.message)) {
    announcement.message = DEFAULT_PLATFORM_CONFIG.announcementBanner.message
  }

  let rawBanners = Array.isArray(raw.heroBanners) && raw.heroBanners.length > 0
    ? raw.heroBanners.map((b) => {
        const seedBanner = DEFAULT_HERO_BANNERS.find((d) => d.id === b.id)
        if (seedBanner && b.subtitle?.startsWith('Direct express delivery from Sagwara')) {
          return { ...seedBanner, enabled: b.enabled }
        }
        return b
      })
    : DEFAULT_HERO_BANNERS

  // If the stored config still uses the legacy unedited Slide 1 ("Sagwara Express"), promote the FOODLO50 deal slide to Slide 1
  if (
    rawBanners.length >= 2 &&
    rawBanners[0]?.id === 'hero-sagwara-express' &&
    rawBanners[0]?.title === "Sagwara's Top Cafes & Street Bites" &&
    rawBanners[1]?.id === 'hero-foodlo50-offer'
  ) {
    rawBanners = [rawBanners[1], rawBanners[0], ...rawBanners.slice(2)]
  }

  // Upgrade unedited legacy 10 km default radius once to strict 5 km hyperlocal limit
  const normalizedMaxRadius =
    raw.configVersion !== 2 && (raw.maxDeliveryRadiusKm === undefined || raw.maxDeliveryRadiusKm === 10)
      ? 5
      : Number(raw.maxDeliveryRadiusKm) || DEFAULT_PLATFORM_CONFIG.maxDeliveryRadiusKm

  return {
    ...DEFAULT_PLATFORM_CONFIG,
    ...raw,
    maxDeliveryRadiusKm: normalizedMaxRadius,
    configVersion: 2,
    announcementBanner: announcement,
    heroBanners: rawBanners,
  }
}

/**
 * Retrieve active dynamic configuration
 */
export function getDynamicConfig(): DynamicPlatformConfig {
  if (typeof window === 'undefined') return DEFAULT_PLATFORM_CONFIG
  try {
    const raw = localStorage.getItem(SAGA_CONFIG_STORAGE_KEY)
    if (!raw) {
      localStorage.setItem(SAGA_CONFIG_STORAGE_KEY, JSON.stringify(DEFAULT_PLATFORM_CONFIG))
      return DEFAULT_PLATFORM_CONFIG
    }
    const parsed = JSON.parse(raw) as Partial<DynamicPlatformConfig>
    return sanitizeConfig(parsed)
  } catch {
    return DEFAULT_PLATFORM_CONFIG
  }
}

/**
 * Fetch latest platform_settings from Supabase so Admin banner & fee changes apply across devices
 */
export async function fetchDynamicConfigFromSupabase(): Promise<DynamicPlatformConfig | null> {
  if (typeof window === 'undefined' || !isSupabaseConfigured()) return null
  try {
    const supabase = createBrowserClient()
    const { data, error } = await supabase
      .from('platform_settings')
      .select('settings')
      .eq('id', 'global-platform-config')
      .single()

    if (!error && data && typeof data === 'object' && 'settings' in data) {
      const merged = sanitizeConfig((data as { settings: Partial<DynamicPlatformConfig> }).settings || {})
      localStorage.setItem(SAGA_CONFIG_STORAGE_KEY, JSON.stringify(merged))
      window.dispatchEvent(new CustomEvent(SAGA_CONFIG_EVENT, { detail: { config: merged } }))
      return merged
    }
  } catch {
    // Graceful fallback when platform_settings row or table is absent
  }
  return null
}

interface UpsertableTable {
  upsert: (values: Record<string, unknown>) => Promise<unknown>
}

/**
 * Persist dynamic config and notify all listening components
 */
export function saveDynamicConfig(newConfig: DynamicPlatformConfig): void {
  if (typeof window === 'undefined') return
  const cleanConfig = sanitizeConfig(newConfig)
  try {
    localStorage.setItem(SAGA_CONFIG_STORAGE_KEY, JSON.stringify(cleanConfig))
    window.dispatchEvent(new CustomEvent(SAGA_CONFIG_EVENT, { detail: { config: cleanConfig } }))

    // Optional Supabase cloud synchronization
    if (isSupabaseConfigured()) {
      try {
        const supabase = createBrowserClient()
        const payload: Record<string, unknown> = {
          id: 'global-platform-config',
          settings: cleanConfig,
          updated_at: new Date().toISOString(),
        }
        const table = supabase.from('platform_settings') as unknown as UpsertableTable
        table.upsert(payload).catch(() => {
          // Fallback gracefully if platform_settings table is not configured
        })
      } catch {
        // Fallback
      }
    }
  } catch {
    // ignore
  }
}

/**
 * Reset config to platform defaults
 */
export function resetDynamicConfig(): DynamicPlatformConfig {
  saveDynamicConfig(DEFAULT_PLATFORM_CONFIG)
  return DEFAULT_PLATFORM_CONFIG
}
