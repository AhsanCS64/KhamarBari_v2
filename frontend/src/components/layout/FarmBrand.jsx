import { Link } from 'react-router-dom'
import mark from '@/assets/farm-mark.webp'
import './public-brand.css'

export default function FarmBrand() {
  return (
    <Link to="/" className="farm-brand">
      <img src={mark} width="38" height="38" alt="" />
      <span>KhamarBari</span>
    </Link>
  )
}
