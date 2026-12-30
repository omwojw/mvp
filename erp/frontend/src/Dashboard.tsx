import { useState } from 'react'
import { available, day, Item, Month, num, Order, Receivable, shortage, useApi, won } from './api'
import { Badge } from './Orders'
import type { Go } from './main'

const SERIES = [['sale', '매출', '#2a78d6'], ['purchase', '매입', '#eb6834']] as const
const man = (n: number) => n === 0 ? '0' : num(Math.round(n / 10000)) + '만'

function Chart({ data }: { data: Month[] }) {
  const [hover, setHover] = useState<number>()
  const [table, setTable] = useState(false)
  const W = 680, H = 250, L = 62, B = 28, T = 22
  const top = Math.max(1, ...data.flatMap(d => [d.sale, d.purchase]))
  const unit = 10 ** Math.floor(Math.log10(top / 4)), step = [1, 2, 5, 10].map(n => n * unit).find(s => s * 4 >= top)!
  const y = (v: number) => T + (H - B - T) * (1 - v / (step * 4))
  const band = (W - L) / data.length, bar = 24
  const column = (x: number, v: number) => { const h = H - B - y(v), r = Math.min(4, h); return `M${x} ${H - B}v${-(h - r)}q0 ${-r} ${r} ${-r}h${bar - 2 * r}q${r} 0 ${r} ${r}v${h - r}z` }
  const m = hover === undefined ? undefined : data[hover]
  return <section className="panel">
    <div className="ph"><h2>월별 매출·매입 <small>공급가액 기준</small></h2><span className="legend">{SERIES.map(([k, n, c]) => <span key={k}><i style={{ background: c }} />{n}</span>)}</span>
      <button className="link" onClick={() => setTable(!table)}>{table ? '차트로 보기' : '표로 보기'}</button></div>
    {table ? <table><thead><tr><th>월</th><th className="r">매출</th><th className="r">매입</th></tr></thead><tbody>{data.map(d => <tr key={d.ym}><td>{d.ym}</td><td className="r">{won(d.sale)}</td><td className="r">{won(d.purchase)}</td></tr>)}</tbody></table>
      : <div className="chart"><svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="최근 6개월 매출과 매입">
        {[0, 1, 2, 3, 4].map(i => <g key={i}><path d={`M${L} ${y(i * step)}H${W}`} stroke="#e7e7e7" /><text x={L - 10} y={y(i * step) + 4} textAnchor="end">{man(i * step)}</text></g>)}
        {data.map((d, i) => { const x = L + band * i + band / 2 - bar - 1; return <g key={d.ym} tabIndex={0} onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(undefined)} onFocus={() => setHover(i)} onBlur={() => setHover(undefined)}>
          <rect x={L + band * i} y={T - 10} width={band} height={H - B - T + 10} fill={hover === i ? '#f3f6fa' : 'transparent'} />
          {SERIES.map(([k, , c], j) => d[k] > 0 && <path key={k} d={column(x + j * (bar + 2), d[k])} fill={c} />)}
          {i === data.length - 1 && <text className="cap" x={x + bar / 2} y={y(d.sale) - 6} textAnchor="middle">{man(d.sale)}</text>}
          <text x={L + band * (i + .5)} y={H - 8} textAnchor="middle">{+d.ym.slice(5)}월</text></g> })}
      </svg>{m && hover !== undefined && <div className="tip" style={{ left: `${(L + band * (hover + .5)) / W * 100}%` }}><b>{m.ym}</b>{SERIES.map(([k, n, c]) => <span key={k}><i style={{ background: c }} />{n}<b>{won(m[k])}</b></span>)}</div>}</div>}
  </section>
}

export default function Dashboard({ go }: { go: Go }) {
  const [d] = useApi<{ monthly: Month[]; items: Item[]; receivables: Receivable[]; sales: Order[]; purchases: Order[] }>('/dashboard')
  if (!d) return null
  const last = d.monthly.at(-1), before = d.monthly.at(-2)
  const rate = last && before?.sale ? Math.round((last.sale - before.sale) / before.sale * 100) : undefined
  const late = d.receivables.reduce((s, r) => s + r.late30 + r.lateMore, 0)
  const short = d.items.filter(i => available(i) < i.safety)
  const requests = d.purchases.filter(o => o.status === 'REQUESTED')
  return <>
    <div className="kpis">
      <div className="panel"><small>{last ? +last.ym.slice(5) : ''}월 매출</small><b>{won(last?.sale ?? 0)}</b><span>{rate === undefined ? '' : `전월보다 ${Math.abs(rate)}% ${rate < 0 ? '감소' : '증가'}`}</span></div>
      <div className="panel"><small>미수금</small><b>{won(d.receivables.reduce((s, r) => s + r.balance, 0))}</b><span className={late ? 'bad' : ''}>연체 {won(late)}</span></div>
      <div className="panel"><small>출고 대기</small><b>{d.sales.length}건</b><span className={d.sales.some(o => o.late) ? 'bad' : ''}>납기 지남 {d.sales.filter(o => o.late).length}건</span></div>
      <div className="panel"><small>발주 결재 대기</small><b>{requests.length}건</b><span>{won(requests.reduce((s, o) => s + o.amount, 0))}</span></div>
    </div>
    <div className="two wide"><Chart data={d.monthly} />
      <section className="panel"><div className="ph"><h2>안전재고 미달</h2><button className="link" onClick={() => go('stock')}>재고 보기</button></div>
        {short.map(i => <div className="low" key={i.id}><div><b>{i.name}</b><small>{i.spec}</small></div><span><b className="bad">{num(available(i))}</b> / {num(i.safety)} {i.unit}</span>
          <div className="meter"><i style={{ width: Math.max(0, Math.min(100, available(i) / i.safety * 100)) + '%' }} /></div>
          <small>{shortage(i) ? `추가 발주 필요 ${num(shortage(i))}${i.unit}` : '발주로 보충 예정'}</small></div>)}{!short.length && <p>부족한 품목이 없습니다.</p>}</section></div>
    <div className="two">{([['처리할 수주', d.sales, 'sale'], ['진행 중인 발주', d.purchases, 'purchase']] as const).map(([t, list, tab]) =>
      <section className="panel" key={tab}><div className="ph"><h2>{t}</h2><button className="link" onClick={() => go(tab)}>전체 보기</button></div><table><tbody>{list.slice(0, 5).map(o =>
        <tr key={o.id} className="click" onClick={() => go(tab, o.id)}><td><b>{o.partner}</b></td><td>{o.no}</td><td className={o.late ? 'bad' : ''}>{day(o.dueDate)}</td><td className="r">{won(o.amount)}</td><td className="r"><Badge o={o} /></td></tr>)}</tbody></table></section>)}</div>
  </>
}
