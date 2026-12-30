import { useState } from 'react'

const won = n => n.toLocaleString('ko-KR') + '원'

export default function Ops({ data, save, academy }) {
  const [id, setId] = useState(data.students[0]?.id)
  const [msg, setMsg] = useState('')
  const [name, setName] = useState('')
  const students = data.students
  const cur = students.find(s => s.id === id)
  const patch = change => save({ ...data, students: students.map(s => s.id === id ? { ...s, ...change } : s) })
  const unpaid = students.filter(s => !s.paid)

  const add = e => {
    e.preventDefault()
    if (!name.trim()) return
    const next = { id: Date.now(), name: name.trim(), grade: '-', level: '-', day: '-', time: '-', fee: 150000, paid: false, parent: name.trim() + ' 학부모', attendance: null, lessons: [], consults: [] }
    save({ ...data, students: [...students, next] }); setId(next.id); setName('')
  }
  const addNote = key => e => {
    e.preventDefault()
    const text = e.target.note.value.trim()
    if (!text) return
    const d = new Date()
    patch({ [key]: [`${d.getMonth() + 1}/${d.getDate()} ${text}`, ...cur[key]] }); e.target.reset()
  }
  const write = kind => {
    const head = `[${academy}] ${cur.name} 학부모님, 안녕하세요.\n`
    setMsg(head + (kind === 'fee'
      ? `이번 달 수강료 ${won(cur.fee)} 납부 안내드립니다. 확인 부탁드립니다. 감사합니다.`
      : kind === 'absent'
        ? `오늘 ${cur.name} 학생이 결석하여 연락드립니다. 가능한 보강 시간을 알려주시면 일정을 잡아 드리겠습니다.`
        : `${cur.name} 학생은 현재 ${cur.level} 과정을 진행 중입니다. ${cur.lessons[0] ? '최근 수업: ' + cur.lessons[0] : ''}\n가정에서도 응원 부탁드립니다.`))
  }

  return (
    <>
      <div className="stats">
        <div className="card"><span>원생</span><b>{students.length}명</b></div>
        <div className="card"><span>오늘 출석</span><b>{students.filter(s => s.attendance === '출석').length}명</b></div>
        <div className="card"><span>보강 필요</span><b>{students.filter(s => s.attendance === '결석').length}명</b></div>
        <div className="card red"><span>수강료 미납 {unpaid.length}명</span><b>{won(unpaid.reduce((a, s) => a + s.fee, 0))}</b></div>
      </div>
      <div className="cols">
        <div>
          <section className="card">
            <h3>원생 · 출결 · 수납</h3>
            <div className="scroll"><table>
              <thead><tr><th>이름</th><th>학년</th><th>과정</th><th>수업</th><th>오늘 출결</th><th>수강료</th></tr></thead>
              <tbody>{students.map(s => <tr key={s.id} className={s.id === id ? 'sel' : ''} onClick={() => { setId(s.id); setMsg('') }}>
                <td><b>{s.name}</b></td><td>{s.grade}</td><td>{s.level}</td><td>{s.day} {s.time}</td>
                <td>{s.attendance ? <span className={'badge ' + (s.attendance === '결석' ? 'bad' : 'good')}>{s.attendance}</span> : '-'}</td>
                <td><span className={'badge ' + (s.paid ? 'good' : 'bad')}>{s.paid ? '완납' : '미납'}</span></td>
              </tr>)}</tbody>
            </table></div>
            <form className="row" onSubmit={add}><input value={name} onChange={e => setName(e.target.value)} placeholder="새 원생 이름" /><button>원생 등록</button></form>
          </section>
          <section className="card">
            <h3>신규 상담</h3>
            {data.inquiries.map((q, i) => <p key={i} className="line"><b>{q.name}</b><span>{q.memo}</span>
              <select value={q.status} onChange={e => save({ ...data, inquiries: data.inquiries.map((x, n) => n === i ? { ...x, status: e.target.value } : x) })}>
                {['상담 대기', '체험 예정', '등록 완료', '보류'].map(v => <option key={v}>{v}</option>)}
              </select></p>)}
          </section>
        </div>
        {cur && <section className="card">
          <h3>{cur.name} <small>{cur.grade} · {cur.level}</small></h3>
          <div className="row">
            {['출석', '결석', '보강'].map(v => <button key={v} className={cur.attendance === v ? '' : 'ghost'} onClick={() => patch({ attendance: v })}>{v}</button>)}
            <button className="ghost" onClick={() => patch({ paid: !cur.paid })}>{cur.paid ? '납부 취소' : '수납 처리'}</button>
          </div>
          {[['lessons', '수업 · 진도 기록'], ['consults', '상담 이력']].map(([key, title]) => <div key={key + cur.id}>
            <h4>{title}</h4>
            <form className="row" onSubmit={addNote(key)}><input name="note" placeholder="내용 입력" /><button className="ghost">추가</button></form>
            {cur[key].map((t, i) => <p key={i} className="note">{t}</p>)}
          </div>)}
          <h4>학부모 안내문 자동 작성</h4>
          <div className="row">
            <button className="ghost" onClick={() => write('lesson')}>수업 안내</button>
            <button className="ghost" onClick={() => write('absent')}>결석·보강</button>
            <button className="ghost" onClick={() => write('fee')}>수강료</button>
          </div>
          {msg && <><textarea rows="5" value={msg} onChange={e => setMsg(e.target.value)} /><button onClick={() => navigator.clipboard.writeText(msg)}>복사</button></>}
        </section>}
      </div>
    </>
  )
}
