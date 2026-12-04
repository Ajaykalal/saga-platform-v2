/**
 * FoodLo Central Payment & UPI Configuration
 * Primary Merchant UPI for Ajay Kalal / FoodLo Platform
 * Dynamic sync with Admin Control Center
 */
import { getDynamicConfig } from '@/lib/services/configService'

export interface PaymentConfig {
  merchantName: string
  platformBrand: string
  upiId: string
  qrImageUrl: string
  supportPhone: string
  supportWhatsApp: string
}

export function getPaymentConfig(): PaymentConfig {
  if (typeof window === 'undefined') {
    return {
      merchantName: 'Ajay Kalal',
      platformBrand: 'FoodLo Platform',
      upiId: 'paytm.s2hlgrh@pty',
      qrImageUrl: '/images/paytm-qr.jpg',
      supportPhone: '+919351956481',
      supportWhatsApp: '919351956481',
    }
  }
  const dynamic = getDynamicConfig()
  return {
    merchantName: dynamic.merchantName || 'Ajay Kalal',
    platformBrand: 'FoodLo Platform',
    upiId: dynamic.paymentUpiId || 'paytm.s2hlgrh@pty',
    qrImageUrl: dynamic.qrImageUrl || '/images/paytm-qr.jpg',
    supportPhone: dynamic.supportPhone || '+919351956481',
    supportWhatsApp: dynamic.supportWhatsApp || '919351956481',
  }
}

export const SAGA_PAYMENT_CONFIG = new Proxy(
  {
    merchantName: 'Ajay Kalal',
    platformBrand: 'FoodLo Platform',
    upiId: 'paytm.s2hlgrh@pty',
    qrImageUrl: '/images/paytm-qr.jpg',
    supportPhone: '+919351956481',
    supportWhatsApp: '919351956481',
  },
  {
    get(_target, prop: keyof PaymentConfig) {
      return getPaymentConfig()[prop]
    },
  }
)

export const FOODLO_PAYMENT_CONFIG = SAGA_PAYMENT_CONFIG

export type UpiAppTarget = 'generic' | 'gpay' | 'phonepe' | 'paytm'

export function isIosDevice(): boolean {
  if (typeof navigator === 'undefined') return false
  return (
    /iPad|iPhone|iPod/.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  )
}

function buildUpiQuery(params: {
  amountInr: number
  orderNumber: string
  note?: string
}): string {
  const { amountInr, orderNumber, note } = params
  const config = getPaymentConfig()
  const cleanNote = note || `Order ${orderNumber} - FoodLo`
  const encodedName = encodeURIComponent(config.merchantName)
  const encodedNote = encodeURIComponent(cleanNote)

  return `pa=${config.upiId}&pn=${encodedName}&am=${amountInr.toFixed(
    2
  )}&cu=INR&tn=${encodedNote}`
}

/**
 * Generate NPCI UPI or app-specific Deep Link.
 * On iOS, generic `upi://` is often hijacked by WhatsApp because iOS has no intent chooser,
 * so explicit app schemes (`gpay://`, `tez://`, `phonepe://`, `paytmmp://`) route directly.
 */
export function createUpiPaymentIntent(params: {
  amountInr: number
  orderNumber: string
  note?: string
  app?: UpiAppTarget
  isIos?: boolean
}): string {
  const query = buildUpiQuery(params)
  const ios = params.isIos ?? isIosDevice()

  switch (params.app) {
    case 'gpay':
      return ios ? `gpay://upi/pay?${query}` : `tez://upi/pay?${query}`
    case 'phonepe':
      return `phonepe://pay?${query}`
    case 'paytm':
      return `paytmmp://pay?${query}`
    case 'generic':
    default:
      return `upi://pay?${query}`
  }
}

export interface UpiAppLinks {
  gpay: string
  gpayLegacy: string
  phonepe: string
  phonepeAlt: string
  paytm: string
  generic: string
}

export function getUpiAppLinks(params: {
  amountInr: number
  orderNumber: string
  note?: string
  isIos?: boolean
}): UpiAppLinks {
  const query = buildUpiQuery(params)
  const ios = params.isIos ?? isIosDevice()
  return {
    gpay: ios ? `gpay://upi/pay?${query}` : `tez://upi/pay?${query}`,
    gpayLegacy: `tez://upi/pay?${query}`,
    phonepe: `phonepe://pay?${query}`,
    phonepeAlt: `phonepe://upi/pay?${query}`,
    paytm: `paytmmp://pay?${query}`,
    generic: `upi://pay?${query}`,
  }
}
