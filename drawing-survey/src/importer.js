// 이미지·PDF 도면을 페이지 이미지로 변환한다. 원본 비율과 방향을 유지하고 긴 변은 3000px 까지.
import * as pdfjs from 'pdfjs-dist'
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url'
pdfjs.GlobalWorkerOptions.workerSrc = workerUrl

const MAX = 3000, MAX_PAGES = 20

function canvas(w, h) {
  const c = document.createElement('canvas')
  c.width = Math.round(w); c.height = Math.round(h)
  const ctx = c.getContext('2d')
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height)
  return [c, ctx]
}
const toPage = c => ({ w: c.width, h: c.height, url: c.toDataURL('image/jpeg', 0.9) })

async function fromPdf(file) {
  const task = pdfjs.getDocument({ data: await file.arrayBuffer(), cMapUrl: '/cmaps/', cMapPacked: true, standardFontDataUrl: '/standard_fonts/' })
  try {
    const doc = await task.promise
    if (doc.numPages > MAX_PAGES) throw new Error(`PDF는 ${MAX_PAGES}쪽까지 올릴 수 있습니다.`)
    const pages = []
    for (let n = 1; n <= doc.numPages; n++) {
      const page = await doc.getPage(n)
      const base = page.getViewport({ scale: 1 })
      const viewport = page.getViewport({ scale: MAX / Math.max(base.width, base.height) })
      const [c, ctx] = canvas(viewport.width, viewport.height)
      await page.render({ canvasContext: ctx, viewport }).promise
      pages.push(toPage(c))
    }
    return pages
  } finally { await task.destroy() }
}

async function fromImage(file) {
  const img = await createImageBitmap(file, { imageOrientation: 'from-image' })
  const scale = Math.min(1, MAX / Math.max(img.width, img.height))
  const [c, ctx] = canvas(img.width * scale, img.height * scale)
  ctx.drawImage(img, 0, 0, c.width, c.height)
  return [toPage(c)]
}

export async function importDrawing(file) {
  const pdf = /\.pdf$/i.test(file.name)
  if (!pdf && !/\.(png|jpe?g|webp)$/i.test(file.name)) throw new Error('PDF, PNG, JPG, WEBP 파일만 올릴 수 있습니다. DWG·DXF는 본 개발 범위입니다.')
  try {
    return { id: crypto.randomUUID(), name: file.name.replace(/\.[^.]+$/, ''), version: 'v1', pages: await (pdf ? fromPdf : fromImage)(file) }
  } catch (e) {
    throw new Error(e.message.includes('쪽까지') ? e.message : '도면을 읽지 못했습니다. 파일이 손상됐거나 암호가 걸려 있는지 확인해 주세요.')
  }
}
