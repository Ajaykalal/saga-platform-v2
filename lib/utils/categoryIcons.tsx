import React from 'react'
import {
  UtensilsCrossed,
  Utensils,
  Flame,
  Pizza,
  Soup,
  Sandwich,
  Sparkles,
  CakeSlice,
  PackageCheck,
} from 'lucide-react'

export function getCategoryIcon(category: string, className = 'w-3.5 h-3.5') {
  switch (category.toLowerCase()) {
    case 'all':
      return <UtensilsCrossed className={className} />
    case 'thali':
      return <Utensils className={className} />
    case 'chaat':
      return <Flame className={className} />
    case 'pizza':
      return <Pizza className={className} />
    case 'maggi':
      return <Soup className={className} />
    case 'sandwich':
      return <Sandwich className={className} />
    case 'street food':
      return <Sparkles className={className} />
    case 'soup':
      return <Soup className={className} />
    case 'desserts':
      return <CakeSlice className={className} />
    case 'combos':
    default:
      return <PackageCheck className={className} />
  }
}
