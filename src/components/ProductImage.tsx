import { useState } from 'react'
import { ImageOff } from 'lucide-react'
import { resolveImage } from '../lib/catalog'

export function ProductImage({
  src,
  alt,
  eager = false,
}: {
  src: string | null
  alt: string
  eager?: boolean
}) {
  const [failed, setFailed] = useState(false)
  const url = resolveImage(src)
  if (!url || failed)
    return (
      <div
        className="image-placeholder"
        role="img"
        aria-label={`${alt}: imagen no disponible`}
      >
        <ImageOff size={30} aria-hidden="true" />
        <span>Imagen no disponible</span>
      </div>
    )
  return (
    <img
      src={url}
      alt={alt}
      loading={eager ? 'eager' : 'lazy'}
      decoding="async"
      onError={() => setFailed(true)}
    />
  )
}
