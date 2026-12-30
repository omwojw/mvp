import { useState } from 'react'
import { api } from './api'
import { TYPES } from '../theory'

const SHARPS = [38, 35, 39, 36, 33, 37, 34], FLATS = [34, 37, 33, 36, 32, 35, 31]

function Staff({ clef, notes, chord, sig = 0 }) {
  const base = clef === 'bass' ? 18 : 30 // 맨 아래 줄의 음
  const y = step => 70 - (step - base) * 6
  const x = i => chord ? 120 : 100 + i * 70
  return (
    <svg viewBox="0 0 240 100" className="staff">
      {[0, 1, 2, 3, 4].map(i => <path key={i} d={`M8 ${22 + i * 12}H232`} stroke="#222" />)}
      <text x="12" y={clef === 'bass' ? 55 : 72} fontSize={clef === 'bass' ? 46 : 64} fontFamily="Apple Symbols, serif">{clef === 'bass' ? '𝄢' : '𝄞'}</text>
      {Array.from({ length: Math.abs(sig) }, (_, i) => <text key={i} x={52 + i * 13} y={y((sig > 0 ? SHARPS : FLATS)[i]) + (sig > 0 ? 7 : 5)} fontSize="22">{sig > 0 ? '♯' : '♭'}</text>)}
      {notes.map((n, i) => {
        const ledger = []
        for (let s = base - 2; s >= n; s -= 2) ledger.push(s)
        for (let s = base + 10; s <= n; s += 2) ledger.push(s)
        return <g key={i}>
          {ledger.map(s => <path key={s} d={`M${x(i) - 13} ${y(s)}h26`} stroke="#222" />)}
          <ellipse cx={x(i)} cy={y(n)} rx="8" ry="5.6" fill="none" stroke="#111" strokeWidth="3" />
        </g>
      })}
    </svg>
  )
}

export default function Bank({ academy }) {
  const [types, setTypes] = useState(['note', 'interval', 'key', 'triad'])
  const [level, setLevel] = useState(2)
  const [count, setCount] = useState(8)
  const [items, setItems] = useState([])
  const [answers, setAnswers] = useState(false)
  const [logo, setLogo] = useState(localStorage.logo || '')
  const [error, setError] = useState('')

  const make = async () => {
    setError('')
    try { setItems(await api('/generate', { types, level, count })) } catch (e) { setError(e.message) }
  }
  const onLogo = e => {
    const file = e.target.files[0]
    if (!file || !file.type.startsWith('image/')) return
    if (file.size > 500000) return setError('로고는 500KB 이하 이미지를 올려 주세요.')
    const reader = new FileReader()
    reader.onload = () => { setLogo(reader.result); localStorage.logo = reader.result }
    reader.readAsDataURL(file)
  }

  return (
    <div className="bank">
      <section className="card noprint">
        <h3>문제 만들기</h3>
        <h4>수준</h4>
        <div className="row">{['초급', '중급', '고급'].map((v, i) => <button key={v} className={level === i + 1 ? '' : 'ghost'} onClick={() => setLevel(i + 1)}>{v}</button>)}</div>
        <h4>유형</h4>
        {Object.entries(TYPES).map(([k, t]) => <label key={k} className="check"><input type="checkbox" checked={types.includes(k)} onChange={e => setTypes(e.target.checked ? [...types, k] : types.filter(v => v !== k))} />{t.label}</label>)}
        <h4>문항 수</h4>
        <select value={count} onChange={e => setCount(Number(e.target.value))}>{[4, 8, 12, 16].map(n => <option key={n} value={n}>{n}문항</option>)}</select>
        <h4>학원 로고</h4>
        <input type="file" accept="image/*" onChange={onLogo} />
        <button className="wide" disabled={!types.length} onClick={make}>학습지 생성</button>
        {error && <p className="error">{error}</p>}
        {items.length > 0 && <div className="row">
          <button className="ghost" onClick={() => setAnswers(!answers)}>{answers ? '학습지 보기' : '정답지 보기'}</button>
          <button onClick={() => window.print()}>PDF 저장·인쇄</button>
        </div>}
      </section>
      <section className="sheet">
        <div className="shead">
          {logo && <img src={logo} alt="학원 로고" />}
          <div><b>{academy}</b><h2>음악이론 {['초급', '중급', '고급'][level - 1]} {answers ? '정답지' : '학습지'}</h2></div>
          <p>이름: ____________<br />날짜: ____________</p>
        </div>
        {items.length === 0 ? <p className="hint">왼쪽에서 수준과 유형을 고르고 '학습지 생성'을 누르세요.</p>
          : <ol>{items.map((q, i) => <li key={i}>
            <p>{i + 1}. {q.q}</p>
            {q.clef && <Staff {...q} />}
            <p className="ans">답: {answers ? <b>{q.a}</b> : '________________'}</p>
          </li>)}</ol>}
      </section>
    </div>
  )
}
