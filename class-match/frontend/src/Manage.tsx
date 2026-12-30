import { FormEvent, useCallback, useEffect, useState } from 'react'
import { api, message, Settlement, TeacherData, when, won } from './api'

const monthName = (m: string) => `${m.slice(0, 4)}년 ${+m.slice(5)}월`
const state = (r: Settlement) => r.paid_at ? '지급 완료' : r.closed ? '지급 대기' : '집계 중'

export function Teacher() {
  const [t, setT] = useState<TeacherData>()
  const [open, setOpen] = useState<number>()
  const [note, setNote] = useState('')
  const load = useCallback(() => api<TeacherData>('/teachers/1').then(setT), [])
  useEffect(() => { load(); const i = setInterval(() => load().catch(() => {}), 4000); return () => clearInterval(i) }, [load])
  if (!t) return null
  const add = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const form = e.currentTarget, f = new FormData(form)
    try {
      await api('/teachers/1/sessions', { lesson_id: +f.get('lesson')!, start: f.get('start'), capacity: +f.get('capacity')! })
      setNote('새 일정을 열었습니다.'); form.reset()
    } catch (x) { setNote(message(x)) }
    load()
  }
  const seats = t.sessions.reduce((a, s) => [a[0] + s.taken, a[1] + s.capacity], [0, 0])
  const month = t.settlements.find(s => !s.closed)
  const shown = t.sessions.find(s => s.id === open) ?? t.sessions.find(s => s.people.some(p => p.status === 'WAITING')) ?? t.sessions[0]
  return <>
    <h1>{t.name} 강사님의 수업</h1>{note && <p className="note" role="status">{note}</p>}
    <div className="stats">
      <div><small>예정된 수업</small><b>{t.sessions.length}회</b></div>
      <div><small>좌석 신청률</small><b>{seats[1] ? Math.round(seats[0] / seats[1] * 100) : 0}%</b></div>
      <div><small>대기 중인 수강생</small><b>{t.sessions.flatMap(s => s.people).filter(p => p.status === 'WAITING').length}명</b></div>
      <div><small>이번 달 정산 예정</small><b>{won(month?.net ?? 0)}</b></div>
    </div>
    <div className="split">
      <section className="panel"><h2>예정된 일정</h2>
        {t.sessions.map(s => <button key={s.id} className={'session' + (s.id === shown?.id ? ' on' : '')} onClick={() => setOpen(s.id)}>
          <span><b>{when(s.start)}</b><small>{s.title}</small><span className="gauge"><i style={{ width: s.taken / s.capacity * 100 + '%' }} /></span></span>
          <em className={s.taken >= s.capacity ? 'full' : ''}>{s.taken}/{s.capacity}</em></button>)}
      </section>
      <div>
        {shown && <section className="panel"><h2>수강생 명단</h2><p>{when(shown.start)} · {shown.title}</p>
          <ul className="people">{shown.people.map((p, i) => <li key={p.id}><b>{p.student}</b>
            <span className={'tag ' + p.status}>{p.status === 'WAITING' ? `대기 ${i - shown.people.filter(x => x.status === 'CONFIRMED').length + 1}번` : p.promoted ? '대기에서 확정' : '확정'}</span></li>)}</ul>
          {!shown.people.length && <p className="hint">아직 신청한 수강생이 없습니다.</p>}</section>}
        <form className="panel" onSubmit={add}><h2>새 일정 열기</h2>
          <label>클래스<select name="lesson">{t.lessons.map(l => <option key={l.id} value={l.id}>{l.title}</option>)}</select></label>
          <div className="two"><label>날짜와 시간<input name="start" type="datetime-local" required /></label><label>정원<input name="capacity" type="number" min="1" max="50" defaultValue="6" required /></label></div>
          <button className="primary">일정 열기</button></form>
      </div>
    </div>
  </>
}

export function Admin() {
  const [data, setData] = useState<{ fee_rate: number; rows: Settlement[] }>()
  const [month, setMonth] = useState('')
  const [note, setNote] = useState('')
  const load = () => api<{ fee_rate: number; rows: Settlement[] }>('/admin/settlements').then(setData)
  useEffect(() => { load() }, [])
  if (!data) return null
  const months = [...new Set(data.rows.map(r => r.month))]
  const current = month || data.rows.find(r => r.closed)?.month || months[0]
  const list = data.rows.filter(r => r.month === current)
  const sum = (k: 'paid' | 'refunded' | 'fee' | 'net') => list.reduce((a, r) => a + r[k], 0)
  const pay = async (r: Settlement) => {
    if (!confirm(`${r.name} 강사에게 ${won(r.net)}을 지급 처리할까요?`)) return
    try { const x = await api<{ amount: number }>('/admin/payouts', { teacher_id: r.teacher_id, month: r.month }); setNote(`${r.name} 강사 ${won(x.amount)} 지급 처리했습니다.`) }
    catch (e) { setNote(message(e)) }
    load()
  }
  return <>
    <div className="head"><h1>강사 정산</h1><div className="chips">{months.map(m => <button key={m} className={m === current ? 'on' : ''} onClick={() => setMonth(m)}>{monthName(m)}</button>)}</div></div>
    {note && <p className="note" role="status">{note}</p>}
    <div className="stats"><div><small>결제 금액</small><b>{won(sum('paid'))}</b></div><div><small>환불 금액</small><b>{won(sum('refunded'))}</b></div>
      <div><small>플랫폼 수수료 {data.fee_rate}%</small><b>{won(sum('fee'))}</b></div><div><small>강사 지급액</small><b className="accent">{won(sum('net'))}</b></div></div>
    <section className="panel"><table>
      <thead><tr><th>강사</th><th>수강 인원</th><th>결제</th><th>환불</th><th>수수료</th><th>지급액</th><th>상태</th><th /></tr></thead>
      <tbody>{list.map(r => <tr key={r.teacher_id}>
        <td><span className="teacher"><i style={{ background: r.color }}>{r.name[0]}</i><b>{r.name}</b></span></td><td>{r.students}명</td><td>{won(r.paid)}</td><td>{won(r.refunded)}</td><td>{won(r.fee)}</td><td><b>{won(r.net)}</b></td>
        <td><span className={'tag ' + (r.paid_at ? 'CONFIRMED' : r.closed ? 'WAITING' : 'CANCELLED')}>{state(r)}</span></td>
        <td>{r.closed && !r.paid_at && <button className="line" onClick={() => pay(r)}>지급 처리</button>}</td></tr>)}</tbody>
    </table></section>
    <p className="hint">수업이 끝난 신청만 집계하며, 결제에서 환불을 뺀 금액에 수수료를 적용합니다. 지급은 달이 끝난 뒤 한 번만 할 수 있습니다.</p>
  </>
}
