import Link from 'next/link'
import { notFound } from 'next/navigation'
import { ITEMS, MAX_QUOTES, messages, outliers, quotes, request } from '../../../lib/quote.ts'
import { db } from '../../../lib/server.ts'
import { pickQuote, sendMessage } from '../../actions.ts'
import { Plan } from '../../plan.tsx'
import { ActionForm, Refresh } from '../../ui.tsx'

const MARK: Record<string, string> = { high: '▲ 평균보다 높음', low: '▼ 평균보다 낮음', none: '견적에 없음' }
export default async function Page({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ chat?: string }> }) {
  const id = Number((await params).id), want = Number((await searchParams).chat), r = Number.isInteger(id) ? request(db(), id) : undefined
  if (!r) notFound()
  const list = quotes(db(), id), marks = outliers(list), chat = list.find(q => q.id === want) ?? list.find(q => q.status === 'PICKED') ?? list.filter(q => q.last).sort((a, b) => b.last! - a.last!)[0] ?? list[0]
  const min = Math.min(...list.map(q => q.total)), talk = chat ? messages(db(), chat.id) : []
  return <><Refresh /><div className="card head"><Plan spaces={r.spaces.split(',')} /><div><span className={'state ' + r.status}>{r.status === 'OPEN' ? `견적 ${r.quotes}/${MAX_QUOTES}개 도착` : '계약 완료'}</span><h1>{r.region} {r.kind} {r.size}평</h1><p>{r.spaces.replaceAll(',', ', ')} · 예산 {r.budget.toLocaleString()}만원 · 착공 희망 {r.start}</p><p>{r.memo}</p></div></div>
    {!list.length ? <p className="card empty">업체가 견적을 준비하고 있습니다. 도착하면 이 화면에 바로 나타납니다.</p> : <div className="compare"><section className="card scroll"><h2>견적 비교 <small>단위 만원</small></h2><table><thead><tr><th scope="col">항목</th>{list.map(q => <th scope="col" key={q.id} className={q.status}><b>{q.company.name}</b><small>★ {q.company.rating} ({q.company.reviews}) · {q.company.years}년차</small></th>)}</tr></thead>
      <tbody>{ITEMS.map((n, i) => <tr key={n}><th scope="row">{n}</th>{list.map((q, k) => <td key={q.id} className={q.status + ' ' + marks[i][k]}>{q.items[i] ? q.items[i].toLocaleString() : '-'}{marks[i][k] && <small>{MARK[marks[i][k]]}</small>}</td>)}</tr>)}
        <tr className="total"><th scope="row">합계</th>{list.map(q => <td key={q.id} className={q.status}><b>{q.total.toLocaleString()}</b><small>{q.total === min && list.length > 1 ? '가장 낮은 금액' : q.total > r.budget ? `예산보다 ${(q.total - r.budget).toLocaleString()} 높음` : '예산 안'}</small></td>)}</tr>
        <tr><th scope="row">공사 기간</th>{list.map(q => <td key={q.id} className={q.status}>{q.days}일</td>)}</tr><tr><th scope="row">A/S</th>{list.map(q => <td key={q.id} className={q.status}>{q.company.warranty}년</td>)}</tr><tr><th scope="row">한마디</th>{list.map(q => <td key={q.id} className={'note ' + q.status}>{q.note}</td>)}</tr>
        <tr><th scope="row"><span className="hide">선택</span></th>{list.map(q => <td key={q.id} className={q.status}>{q.status === 'PICKED' ? <span className="state CONTRACTED">계약한 업체</span> : q.status === 'CLOSED' ? <span className="state">마감</span> : <ActionForm action={pickQuote.bind(null, id, q.id)} label="이 업체와 계약" confirm={`${q.company.name}에 연락처를 공개하고 계약할까요?`} />}<Link className="talk" href={`?chat=${q.id}`} scroll={false}>대화하기</Link></td>)}</tr></tbody></table></section>
      {chat && <section className="card chat"><h2>{chat.company.name}</h2><div className="talks">{talk.map(m => <p key={m.id} className={m.sender}>{m.text}</p>)}{!talk.length && <small>견적에 대해 궁금한 점을 물어보세요.</small>}</div>{chat.status !== 'CLOSED' && <ActionForm key={chat.id} action={sendMessage.bind(null, chat.id, 'customer')} label="보내기" className="say" reset><input name="text" required maxLength={300} aria-label="메시지" placeholder="메시지 입력" /></ActionForm>}</section>}</div>}</>
}
