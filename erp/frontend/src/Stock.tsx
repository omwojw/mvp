import { FormEvent, useState } from 'react'
import { api, available, can, day, Item, message, num, shortage, useApi, User } from './api'
import type { Go } from './main'

const kinds: Record<string, string> = { IN: '입고', OUT: '출고', ADJUST: '조정' }
export default function Stock({ user, go }: { user: User; go: Go }) {
  const [items, reload] = useApi<Item[]>('/items')
  const [open, setOpen] = useState<number>()
  const [text, setText] = useState(''), [note, setNote] = useState(''), [error, setError] = useState('')
  const item = items?.find(i => i.id === open) ?? items?.[0]
  const [moves, reloadMoves] = useApi<{ id: number; movedOn: string; kind: string; qty: number; balance: number; ref: string; worker: string }[]>(item ? `/items/${item.id}/moves` : null)
  if (!items || !item) return null
  const short = items.filter(i => shortage(i) > 0), supplier = short[0]?.supplierId
  const adjust = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault(); const f = e.currentTarget, d = new FormData(f); setError(''); setNote('')
    try { await api(`/items/${item.id}/adjust`, { qty: +d.get('qty')!, reason: d.get('reason') }); f.reset(); setNote('재고를 조정했습니다.'); await Promise.all([reload(), reloadMoves()]) } catch (x) { setError(message(x)) }
  }
  return <>
    <div className="tools"><input type="search" placeholder="품목명, 코드 검색" aria-label="품목 검색" value={text} onChange={e => setText(e.target.value)} /><a className="btn" href="/api/export/items">엑셀용 CSV</a>
      {supplier !== undefined && can(user, 'STOCK') && <button className="primary" onClick={() => go('purchase', undefined, short.filter(i => i.supplierId === supplier))}>부족 품목 발주 ({short[0].supplier})</button>}</div>
    {note && <p className="note" role="status">{note}</p>}
    <div className="two list"><section className="panel flush"><table><thead><tr><th>품목</th><th className="r">현재고</th><th className="r">출고 예정</th><th className="r">가용</th><th className="r">입고 예정</th><th className="r">안전재고</th><th>상태</th></tr></thead>
      <tbody>{items.filter(i => (i.name + i.code + i.spec).toLowerCase().includes(text.trim().toLowerCase())).map(i => <tr key={i.id} className={'click' + (i.id === item.id ? ' on' : '')} onClick={() => { setOpen(i.id); setNote(''); setError('') }}>
        <td><b>{i.name}</b><small>{i.code} · {i.spec}</small></td><td className="r">{num(i.onHand)}</td><td className="r">{num(i.reserved)}</td><td className={'r' + (available(i) < i.safety ? ' bad' : '')}><b>{num(available(i))}</b></td><td className="r">{num(i.incoming)}</td><td className="r">{num(i.safety)}</td>
        <td><span className={'badge ' + (available(i) >= i.safety ? 'DONE' : shortage(i) ? 'REJECTED' : 'PARTIAL')}>{available(i) >= i.safety ? '정상' : shortage(i) ? '발주 필요' : '보충 예정'}</span></td></tr>)}</tbody></table></section>
      <section className="panel detail"><div className="ph"><h2>수불부 <small>{item.name} · {item.code}</small></h2></div>
        <table><thead><tr><th>일자</th><th>구분</th><th>근거</th><th className="r">수량</th><th className="r">잔량</th></tr></thead><tbody>{moves?.slice(0, 9).map(m => <tr key={m.id}><td>{day(m.movedOn)}</td><td>{kinds[m.kind]}</td><td>{m.ref}<small>{m.worker}</small></td><td className="r"><b>{m.qty > 0 ? '+' : ''}{num(m.qty)}</b></td><td className="r">{num(m.balance)}</td></tr>)}</tbody></table>
        {can(user, 'STOCK') && <form className="adjust" onSubmit={adjust} key={item.id}><h3>재고 조정</h3><input name="qty" type="number" placeholder="예: -3" aria-label="조정 수량" required /><input name="reason" maxLength={100} placeholder="사유 (실사, 불량 등)" aria-label="조정 사유" required /><button className="btn">조정</button></form>}{error && <p className="error" role="alert">{error}</p>}</section></div>
  </>
}
