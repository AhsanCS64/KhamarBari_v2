import fieldAvif from '@/assets/farm-fields-1280.avif'
import smallAvif from '@/assets/farm-fields-640.avif'
import fieldWebp from '@/assets/farm-fields-1280.webp'
import smallWebp from '@/assets/farm-fields-640.webp'

export default function FieldPhoto({ sizes = '100vw' }) {
  return (
    <picture>
      <source type="image/avif" srcSet={smallAvif + ' 640w, ' + fieldAvif + ' 1280w'} sizes={sizes} />
      <img src={fieldWebp} srcSet={smallWebp + ' 640w, ' + fieldWebp + ' 1280w'} sizes={sizes}
        width="1280" height="427" fetchPriority="high" alt="" />
    </picture>
  )
}
