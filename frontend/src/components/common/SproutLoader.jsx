import farmMark from '@/assets/farm-mark.webp'

export default function SproutLoader({ label = 'Loading…', className = '', size = 'lg' }) {
  const sizes = { sm: 'h-10 w-10', md: 'h-12 w-12', lg: 'h-16 w-16', xl: 'h-20 w-20' }
  return (
    <div className={`flex flex-col items-center justify-center gap-3 py-12 ${className}`} role="status">
      <img src={farmMark} alt="" width="64" height="64" className={sizes[size] || sizes.lg} />
      {label && <span className="text-sm font-medium text-forest-700">{label}</span>}
    </div>
  )
}
