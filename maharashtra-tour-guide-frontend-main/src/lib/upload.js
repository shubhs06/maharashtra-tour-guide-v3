import axios from 'axios'
import { api, errorMessage } from './api'

// Photos and videos go from the browser straight to Cloudinary (never through our server):
//   1. ask our server for a short-lived signature   2. send the file to Cloudinary with it   3. keep the URL it returns.
// NOTE: this uses plain `axios`, not our API client, so our login token is never sent to a third party.

export const kindOf = (file) => (file.type?.startsWith('image/') ? 'image' : file.type?.startsWith('video/') ? 'video' : null)

export class UploadError extends Error {}

export function uploadErrorMessage(err) {
  if (err instanceof UploadError) return err.message
  if (err?.code === 'ERR_CANCELED') return ''
  if (err?.response?.status === 503) return 'Photo and video uploads are not set up on this site yet.'
  const cloudinary = err?.response?.data?.error?.message // errors from Cloudinary itself
  if (cloudinary) return `The upload was refused: ${cloudinary}`
  return errorMessage(err)
}

export async function uploadMedia(file, { onProgress, signal } = {}) {
  const kind = kindOf(file)
  if (!kind) throw new UploadError(`${file.name} is not a photo or a video.`)

  const sig = await api.uploads.sign(kind)
  if (file.size > sig.maxFileSizeMB * 1024 * 1024) {
    throw new UploadError(`${file.name} is too large. ${kind === 'video' ? 'Videos' : 'Photos'} can be up to ${sig.maxFileSizeMB} MB.`)
  }

  const body = new FormData()
  body.append('file', file)
  body.append('api_key', sig.apiKey)
  body.append('timestamp', String(sig.timestamp))
  body.append('folder', sig.folder)
  body.append('signature', sig.signature)

  const res = await axios.post(sig.uploadUrl, body, {
    signal,
    onUploadProgress: (e) => onProgress?.(e.total ? e.loaded / e.total : 0),
  })
  if (!res.data?.secure_url) throw new UploadError('The upload finished but no link came back. Please try again.')
  return { type: kind, url: res.data.secure_url }
}
