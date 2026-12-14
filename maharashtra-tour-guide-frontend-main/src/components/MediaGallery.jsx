import { useState } from 'react'
import { optimizeImage } from '../lib/media'
import { Modal } from './ui/Modal'

function Item({ item, className = '', big = false }) {
  if (item.type === 'video') {
    return <video src={item.url} controls preload="metadata" className={className} aria-label={item.caption || 'Video'} />
  }
  return <img src={optimizeImage(item.url, big ? 1400 : 600)} alt={item.caption || ''} loading="lazy" className={className} />
}

// Big viewer + thumbnails (itinerary cover & gallery)
export function Gallery({ media }) {
  const [index, setIndex] = useState(0)
  if (!media?.length) return null
  const current = media[Math.min(index, media.length - 1)]
  return (
    <section aria-label="Photos and videos">
      <div className="overflow-hidden rounded-2xl bg-teal-950">
        <Item key={current.url} item={current} big className="mx-auto max-h-[28rem] w-full object-contain" />
      </div>
      {current.caption && <p className="mt-2 text-sm text-teal-800/80">{current.caption}</p>}
      {media.length > 1 && (
        <ul className="mt-3 flex gap-2 overflow-x-auto pb-1">
          {media.map((m, i) => (
            <li key={m.url}>
              <button onClick={() => setIndex(i)} aria-label={`Show ${m.type} ${i + 1} of ${media.length}`} aria-current={i === index}
                className={`relative block h-16 w-24 overflow-hidden rounded-lg border-2 ${i === index ? 'border-saffron-500' : 'border-transparent opacity-80 hover:opacity-100'}`}>
                {m.type === 'video' ? (
                  <span className="grid h-full w-full place-items-center bg-teal-900 text-xl text-white" aria-hidden="true">▶</span>
                ) : (
                  <img src={optimizeImage(m.url, 200)} alt="" loading="lazy" className="h-full w-full object-cover" />
                )}
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

// Small thumbnails that open a larger view (photos/videos attached to one stop)
export function MediaStrip({ media = [] }) {
  const [open, setOpen] = useState(null)
  if (!media.length) return null
  return (
    <>
      <ul className="mt-3 flex flex-wrap gap-2">
        {media.map((m, i) => (
          <li key={m.url}>
            <button onClick={() => setOpen(m)} aria-label={m.caption ? `Open ${m.caption}` : `Open ${m.type} ${i + 1}`}
              className="block h-16 w-20 overflow-hidden rounded-lg border border-sand-300 hover:border-saffron-500">
              {m.type === 'video' ? (
                <span className="grid h-full w-full place-items-center bg-teal-900 text-xl text-white" aria-hidden="true">▶</span>
              ) : (
                <img src={optimizeImage(m.url, 200)} alt="" loading="lazy" className="h-full w-full object-cover" />
              )}
            </button>
          </li>
        ))}
      </ul>
      {open && (
        <Modal title={open.caption || (open.type === 'video' ? 'Video' : 'Photo')} onClose={() => setOpen(null)} wide>
          <Item item={open} big className="mx-auto max-h-[70vh] w-full object-contain" />
        </Modal>
      )}
    </>
  )
}
