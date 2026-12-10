import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import FarmBrand from './FarmBrand'

export default function PublicFooter() {
  const { t } = useTranslation()
  return (
    <footer className="public-footer">
      <div className="footer-inner">
        <FarmBrand />
        <div className="footer-links">
          <Link to="/farm-scene">{t('nav.farmScene')}</Link>
          <Link to="/about">{t('nav.about')}</Link>
          <Link to="/contact">{t('nav.contact')}</Link>
          <Link to="/login">{t('publicSite.signIn')}</Link>
        </div>
        <small>© {new Date().getFullYear()} KhamarBari</small>
      </div>
    </footer>
  )
}
