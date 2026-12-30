import { useState } from 'react'

const SKILLS = ['리듬', '청음', '이론', '초견', '표현']

// 시연용 규칙 기반 피드백. 실제 서비스에서는 LLM API 로 작성하고 선생님이 검토한다.
function feedback(r) {
  const diff = r.after.map((v, i) => v - r.before[i])
  const best = diff.indexOf(Math.max(...diff)), weak = r.after.indexOf(Math.min(...r.after))
  const tips = { 리듬: '메트로놈에 맞춘 리듬 치기', 청음: '두 음 듣고 따라 부르기', 이론: '주 1회 이론 학습지', 초견: '매일 짧은 새 악보 읽기', 표현: '셈여림을 살려 녹음해 듣기' }
  return `${r.name} 학생은 지난 기간보다 ${SKILLS[best]} 영역이 ${diff[best]}점 올라 가장 크게 성장했습니다. ${r.note ? r.note + '. ' : ''}앞으로는 ${SKILLS[weak]} 영역을 함께 키우면 좋겠습니다. 추천 활동: ${tips[SKILLS[weak]]}.`
}

function Radar({ before, after }) {
  const point = (v, i) => {
    const a = -Math.PI / 2 + i * 2 * Math.PI / 5
    return [160 + Math.cos(a) * v * 1.1, 145 + Math.sin(a) * v * 1.1]
  }
  const poly = values => values.map((v, i) => point(v, i).join(',')).join(' ')
  return (
    <svg viewBox="0 0 320 270" className="radar">
      {[25, 50, 75, 100].map(v => <polygon key={v} points={poly(Array(5).fill(v))} fill="none" stroke="#e5e7eb" />)}
      <polygon points={poly(before)} fill="#94a3b822" stroke="#94a3b8" strokeWidth="2" strokeDasharray="5 4" />
      <polygon points={poly(after)} fill="#7c3aed33" stroke="#7c3aed" strokeWidth="2.5" />
      {SKILLS.map((s, i) => { const [x, y] = point(122, i); return <text key={s} x={x} y={y + 4} textAnchor="middle" fontSize="13">{s}</text> })}
    </svg>
  )
}

export default function Report({ data, save, academy }) {
  const [id, setId] = useState(data.reports[0].id)
  const r = data.reports.find(x => x.id === id)
  const patch = change => save({ ...data, reports: data.reports.map(x => x.id === id ? { ...x, ...change } : x) })

  return (
    <div className="bank">
      <section className="card noprint">
        <h3>성장 기록</h3>
        <select value={id} onChange={e => setId(Number(e.target.value))}>{data.reports.map(x => <option key={x.id} value={x.id}>{x.name} ({x.grade})</option>)}</select>
        <h4>이번 기간 점수</h4>
        {SKILLS.map((s, i) => <label key={s} className="slider">{s}
          <input type="range" min="0" max="100" value={r.after[i]} onChange={e => patch({ after: r.after.map((v, n) => n === i ? Number(e.target.value) : v) })} /><b>{r.after[i]}</b></label>)}
        <h4>선생님 메모</h4>
        <textarea rows="3" value={r.note} onChange={e => patch({ note: e.target.value })} />
        <button className="wide" onClick={() => patch({ feedback: feedback(r) })}>AI 피드백 생성</button>
        <button className="wide ghost" onClick={() => window.print()}>PDF 저장·인쇄</button>
      </section>
      <section className="sheet">
        <div className="shead"><div><b>{academy}</b><h2>{r.name} 학생 성장리포트</h2></div><p>{r.grade}<br />2026년 9월 → 12월</p></div>
        <div className="charts">
          <div><Radar before={r.before} after={r.after} /><p className="hint">점선 9월 · 보라색 12월</p></div>
          <table><thead><tr><th>영역</th><th>9월</th><th>12월</th><th>변화</th></tr></thead>
            <tbody>{SKILLS.map((s, i) => { const d = r.after[i] - r.before[i]; return <tr key={s}><td>{s}</td><td>{r.before[i]}</td><td><b>{r.after[i]}</b></td><td className={d < 0 ? 'down' : 'up'}>{d > 0 ? '+' : ''}{d}</td></tr> })}</tbody></table>
        </div>
        <h3>선생님의 피드백</h3>
        <textarea className="fb" rows="5" value={r.feedback} placeholder="'AI 피드백 생성'을 누른 뒤 선생님이 다듬어 주세요." onChange={e => patch({ feedback: e.target.value })} />
        <p className="printonly">{r.feedback}</p>
      </section>
    </div>
  )
}
