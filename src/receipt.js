import { guessCategory } from './logic.js'

// Shrink a photo so it can be stored with the expense (~100 KB).
export function compressImage(file, max = 1100, quality = 0.6) {
  return new Promise((resolve, reject) => {
    const img = new Image()
    const url = URL.createObjectURL(file)
    img.onload = () => {
      const scale = Math.min(1, max / Math.max(img.width, img.height))
      const c = document.createElement('canvas')
      c.width = Math.round(img.width * scale); c.height = Math.round(img.height * scale)
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height)
      URL.revokeObjectURL(url)
      resolve(c.toDataURL('image/jpeg', quality))
    }
    img.onerror = reject
    img.src = url
  })
}

const TOTAL_WORDS = /סה"?כ|סה״כ|סהכ|לתשלום|סך הכל|לשלם|total|amount due/i
function numbersIn(line) {
  return [...line.matchAll(/\d{1,3}(?:,\d{3})+(?:\.\d{1,2})?|\d+(?:\.\d{1,2})?/g)]
    .map(m => parseFloat(m[0].replace(/,/g, '')))
    .filter(n => n > 0 && n < 100000)
}
export function parseTotal(text) {
  const lines = text.split('\n')
  const cands = []
  lines.forEach((l, i) => {
    if (TOTAL_WORDS.test(l)) {
      cands.push(...numbersIn(l))
      if (i + 1 < lines.length) cands.push(...numbersIn(lines[i + 1]))
    }
  })
  const decimals = cands.filter(n => !Number.isInteger(n))
  if (decimals.length) return Math.max(...decimals)
  if (cands.length) return Math.max(...cands)
  const all = lines.flatMap(l => [...l.matchAll(/\d+\.\d{2}/g)].map(m => parseFloat(m[0])))
  return all.length ? Math.max(...all) : null
}

// OCR runs on the phone itself (Hebrew + English); nothing is sent to a third party.
export async function scanReceipt(file, categories, onProgress) {
  const { createWorker } = await import('tesseract.js')
  const worker = await createWorker(['heb', 'eng'], 1, {
    logger: m => { if (m.status === 'recognizing text') onProgress?.(m.progress) },
  })
  try {
    const { data: { text } } = await worker.recognize(file)
    return { text, amount: parseTotal(text), categoryId: guessCategory(categories, text) }
  } finally {
    await worker.terminate()
  }
}
