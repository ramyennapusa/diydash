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

/**
 * Shrinks a picture for upload, matching the iPhone app: longest side ≤ 1600px, JPEG, and
 * lower quality until it is under ~1.8 MB (the upload API rejects requests over ~6 MB).
 * Returns base64 without the data-URL prefix.
 */
export async function fileToUploadJpeg(file, maxDimension = 1600, maxBytes = 1_800_000) {
  if (!file || !file.type.startsWith('image/')) throw new Error('Please choose an image file.')
  const url = URL.createObjectURL(file)
  try {
    const img = await new Promise((resolve, reject) => {
      const el = new Image()
      el.onload = () => resolve(el)
      el.onerror = () => reject(new Error(`Couldn't read ${file.name}.`))
      el.src = url
    })
    const longest = Math.max(img.naturalWidth, img.naturalHeight)
    if (!longest) throw new Error(`Couldn't read ${file.name}.`)
    const scale = longest > maxDimension ? maxDimension / longest : 1
    const canvas = document.createElement('canvas')
    canvas.width = Math.round(img.naturalWidth * scale)
    canvas.height = Math.round(img.naturalHeight * scale)
    canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height)
    let quality = 0.8
    let dataUrl = canvas.toDataURL('image/jpeg', quality)
    // base64 length * 3/4 ≈ bytes
    while (dataUrl.length * 0.75 > maxBytes && quality > 0.45) {
      quality -= 0.1
      dataUrl = canvas.toDataURL('image/jpeg', quality)
    }
    return dataUrl.split(',')[1]
  } finally {
    URL.revokeObjectURL(url)
  }
}
