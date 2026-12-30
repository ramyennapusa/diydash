/**
 * Center-crops an image File to a square, scales it to `side` px and returns a JPEG data URL.
 * Keeps profile photo uploads small (~50–150 KB) regardless of the original size.
 */
export async function fileToSquareJpeg(file, side = 512) {
  if (!file || !file.type.startsWith('image/')) throw new Error('Please choose an image file.')
  const url = URL.createObjectURL(file)
  try {
    const img = await new Promise((resolve, reject) => {
      const el = new Image()
      el.onload = () => resolve(el)
      el.onerror = () => reject(new Error("Couldn't read that image. Please try another one."))
      el.src = url
    })
    const crop = Math.min(img.naturalWidth, img.naturalHeight)
    if (!crop) throw new Error("Couldn't read that image. Please try another one.")
    const target = Math.min(side, crop)
    const canvas = document.createElement('canvas')
    canvas.width = target
    canvas.height = target
    const ctx = canvas.getContext('2d')
    const sx = (img.naturalWidth - crop) / 2
    const sy = (img.naturalHeight - crop) / 2
    ctx.drawImage(img, sx, sy, crop, crop, 0, 0, target, target)
    return canvas.toDataURL('image/jpeg', 0.82)
  } finally {
    URL.revokeObjectURL(url)
  }
}
