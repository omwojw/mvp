import { useEffect, useState } from 'react'
import { api, available, can, day, Item, Kind, Line, message, num, Order, Partner, shortage, useApi, User, won } from './api'

const word = (k: Kind) => k === 'SALE' ? '출고' : '입고'
const names = { REQUESTED: '결재 대기', PARTIAL: '부분', CANCELLED: '취소', REJECTED: '반려' }
export const Badge = ({ o }: { o: Pick<Order, 'status' | 'kind'> }) => <span className={'badge ' + o.status}>
  {o.status === 'OPEN' ? word(o.kind) + ' 대기' : o.status === 'DONE' ? word(o.kind) + ' 완료' : names[o.status] + (o.status === 'PARTIAL' ? ' ' + word(o.kind) : '')}</span>

export default function Orders({ kind, user, first, draft }: { kind: Kind; user: User; first?: number; draft?: Item[] }) {
  const sale = kind === 'SALE'
  const [list, reload] = useApi<Order[]>('/orders?kind=' + kind)
  const [open, setOpen] = useState(first)
  const [filter, setFilter] = useState('진행')
  const [form, setForm] = useState(!!draft)
  const [note, setNote] = useState('')
  const id = open ?? list?.[0]?.id
  const live = (o: Order) => ['REQUESTED', 'OPEN', 'PARTIAL'].includes(o.status)
  const shown = list?.filter(o => filter === '전체' || live(o) === (filter === '진행'))
  const [o, reloadOrder] = useApi<Order & { lines: Line[] }>(id ? '/orders/' + id : null)
  const done = async (text: string) => { setNote(text); await Promise.all([reload(), reloadOrder()]) }
  return <>
    <div className="tools"><div className="seg">{['진행', '종료', '전체'].map(f => <button key={f} className={f === filter ? 'on' : ''} onClick={() => setFilter(f)}>{f}</button>)}</div>
      <a className="btn" href={'/api/export/' + kind.toLowerCase()}>엑셀용 CSV</a>{can(user, sale ? 'SALES' : 'STOCK') && <button className="primary" onClick={() => setForm(true)}>{sale ? '수주 등록' : '발주 요청'}</button>}</div>
    {note && <p className="note" role="status">{note}</p>}
    <div className="two list"><section className="panel flush"><table>
      <thead><tr><th>번호</th><th>{sale ? '거래처' : '공급처'}</th><th>{sale ? '납기' : '입고 예정'}</th><th className="r">공급가액</th><th>{word(kind)}</th><th>상태</th></tr></thead>
      <tbody>{shown?.slice(0, 14).map(x => <tr key={x.id} className={'click' + (x.id === id ? ' on' : '')} onClick={() => { setOpen(x.id); setNote('') }}>
        <td>{x.no}</td><td><b>{x.partner}</b></td><td className={x.late ? 'bad' : ''}>{day(x.dueDate)}{x.late && ' 지남'}</td><td className="r">{num(x.amount)}</td>
        <td><span className="mini"><i style={{ width: x.done / x.qty * 100 + '%' }} /></span></td><td><Badge o={x} /></td></tr>)}</tbody></table>
      {shown && shown.length > 14 && <p className="more">최근 14건을 표시합니다. 전체 {shown.length}건은 CSV로 받을 수 있습니다.</p>}{shown?.length === 0 && <p className="more">해당하는 건이 없습니다.</p>}</section>
      {o && <Detail key={o.id + '-' + o.done + o.status} o={o} user={user} done={done} />}</div>
    {form && <Form kind={kind} draft={draft} close={() => setForm(false)} saved={async n => { setForm(false); setFilter('진행'); setOpen(n); setNote(sale ? '수주를 등록했습니다.' : '발주를 요청했습니다. 관리자 결재 후 입고할 수 있습니다.'); await reload() }} />}
  </>
}

function Detail({ o, user, done }: { o: Order & { lines: Line[] }; user: User; done: (t: string) => Promise<void> }) {
  const sale = o.kind === 'SALE', w = word(o.kind)
  const active = o.status === 'OPEN' || o.status === 'PARTIAL', stock = can(user, 'STOCK')
  const [qty, setQty] = useState<Record<number, number>>(() => Object.fromEntries(o.lines.map(l => [l.id, sale ? Math.min(l.qty - l.done, l.onHand) : l.qty - l.done])))
  const [error, setError] = useState(''), [busy, setBusy] = useState(false)
  const run = async (path: string, body: unknown, text: string) => {
    setBusy(true); setError('')
    try { await api(`/orders/${o.id}/${path}`, body); await done(text) } catch (e) { setError(message(e)); setBusy(false) }
  }
  const now = o.lines.reduce((s, l) => s + (qty[l.id] || 0) * l.price, 0)
  return <section className="panel detail">
    <div className="ph"><h2>{o.partner} <small>{o.no}</small></h2><Badge o={o} /></div>
    <dl><dt>{sale ? '수주일' : '발주일'}</dt><dd>{day(o.orderDate)}</dd><dt>{sale ? '납기일' : '입고 예정'}</dt><dd className={o.late ? 'bad' : ''}>{day(o.dueDate)}</dd><dt>담당</dt><dd>{o.createdBy}</dd>{!sale && <><dt>결재</dt><dd>{o.approvedBy ?? '대기 중'}</dd></>}</dl>
    <table><thead><tr><th>품목</th><th className="r">주문</th><th className="r">{w}</th><th className="r">현재고</th>{active && stock && <th className="r">이번 {w}</th>}</tr></thead>
      <tbody>{o.lines.map(l => { const left = l.qty - l.done, short = sale && active && l.onHand < left; return <tr key={l.id}><td><b>{l.name}</b><small>{l.code} · {won(l.price)}</small></td><td className="r">{num(l.qty)}</td><td className="r">{num(l.done)}</td>
        <td className={'r' + (short ? ' bad' : '')}>{num(l.onHand)}{short && <small className="bad">부족 {num(left - l.onHand)}</small>}</td>
        {active && stock && <td className="r"><input type="number" min={0} max={left} disabled={!left} value={qty[l.id]} aria-label={`${l.name} 이번 ${w}`} onChange={e => setQty({ ...qty, [l.id]: Math.max(0, Math.min(left, Math.floor(+e.target.value) || 0)) })} /></td>}</tr> })}</tbody></table>
    <div className="sums"><span>주문 공급가액 <b>{won(o.amount)}</b></span>{active && stock && <span>이번 전표 <b>{won(now + Math.floor(now / 10))}</b> <small>부가세 포함</small></span>}</div>
    {error && <p className="error" role="alert">{error}</p>}
    <div className="acts">
      {(o.status === 'OPEN' || o.status === 'REQUESTED') && can(user, sale ? 'SALES' : 'STOCK') && <button className="btn" disabled={busy} onClick={() => confirm('이 주문을 취소할까요?') && run('cancel', {}, '취소했습니다.')}>주문 취소</button>}
      {o.status === 'REQUESTED' && user.role === 'ADMIN' && <><button className="btn" disabled={busy} onClick={() => run('reject', {}, '반려했습니다.')}>반려</button><button className="primary" disabled={busy} onClick={() => run('approve', {}, '발주를 승인했습니다.')}>승인</button></>}
      {active && stock && <button className="primary" disabled={busy || !now} onClick={() => run('process', { lines: o.lines.map(l => ({ lineId: l.id, qty: qty[l.id] })) }, `${w} 처리하고 ${sale ? '매출' : '매입'} 전표를 만들었습니다.`)}>{w} 처리</button>}
    </div>
  </section>
}

function Form({ kind, draft, close, saved }: { kind: Kind; draft?: Item[]; close: () => void; saved: (id: number) => void }) {
  const sale = kind === 'SALE'
  const [partners] = useApi<Partner[]>('/partners'), [items] = useApi<Item[]>('/items')
  const [partner, setPartner] = useState(draft?.[0]?.supplierId ?? 0)
  const [due, setDue] = useState(() => { const d = new Date(); d.setDate(d.getDate() + 7); return d.toLocaleDateString('sv') })
  const [lines, setLines] = useState<{ itemId: number; qty: number }[]>(draft?.map(i => ({ itemId: i.id, qty: Math.max(1, shortage(i)) })) ?? [{ itemId: 0, qty: 1 }])
  const [error, setError] = useState(''), [busy, setBusy] = useState(false)
  useEffect(() => { const f = (e: KeyboardEvent) => e.key === 'Escape' && close(); addEventListener('keydown', f); return () => removeEventListener('keydown', f) }, [close])
  const usable = items?.filter(i => sale || i.supplierId === partner) ?? []
  const find = (id: number) => items?.find(i => i.id === id)
  const total = lines.reduce((s, l) => { const i = find(l.itemId); return s + (i ? (sale ? i.price : i.cost) * l.qty : 0) }, 0)
  const set = (n: number, v: Partial<{ itemId: number; qty: number }>) => setLines(lines.map((l, i) => i === n ? { ...l, ...v } : l))
  const save = async () => {
    setBusy(true); setError('')
    try { saved((await api<{ id: number }>('/orders', { kind, partnerId: partner || null, due, lines: lines.map(l => ({ itemId: l.itemId || null, qty: l.qty })) })).id) } catch (e) { setError(message(e)); setBusy(false) }
  }
  return <div className="modal"><div className="panel" role="dialog" aria-modal="true" aria-label={sale ? '수주 등록' : '발주 요청'}><h2>{sale ? '수주 등록' : '발주 요청'}</h2>
    <div className="fields"><label>{sale ? '거래처' : '공급처'}<select value={partner} onChange={e => { setPartner(+e.target.value); if (!sale) setLines([{ itemId: 0, qty: 1 }]) }}><option value={0}>선택</option>{partners?.filter(p => p.type === (sale ? 'CUSTOMER' : 'SUPPLIER')).map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
      <label>{sale ? '납기일' : '입고 예정일'}<input type="date" value={due} onChange={e => setDue(e.target.value)} /></label></div>
    <table><thead><tr><th>품목</th><th className="r">가용 재고</th><th className="r">수량</th><th className="r">금액</th><th /></tr></thead><tbody>{lines.map((l, n) => { const i = find(l.itemId); return <tr key={n}>
      <td><select aria-label="품목" value={l.itemId} onChange={e => set(n, { itemId: +e.target.value })}><option value={0}>선택</option>{usable.map(x => <option key={x.id} value={x.id} disabled={lines.some((y, m) => m !== n && y.itemId === x.id)}>{x.name} ({x.code})</option>)}</select></td>
      <td className={'r' + (sale && i && available(i) < l.qty ? ' bad' : '')}>{i ? num(available(i)) : '-'}</td><td className="r"><input aria-label="수량" type="number" min={1} value={l.qty || ''} onChange={e => set(n, { qty: Math.max(0, Math.floor(+e.target.value) || 0) })} /></td>
      <td className="r">{i ? won((sale ? i.price : i.cost) * l.qty) : '-'}</td><td className="r">{lines.length > 1 && <button className="link" onClick={() => setLines(lines.filter((_, m) => m !== n))}>삭제</button>}</td></tr> })}</tbody></table>
    <button className="link" onClick={() => setLines([...lines, { itemId: 0, qty: 1 }])}>+ 품목 추가</button>
    <div className="sums"><span>공급가액 <b>{won(total)}</b></span></div>{error && <p className="error" role="alert">{error}</p>}
    <div className="acts"><button className="btn" onClick={close}>닫기</button><button className="primary" disabled={busy} onClick={save}>{sale ? '등록' : '결재 요청'}</button></div></div></div>
}
