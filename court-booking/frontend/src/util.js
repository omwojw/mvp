export const won = n => n.toLocaleString('ko-KR') + '원'
export const pad = n => String(n).padStart(2, '0')
export const iso = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
export const days = Array.from({ length: 14 }, (_, i) => {
  const d = new Date()
  d.setDate(d.getDate() + i)
  return { iso: iso(d), day: d.getDate(), week: '일월화수목금토'[d.getDay()], month: d.getMonth() + 1, dow: d.getDay() }
})
export const label = s => {
  const [y, m, d] = s.split('-').map(Number)
  return `${m}월 ${d}일 (${'일월화수목금토'[new Date(y, m - 1, d).getDay()]})`
}
export const isPast = (date, hour) => new Date(`${date}T${pad(hour)}:00:00`) <= new Date()
// 연속된 시간을 묶어 "10:00–12:00"으로 표시
export const ranges = hours => {
  const out = []
  for (const h of [...hours].sort((a, b) => a - b)) {
    const last = out.at(-1)
    if (last && last[1] === h) last[1] = h + 1
    else out.push([h, h + 1])
  }
  return out.map(([a, b]) => `${pad(a)}:00–${pad(b)}:00`).join(', ')
}
export async function api(path, body) {
  const r = await fetch('/api' + path, body && {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  })
  const data = await r.json().catch(() => ({}))
  if (!r.ok) throw new Error(data.message || '요청을 처리하지 못했습니다.')
  return data
}
