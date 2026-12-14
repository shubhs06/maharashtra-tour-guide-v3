// Cloudinary can resize and re-compress images on the fly just by changing the URL.
// Other URLs (or videos) are returned unchanged.
export function optimizeImage(url, width = 800) {
  if (typeof url !== 'string' || !url.includes('res.cloudinary.com') || !url.includes('/image/upload/')) return url
  return url.replace('/image/upload/', `/image/upload/f_auto,q_auto,w_${width}/`)
}
