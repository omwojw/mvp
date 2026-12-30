import { useCallback, useEffect, useState } from 'react'
import Art from './Art'
import { api, Enrollment, Lesson, LessonDetail, ME, message, when, won } from './api'

export function Find({ open }: { open: (id: number) => void }) {
  const [list, setList] = useState<Lesson[]>([])
  const [category, setCategory] = useState('전체')
  useEffect(() => { api<Lesson[]>('/lessons').then(setList) }, [])
  return <>
    <section className="hero"><div><h1>이번 주말,<br />새로운 걸 배워볼까요?</h1><p>검증된 강사의 소규모 클래스를 원하는 날짜에 신청하세요.</p></div><Art name="pottery" /><Art name="guitar" /></section>
    <div className="chips">{['전체', ...new Set(list.map(l => l.category))].map(c =>
      <button key={c} className={c === category ? 'on' : ''} onClick={() => setCategory(c)}>{c}</button>)}</div>
    <div className="cards">{list.filter(l => category === '전체' || l.category === category).map(l =>
      <button key={l.id} className="lesson" onClick={() => open(l.id)}>
        <Art name={l.art} />
        <span className="meta">{l.category} · {l.level} · {l.place}</span>
        <b>{l.title}</b>
        <span className="by">{l.teacher} 강사 <i>★ {l.rating ?? '-'}</i> <small>후기 {l.reviews}</small></span>
        <span className="price"><strong>{won(l.price)}</strong><small>{l.next ? when(l.next) + '부터' : '일정 준비 중'}</small></span>
      </button>)}</div>
  </>
}

export function Detail({ id, back, done }: { id: number; back: () => void; done: () => void }) {
  const [l, setL] = useState<LessonDetail>()
  const [pick, setPick] = useState<number>()
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const load = useCallback(() => api<LessonDetail>('/lessons/' + id).then(setL), [id])
  useEffect(() => { load(); const t = setInterval(() => load().catch(() => {}), 4000); return () => clearInterval(t) }, [load])
  if (!l) return null
  const s = l.sessions.find(x => x.id === pick)
  const full = !!s && s.taken >= s.capacity
  const submit = async () => {
    setBusy(true); setError('')
    try { await api(`/sessions/${pick}/enroll`, { student: ME, waitlist: full }); done() }
    catch (e) { setError(message(e)); await load() }
    setBusy(false)
  }
  return <>
    <button className="back" onClick={back}>← 클래스 목록</button>
    <div className="detail">
      <div>
        <Art name={l.art} />
        <span className="meta">{l.category} · {l.level} · {l.place} · {l.minutes}분</span>
        <h1>{l.title}</h1><p>{l.about}</p>
        <div className="teacher"><i style={{ background: l.color }}>{l.teacher[0]}</i><span><b>{l.teacher} 강사</b><small>{l.bio}</small></span></div>
        <h2>수강 후기 <em>★ {l.rating ?? '-'}</em></h2>
        {l.review_list.map((r, i) => <div className="review" key={i}><b>{r.student[0]}*{r.student.at(-1)}</b><em>{'★'.repeat(r.rating)}</em><p>{r.text}</p></div>)}
      </div>
      <aside className="panel">
        <h2>일정 선택</h2>
        {l.sessions.map(x => {
          const left = x.capacity - x.taken
          return <button key={x.id} className={'session' + (x.id === pick ? ' on' : '')} onClick={() => { setPick(x.id); setError('') }}>
            <span><b>{when(x.start)}</b><small>정원 {x.capacity}명 중 {x.taken}명 신청</small><span className="gauge"><i style={{ width: x.taken / x.capacity * 100 + '%' }} /></span></span>
            <em className={left ? left <= 2 ? 'few' : '' : 'full'}>{left ? `${left}자리` : `대기 ${x.waiting}명`}</em>
          </button>
        })}
        <div className="total"><span>{full ? '지금 결제 금액' : '결제 금액'}</span><b>{won(full ? 0 : l.price)}</b></div>
        {full && <p className="hint">자리가 나면 순서대로 자동 확정되고, 그때 {won(l.price)}이 결제됩니다.</p>}
        {error && <p className="error" role="alert">{error}</p>}
        <button className="primary" disabled={!s || busy} onClick={submit}>{!s ? '일정을 선택해 주세요' : full ? '대기 신청하기' : '결제하고 신청하기'}</button>
        <p className="hint">3일 전까지 100%, 1~2일 전 50% 환불. 당일은 환불되지 않습니다.</p>
      </aside>
    </div>
  </>
}

const names = { CONFIRMED: '수강 확정', WAITING: '대기 중', CANCELLED: '취소됨' }
export function Mine() {
  const [list, setList] = useState<Enrollment[]>()
  const [note, setNote] = useState('')
  const [draft, setDraft] = useState<{ id: number; rating: number; text: string }>()
  const load = () => api<Enrollment[]>('/me?student=' + encodeURIComponent(ME)).then(setList)
  useEffect(() => { load() }, [])
  const run = async (f: () => Promise<string>) => { try { setNote(await f()) } catch (e) { setNote(message(e)) } load() }
  const cancel = (e: Enrollment) => {
    const refund = Math.floor(e.paid * e.refund_rate / 100)
    if (!confirm(e.status === 'WAITING' ? '대기를 취소할까요?' : `취소하면 ${won(refund)}이 환불됩니다. 취소할까요?`)) return
    run(async () => {
      const r = await api<{ refund: number; promoted: boolean }>(`/enrollments/${e.id}/cancel`, { student: ME })
      return e.status === 'WAITING' ? '대기를 취소했습니다.' : `취소했습니다. 환불 금액 ${won(r.refund)}`
    })
  }
  const review = () => draft && run(async () => {
    await api(`/enrollments/${draft.id}/review`, { student: ME, rating: draft.rating, text: draft.text }); setDraft(undefined); return '후기를 등록했습니다.'
  })
  return <>
    <h1>내 수강</h1>{note && <p className="note" role="status">{note}</p>}
    {list?.length === 0 && <p>아직 신청한 클래스가 없습니다.</p>}
    {list?.map(e => <article className="mine" key={e.id}>
      <Art name={e.art} />
      <div><span className={'tag ' + e.status}>{e.past && e.status === 'CONFIRMED' ? '수강 완료' : names[e.status]}{e.status === 'WAITING' && ` ${e.position}번째`}</span>
        <h2>{e.title}</h2><p>{when(e.start)} · {e.place} · {e.teacher} 강사</p></div>
      <div className="money"><b>{won(e.paid)}</b><small>{e.status === 'WAITING' ? '확정되면 결제' : e.refunded ? `환불 ${won(e.refunded)}` : '결제 완료'}</small></div>
      {!e.past && e.status !== 'CANCELLED' && <button className="line" onClick={() => cancel(e)}>{e.status === 'WAITING' ? '대기 취소' : '수강 취소'}</button>}
      {e.past && e.status === 'CONFIRMED' && (e.rating ? <span className="stars">{'★'.repeat(e.rating)}</span> : <button className="line" onClick={() => setDraft({ id: e.id, rating: 5, text: '' })}>후기 쓰기</button>)}
      {draft?.id === e.id && <div className="write">
        <span className="rate">{[1, 2, 3, 4, 5].map(n => <button key={n} aria-label={`${n}점`} className={n <= draft.rating ? 'on' : ''} onClick={() => setDraft({ ...draft, rating: n })}>★</button>)}</span>
        <input value={draft.text} maxLength={300} placeholder="수업은 어땠나요?" onChange={v => setDraft({ ...draft, text: v.target.value })} />
        <button className="primary" disabled={!draft.text.trim()} onClick={review}>등록</button></div>}
    </article>)}
  </>
}
