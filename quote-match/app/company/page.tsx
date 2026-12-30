import Link from 'next/link'
import { companies, ITEMS, messages, phoneFor, quotes, requests } from '../../lib/quote.ts'
import { db } from '../../lib/server.ts'
import { sendMessage, sendQuote } from '../actions.ts'
import { Plan } from '../plan.tsx'
import { ActionForm, Refresh } from '../ui.tsx'

const STATE = { SENT: '고객 검토 중', PICKED: '계약 성사', CLOSED: '다른 업체 선택' }
export default async function Page({ searchParams }: { searchParams: Promise<{ id?: string; request?: string }> }) {
  const q = await searchParams, all = companies(db()), me = all.find(c => c.id === Number(q.id)) ?? all[3], list = requests(db()), r = list.find(x => x.id === Number(q.request)) ?? list[0]
  const mine = r && quotes(db(), r.id).find(x => x.company_id === me.id)
  return <><Refresh /><div className="who"><h1>업체용</h1>{all.map(c => <Link key={c.id} href={`?id=${c.id}${r ? '&request=' + r.id : ''}`} className={c.id === me.id ? 'on' : ''}>{c.name}</Link>)}</div>
    <div className="biz"><section className="list">{list.map(x => { const sent = quotes(db(), x.id).find(y => y.company_id === me.id); return <Link key={x.id} href={`?id=${me.id}&request=${x.id}`} className={'card' + (x.id === r?.id ? ' sel' : '')}><Plan spaces={x.spaces.split(',')} /><div><b>{x.region} {x.kind} {x.size}평</b><p>{x.spaces.replaceAll(',', ', ')} · 예산 {x.budget.toLocaleString()}만원</p><span className={'state ' + (sent ? sent.status === 'PICKED' ? 'CONTRACTED' : '' : x.status)}>{sent ? STATE[sent.status] : x.status === 'OPEN' ? `견적 ${x.quotes}/5` : '마감'}</span></div></Link> })}</section>
      {r && <section className="card"><h2>{r.region} {r.kind} {r.size}평</h2><p>{r.memo}</p><p className="contact">{r.customer.slice(0, 1)}{mine?.status === 'PICKED' ? r.customer.slice(1) : '**'} 고객 · {phoneFor(r, mine?.status === 'PICKED')} {mine?.status !== 'PICKED' && <small>계약하면 공개됩니다</small>}</p>
        {mine ? <><h3>보낸 견적 {mine.total.toLocaleString()}만원 <small>{mine.days}일 · {STATE[mine.status]}</small></h3><div className="chat"><div className="talks flip">{messages(db(), mine.id).map(m => <p key={m.id} className={m.sender}>{m.text}</p>)}</div>{mine.status !== 'CLOSED' && <ActionForm key={mine.id} action={sendMessage.bind(null, mine.id, 'company')} label="보내기" className="say" reset><input name="text" required maxLength={300} aria-label="메시지" placeholder="메시지 입력" /></ActionForm>}</div></>
          : r.status !== 'OPEN' ? <p className="empty">마감된 요청입니다.</p> : <ActionForm key={me.id + '-' + r.id} action={sendQuote.bind(null, r.id, me.id)} label="견적 보내기" className="form"><h3>항목별 금액 <small>만원, 없는 항목은 비워 두세요</small></h3><div className="grid three">{ITEMS.map(n => <label key={n}>{n}<input name="item" type="number" min={0} max={20000} /></label>)}</div><label>공사 기간(일)<input name="days" type="number" min={1} max={180} required /></label><label>한마디<input name="note" required maxLength={200} placeholder="포함된 내용이나 강점" /></label></ActionForm>}</section>}</div></>
}
