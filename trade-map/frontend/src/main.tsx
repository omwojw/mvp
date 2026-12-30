import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import './style.css'

interface Report {
  lat: number; lng: number; radius: number; category: string; stores: number; rivals: number; closedRate: number; people: number; perRival: number; rent: number
  byCategory: Record<string, number>; hours: number[]; ages: number[]; rivalSpots: [number, number][]; score: number; parts: { name: string; score: number; weight: number; basis: string }[]
}
const CATEGORIES = ['카페', '음식점', '편의점', '미용실', '주점', '의류'], HOURS = ['0–4시', '4–8시', '8–12시', '12–16시', '16–20시', '20–24시'], AGES = ['20대 이하', '30대', '40대', '50대', '60대 이상']
const RAMP = ['#dcebfb', '#b4d3f5', '#7fb2ec', '#4a8edc', '#1d62b5']
const num = (n: number) => n.toLocaleString('ko-KR')
const grade = (s: number) => s >= 70 ? '추천' : s >= 50 ? '보통' : '주의'

function Columns({ values }: { values: number[] }) {
  const [on, setOn] = useState<number>(), top = Math.max(1, ...values), peak = values.indexOf(Math.max(...values)), shown = on ?? peak
  return <div className="cols">{values.map((v, i) => <div key={i} onMouseEnter={() => setOn(i)} onMouseLeave={() => setOn(undefined)}><span>{i === shown ? num(v) : ''}</span><i style={{ height: v / top * 74 }} className={i === shown ? 'on' : ''} /><small>{HOURS[i]}</small></div>)}</div>
}
function Bars({ rows, mark }: { rows: [string, number][]; mark?: string }) {
  const top = Math.max(1, ...rows.map(r => r[1]))
  return <div className="bars">{rows.map(([k, v]) => <div key={k} className={k === mark ? 'on' : ''}><span>{k}</span><i><b style={{ width: v / top * 100 + '%' }} /></i><em>{num(v)}</em></div>)}</div>
}

function App() {
  const box = useRef<HTMLDivElement>(null), map = useRef<L.Map | null>(null), draw = useRef<L.LayerGroup | null>(null), heat = useRef<L.LayerGroup | null>(null)
  const [spot, setSpot] = useState<[number, number]>([37.5438, 127.0545]), [radius, setRadius] = useState(500), [category, setCategory] = useState('카페')
  const [r, setR] = useState<Report>(), [saved, setSaved] = useState<Report[]>([]), [layer, setLayer] = useState(true), [compare, setCompare] = useState(false), [error, setError] = useState('')
  useEffect(() => {
    const m = map.current = L.map(box.current!, { zoomControl: false, preferCanvas: true }).setView([37.5438, 127.0575], 15)
    L.control.zoom({ position: 'bottomleft' }).addTo(m)
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>' }).addTo(m)
    heat.current = L.layerGroup().addTo(m); draw.current = L.layerGroup().addTo(m)
    m.on('click', e => setSpot([e.latlng.lat, e.latlng.lng]))
    fetch('/api/cells').then(x => x.json()).then((cells: [number, number, number][]) => {
      const order = cells.map(c => c[2]).sort((a, b) => a - b), cut = [.4, .6, .78, .92].map(q => order[Math.floor(order.length * q)])
      for (const [lat, lng, n] of cells) L.rectangle([[lat - .00045, lng - .000565], [lat + .00045, lng + .000565]], { stroke: false, fillColor: RAMP[cut.filter(c => n >= c).length], fillOpacity: .5, interactive: false }).addTo(heat.current!)
    }).catch(() => setError('유동인구를 불러오지 못했습니다.'))
    return () => { m.remove() }
  }, [])
  useEffect(() => { if (layer) heat.current?.addTo(map.current!); else heat.current?.remove() }, [layer])
  useEffect(() => {
    const stop = new AbortController()
    fetch(`/api/analysis?lat=${spot[0]}&lng=${spot[1]}&radius=${radius}&category=${encodeURIComponent(category)}`, { signal: stop.signal }).then(x => { if (!x.ok) throw 0; return x.json() }).then(x => { setR(x); setError('') }).catch(e => { if (e?.name !== 'AbortError') setError('분석하지 못했습니다.') })
    return () => stop.abort()
  }, [spot, radius, category])
  useEffect(() => {
    const g = draw.current
    if (!g || !r) return
    g.clearLayers()
    L.circle([r.lat, r.lng], { radius: r.radius, color: '#12213a', weight: 2, fillOpacity: .04, interactive: false }).addTo(g)
    r.rivalSpots.forEach(p => L.circleMarker(p, { radius: 5, color: '#fff', weight: 1.5, fillColor: '#eb6834', fillOpacity: 1 }).bindTooltip(r.category + ' 경쟁점').addTo(g))
    saved.forEach((s, i) => L.marker([s.lat, s.lng], { icon: L.divIcon({ className: 'pin saved', html: String.fromCharCode(65 + i), iconSize: [28, 28] }) }).on('click', () => { setSpot([s.lat, s.lng]); setRadius(s.radius); setCategory(s.category) }).addTo(g))
    if (!saved.some(s => s.lat === r.lat && s.lng === r.lng)) L.marker([r.lat, r.lng], { icon: L.divIcon({ className: 'pin', html: '', iconSize: [22, 22] }) }).addTo(g)
  }, [r, saved])
  const has = r && saved.some(s => s.lat === r.lat && s.lng === r.lng && s.radius === r.radius && s.category === r.category)
  const rows: [string, (x: Report) => string | number][] = [['업종 / 반경', x => `${x.category} / ${x.radius}m`], ['하루 유동인구', x => num(x.people) + '명'], ['경쟁 점포', x => x.rivals + '곳'], ['점포당 유동인구', x => num(x.perRival) + '명'], ['1년 폐업률', x => x.closedRate + '%'], ['3.3㎡당 월세', x => x.rent + '만원']]
  return <>
    <div ref={box} className="map" />
    <div className="bar"><b>자리봄</b><select aria-label="업종" value={category} onChange={e => setCategory(e.target.value)}>{CATEGORIES.map(c => <option key={c}>{c}</option>)}</select>
      <div className="seg">{[300, 500, 1000].map(n => <button key={n} className={n === radius ? 'on' : ''} onClick={() => setRadius(n)}>{n === 1000 ? '1km' : n + 'm'}</button>)}</div>
      <label><input type="checkbox" checked={layer} onChange={e => setLayer(e.target.checked)} />유동인구</label></div>
    <div className="legend"><small>유동인구</small> 적음 {RAMP.map(c => <i key={c} style={{ background: c }} />)} 많음 <i className="dot" /> 경쟁점 <em>시연용 가상 데이터</em></div>
    <aside>{error && <p className="error">{error}</p>}{r && <>
      <div className="score"><div><small>반경 {r.radius}m · {r.category} 창업 적합도</small><b>{r.score}<small>점</small></b></div><span className={'g' + grade(r.score)}>{grade(r.score)}</span></div>
      {r.parts.map(p => <div className="part" key={p.name}><span>{p.name} <small>{p.weight}%</small></span><i><b style={{ width: p.score + '%' }} /></i><em>{p.score}</em><small>{p.basis}</small></div>)}
      <div className="facts"><div><small>하루 유동인구</small><b>{num(r.people)}</b></div><div><small>경쟁 점포</small><b>{r.rivals}</b></div><div><small>전체 점포</small><b>{num(r.stores)}</b></div></div>
      <h2>시간대별 유동인구</h2><Columns values={r.hours} /><h2>연령대별 유동인구</h2><Bars rows={AGES.map((a, i) => [a, r.ages[i]])} /><h2>업종별 점포 수</h2><Bars rows={Object.entries(r.byCategory)} mark={r.category} />
      <div className="acts"><button disabled={!!has || saved.length >= 3} onClick={() => setSaved([...saved, r])}>{has ? '후보로 담음' : saved.length >= 3 ? '후보는 3곳까지' : '후보지로 담기'}</button><button className="main" disabled={saved.length < 2} onClick={() => setCompare(true)}>후보 비교 ({saved.length})</button></div></>}</aside>
    {compare && <div className="modal"><section role="dialog" aria-modal="true" aria-label="후보지 비교"><h1>후보지 비교</h1><table><thead><tr><th />{saved.map((s, i) => <th key={i}><span className="pin saved">{String.fromCharCode(65 + i)}</span><b className={s.score === Math.max(...saved.map(x => x.score)) ? 'best' : ''}>{s.score}점</b><small>{grade(s.score)}</small></th>)}</tr></thead>
      <tbody>{rows.map(([n, f]) => <tr key={n}><td>{n}</td>{saved.map((s, i) => <td key={i}>{f(s)}</td>)}</tr>)}<tr><td /> {saved.map((_, i) => <td key={i}><button className="link" onClick={() => { const next = saved.filter((_, j) => j !== i); setSaved(next); if (next.length < 2) setCompare(false) }}>빼기</button></td>)}</tr></tbody></table><button className="main" onClick={() => setCompare(false)}>닫기</button></section></div>}
  </>
}
createRoot(document.getElementById('root')!).render(<App />)
