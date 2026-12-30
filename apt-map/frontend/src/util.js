export const eok = n => {
  const e = Math.floor(n / 10000), m = Math.round(n % 10000)
  return e ? e + '억' + (m ? ' ' + m.toLocaleString() : '') : m.toLocaleString() + '만'
}
export const short = n => (n / 10000).toFixed(1).replace('.0', '') + '억'
export const change = v => v == null ? '비교 불가' : (v > 0 ? '▲ ' : v < 0 ? '▼ ' : '') + Math.abs(v) + '%'
export const api = async path => { const r = await fetch('/api' + path); if (!r.ok) throw new Error('불러오지 못했습니다.'); return r.json() }
export const tone = v => v > 0 ? 'up' : v < 0 ? 'down' : 'flat'
