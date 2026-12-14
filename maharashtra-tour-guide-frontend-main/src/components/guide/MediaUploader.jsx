import { useEffect, useRef, useState } from 'react'
import { optimizeImage } from '../../lib/media'
import { uid } from '../../lib/itineraryForm'
import { kindOf, uploadErrorMessage, uploadMedia } from '../../lib/upload'
import { Button } from '../ui/Button'

const MAX_IMAGE_MB = 10
const MAX_VIDEO_MB = 100

// Photos and videos for an itinerary or a stop.
//   media      the current list ({ uid, type, url, caption })
//   onChange   called with a FUNCTION (list) => newList, so several uploads finishing together never overwrite each other
//   onBusyChange(true|false) tells the page when uploads are in progress (so Save can wait)
export default function MediaUploader({ label, media, onChange, max, onBusyChange, allowCover = false, error }) {
  const [uploads, setUploads] = useState([]) // in progress or failed: { id, name, progress, error }
  const inputRef = useRef(null)
  const controllers = useRef(new Map())
  const busyRef = useRef(onBusyChange)
  busyRef.current = onBusyChange

  const inFlight = uploads.filter((u) => !u.error).length
  useEffect(() => busyRef.current?.(inFlight > 0), [inFlight])
  useEffect(() => {
    const active = controllers.current
    return () => active.forEach((c) => c.abort()) // leaving the page cancels unfinished uploads
  }, [])

  const patch = (id, changes) => setUploads((list) => list.map((u) => (u.id === id ? { ...u, ...changes } : u)))
  const drop = (id) => setUploads((list) => list.filter((u) => u.id !== id))
  const room = max - media.length - inFlight

  const start = (file) => {
    const id = uid()
    const controller = new AbortController()
    controllers.current.set(id, controller)
    setUploads((list) => [...list, { id, name: file.name, progress: 0 }])
    uploadMedia(file, { signal: controller.signal, onProgress: (p) => patch(id, { progress: p }) })
      .then((item) => {
        onChange((list) => [...list, { uid: uid(), ...item, caption: '' }])
        drop(id)
      })
      .catch((err) => {
        const message = uploadErrorMessage(err)
        if (message) patch(id, { error: message })
        else drop(id) // cancelled by the user
      })
      .finally(() => controllers.current.delete(id))
  }

  const onPick = (e) => {
    const files = [...e.target.files]
    e.target.value = '' // so choosing the same file again works
    let free = room
    for (const file of files) {
      const kind = kindOf(file)
      const problem = !kind
        ? `${file.name} is not a photo or a video.`
        : file.size > (kind === 'video' ? MAX_VIDEO_MB : MAX_IMAGE_MB) * 1024 * 1024
          ? `${file.name} is too large (${kind === 'video' ? 'videos' : 'photos'} can be up to ${kind === 'video' ? MAX_VIDEO_MB : MAX_IMAGE_MB} MB).`
          : free <= 0
            ? `${file.name} was not added: you can have at most ${max} here.`
            : null
      if (problem) setUploads((list) => [...list, { id: uid(), name: file.name, progress: 0, error: problem }])
      else {
        free -= 1
        start(file)
      }
    }
  }

  const setCaption = (key, caption) => onChange((list) => list.map((m) => (m.uid === key ? { ...m, caption } : m)))
  const remove = (key) => onChange((list) => list.filter((m) => m.uid !== key))
  const makeCover = (key) => onChange((list) => { const item = list.find((m) => m.uid === key); return [item, ...list.filter((m) => m.uid !== key)] })

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-semibold text-teal-900">{label} <span className="font-normal text-teal-800/70">({media.length}/{max})</span></p>
        <Button size="sm" variant="outline" disabled={room <= 0} onClick={() => inputRef.current?.click()}>＋ Add photos or videos</Button>
        <input ref={inputRef} type="file" multiple accept="image/*,video/*" className="sr-only" tabIndex={-1} aria-label={`${label}: choose files`} onChange={onPick} />
      </div>
      <p className="mt-1 text-xs text-teal-800/70">Photos up to {MAX_IMAGE_MB} MB, videos up to {MAX_VIDEO_MB} MB.{allowCover && ' The first one is the cover.'}</p>
      {error && <p role="alert" className="mt-1 text-sm font-medium text-red-700">{error}</p>}

      {uploads.length > 0 && (
        <ul className="mt-3 space-y-2" aria-label="Uploads">
          {uploads.map((u) => (
            <li key={u.id} className={`rounded-lg border p-3 text-sm ${u.error ? 'border-red-200 bg-red-50' : 'border-sand-300 bg-white'}`}>
              <div className="flex items-center justify-between gap-3">
                <span className="min-w-0 truncate font-semibold text-teal-900">{u.name}</span>
                <button type="button" onClick={() => { controllers.current.get(u.id)?.abort(); drop(u.id) }} className="shrink-0 text-xs font-semibold text-teal-800 underline">
                  {u.error ? 'Dismiss' : 'Cancel'}{' '}<span className="sr-only">{u.name}</span>
                </button>
              </div>
              {u.error ? (
                <p role="alert" className="mt-1 text-red-800">{u.error}</p>
              ) : (
                <div role="progressbar" aria-label={`Uploading ${u.name}`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(u.progress * 100)} className="mt-2 h-2 overflow-hidden rounded-full bg-sand-200">
                  <div className="h-full bg-saffron-500 transition-all" style={{ width: `${Math.round(u.progress * 100)}%` }} />
                </div>
              )}
            </li>
          ))}
        </ul>
      )}

      {media.length > 0 && (
        <ul className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {media.map((m, i) => (
            <li key={m.uid} className="overflow-hidden rounded-xl border border-sand-300 bg-white">
              <div className="relative h-32 bg-teal-950">
                {m.type === 'video' ? (
                  <video src={m.url} preload="metadata" muted className="h-full w-full object-cover" aria-label={`Video ${i + 1}`} />
                ) : (
                  <img src={optimizeImage(m.url, 400)} alt={m.caption || `Photo ${i + 1}`} loading="lazy" className="h-full w-full object-cover" />
                )}
                {allowCover && i === 0 && <span className="absolute left-2 top-2 rounded-full bg-saffron-500 px-2 py-0.5 text-xs font-bold text-teal-950">Cover</span>}
              </div>
              <div className="space-y-2 p-2">
                <input value={m.caption} maxLength={200} onChange={(e) => setCaption(m.uid, e.target.value)} placeholder="Caption (optional)" aria-label={`Caption for ${m.type} ${i + 1}`}
                  className="block w-full rounded-md border border-sand-300 px-2 py-1.5 text-sm focus:border-saffron-500 focus:outline-none focus:ring-2 focus:ring-saffron-500/40" />
                <div className="flex gap-2">
                  {allowCover && i > 0 && <Button size="sm" variant="ghost" onClick={() => makeCover(m.uid)}>Make cover{' '}<span className="sr-only">({m.type} {i + 1})</span></Button>}
                  <Button size="sm" variant="ghost" onClick={() => remove(m.uid)}>Remove{' '}<span className="sr-only">{m.type} {i + 1}</span></Button>
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
