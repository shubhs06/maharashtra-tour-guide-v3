import { useState } from 'react'
import { optimizeImage } from '../lib/media'

// An image if we have one, otherwise (or if it fails to load) a coloured gradient with an emoji.
export default function CoverImage({ src, alt = '', gradient, icon, video = false, width = 800, className = '' }) {
  const [failed, setFailed] = useState(false)
  const showImage = src && !failed && !video
  return (
    <div className={`relative overflow-hidden bg-gradient-to-br ${gradient} ${className}`}>
      {showImage ? (
        <img src={optimizeImage(src, width)} alt={alt} loading="lazy" onError={() => setFailed(true)} className="h-full w-full object-cover" />
      ) : (
        <div className="grid h-full w-full place-items-center text-5xl" aria-hidden="true">{video ? '▶️' : icon}</div>
      )}
    </div>
  )
}
