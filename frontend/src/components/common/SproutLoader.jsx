import farmMark from '@/assets/farm-mark.webp'

export default function SproutLoader({ label = 'Loading…', className = '', size = 'lg' }) {
  const sizes = { sm: 'h-12', md: 'h-16', lg: 'h-20', xl: 'h-24' }
  return (
    <div className={`flex flex-col items-center justify-center gap-3 py-12 ${className}`} role="status">
      <img src={farmMark} alt="" width="60" height="80" className={`w-auto ${sizes[size] || sizes.lg}`} />
      {label && <span className="text-sm font-medium text-forest-700">{label}</span>}
    </div>
  )
}
