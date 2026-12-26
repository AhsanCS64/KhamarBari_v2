import { Link } from 'react-router-dom'
import mark from '@/assets/farm-mark.webp'
import './public-brand.css'

export default function FarmBrand() {
  return (
    <Link to="/" className="public-brand">
      <img src={mark} width="42" height="56" alt="" />
      <span>KhamarBari</span>
    </Link>
  )
}
