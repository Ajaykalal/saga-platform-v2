import React from 'react'

interface VegBadgeProps {
  isVeg?: boolean
  size?: 'sm' | 'md'
}

/**
 * Standard Indian FSSAI / Swiggy / Zomato square Veg / Non-Veg dietary indicator.
 */
export default function VegBadge({ isVeg = true, size = 'sm' }: VegBadgeProps) {
  const outerSize = size === 'md' ? 'w-4 h-4' : 'w-3.5 h-3.5'
  const innerSize = size === 'md' ? 'w-2 h-2' : 'w-1.5 h-1.5'

  return (
    <span
      className={`${outerSize} inline-flex items-center justify-center rounded-[3px] border-[1.5px] bg-white shrink-0 ${
        isVeg ? 'border-emerald-600' : 'border-rose-700'
      }`}
      title={isVeg ? 'Vegetarian' : 'Non-Vegetarian'}
      aria-label={isVeg ? 'Vegetarian' : 'Non-Vegetarian'}
    >
      {isVeg ? (
        <span className={`${innerSize} rounded-full bg-emerald-600`} />
      ) : (
        <span className={`${innerSize} rounded-[1px] rotate-45 bg-rose-700`} />
      )}
    </span>
  )
}
