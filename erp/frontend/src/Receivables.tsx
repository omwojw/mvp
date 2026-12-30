import { FormEvent, useState } from 'react'
import { api, can, day, message, num, Receivable, useApi, User, won } from './api'

interface Info { invoices: { id: number; no: string; total: number; settled: number; issuedOn: string; dueOn: string; lateDays: number }[]; payments: { id: number; paidOn: string; amount: number; worker: string }[] }
export default function Receivables({ user }: { user: User }) {
  const [list, reload] = useApi<Receivable[]>('/receivables')
  const [open, setOpen] = useState<number>()
  const [note, setNote] = useState(''), [error, setError] = useState('')
  const r = list?.find(x => x.id === open) ?? list?.[0]
  const [info, reloadInfo] = useApi<Info>(r ? '/receivables/' + r.id : null)
  if (!list || !r) return null
  const sum = (k: 'balance' | 'notDue' | 'late30' | 'lateMore') => list.reduce((s, x) => s + x[k], 0)
  const pay = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault(); const f = e.currentTarget, amount = +new FormData(f).get('amount')!; setError(''); setNote('')
    try { await api('/payments', { partnerId: r.id, amount }); f.reset(); setOpen(r.id); setNote(`${r.name} 입금 ${won(amount)}을 등록했습니다.`); await Promise.all([reload(), reloadInfo()]) } catch (x) { setError(message(x)) }
  }
  return <>
    <div className="kpis">{([['미수금 합계', 'balance'], ['기한 전', 'notDue'], ['연체 30일 이내', 'late30'], ['연체 30일 초과', 'lateMore']] as const).map(([n, k]) => <div className="panel" key={k}><small>{n}</small><b className={k === 'lateMore' && sum(k) ? 'bad' : ''}>{won(sum(k))}</b></div>)}</div>
    {note && <p className="note" role="status">{note}</p>}
    <div className="two list"><section className="panel flush"><table><thead><tr><th>거래처</th><th className="r">미수금</th><th className="r">기한 전</th><th className="r">30일 이내</th><th className="r">30일 초과</th></tr></thead>
      <tbody>{list.map(x => <tr key={x.id} className={'click' + (x.id === r.id ? ' on' : '')} onClick={() => { setOpen(x.id); setNote(''); setError('') }}><td><b>{x.name}</b><small>{x.manager} · 결제 조건 {x.terms}일</small></td><td className="r"><b>{num(x.balance)}</b></td><td className="r">{num(x.notDue)}</td><td className="r">{num(x.late30)}</td><td className={'r' + (x.lateMore ? ' bad' : '')}>{num(x.lateMore)}</td></tr>)}</tbody></table>
      <p className="more"><a className="link" href="/api/export/receivables">엑셀용 CSV 내려받기</a></p></section>
      <section className="panel detail"><div className="ph"><h2>{r.name} <small>{r.phone}</small></h2><b>{won(r.balance)}</b></div>
        <table><thead><tr><th>수주번호</th><th>매출일</th><th>기한</th><th className="r">청구액</th><th className="r">남은 금액</th></tr></thead><tbody>{info?.invoices.slice(0, 7).map(v => <tr key={v.id}><td>{v.no}</td><td>{day(v.issuedOn)}</td><td className={v.lateDays ? 'bad' : ''}>{day(v.dueOn)}{v.lateDays > 0 && <small className="bad">{v.lateDays}일 지남</small>}</td><td className="r">{num(v.total)}</td><td className="r"><b>{num(v.total - v.settled)}</b></td></tr>)}</tbody></table>
        {info && info.invoices.length > 7 && <p className="more">외 {info.invoices.length - 7}건</p>}{info?.invoices.length === 0 && <p>남은 미수금이 없습니다.</p>}
        {can(user, 'SALES') && r.balance > 0 && <form className="adjust" onSubmit={pay} key={r.id}><h3>입금 등록 <small>기한이 빠른 전표부터 채웁니다</small></h3><input name="amount" type="number" min={1} max={r.balance} placeholder="입금액" aria-label="입금액" required /><button className="primary">입금 등록</button></form>}{error && <p className="error" role="alert">{error}</p>}
        {!!info?.payments.length && <><h3>최근 입금</h3>{info.payments.slice(0, 3).map(p => <p className="paid" key={p.id}><span>{day(p.paidOn)} · {p.worker}</span><b>{won(p.amount)}</b></p>)}</>}</section></div>
  </>
}
