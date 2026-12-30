import { useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import './style.css'

type Key = 'cpu' | 'mem' | 'disk' | 'net'
type Point = Record<Key, number> & { at: number; cpu_max: number }
interface Server { id: number; name: string; role: string; last_seen: number; status: 'ok' | 'warn' | 'down'; now: Point | null; spark: number[]; issues: string[]; uptime: number; days: number[] }
interface Incident { id: number; server: string; title: string; detail: string; started: number; ended: number | null; note: string | null }
interface State { at: number; servers: Server[]; incidents: Incident[] }
const STATUS = { ok: '✓ 정상', warn: '! 주의', down: '✕ 중단' }
const METRICS: [Key, string, string, number?][] = [['cpu', 'CPU', '%', 90], ['mem', '메모리', '%', 92], ['disk', '디스크', '%', 90], ['net', '네트워크', 'Mbps']]
const when = (t: number) => new Date(t * 1000).toLocaleString('ko-KR', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false })
const span = (s: number) => s < 60 ? Math.round(s) + '초' : s < 3600 ? Math.round(s / 60) + '분' : Math.floor(s / 3600) + '시간 ' + Math.round(s % 3600 / 60) + '분'
const send = (path: string, method = 'POST', body?: unknown) => fetch('/api' + path, { method, headers: { 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined })

function Spark({ v }: { v: number[] }) {
  if (v.length < 2) return <svg viewBox="0 0 120 30" className="spark" />
  return <svg viewBox="0 0 120 30" preserveAspectRatio="none" className="spark" aria-hidden="true"><polyline points={v.map((n, i) => `${i / (v.length - 1) * 120},${29 - n / 100 * 28}`).join(' ')} fill="none" stroke="#2a78d6" strokeWidth="2" strokeLinejoin="round" vectorEffect="non-scaling-stroke" /></svg>
}
function Chart({ data, live, k, name, unit, limit, hours, now }: { data: Point[]; live: Point | null; k: Key; name: string; unit: string; limit?: number; hours: number; now: number }) {
  const [on, setOn] = useState<Point>()
  const W = 440, H = 150, L = 34, top = limit ? 100 : Math.max(50, Math.ceil(Math.max(0, ...data.map(d => d[k])) / 50) * 50), start = now - hours * 3600
  const x = (t: number) => Math.max(L, L + (t - start) / (hours * 3600) * (W - L - 6)), y = (v: number) => 10 + (1 - v / top) * (H - 34)
  const line = data.map(d => `${x(d.at).toFixed(1)},${y(d[k]).toFixed(1)}`), last = on ?? live
  return <div className="chart"><h3>{name}<b>{last ? last[k] : '-'}<small>{unit}</small></b>{on && <small>{when(on.at)}{k === 'cpu' && ` · 최고 ${on.cpu_max}%`}</small>}</h3>
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${name} 최근 ${hours}시간`} onMouseLeave={() => setOn(undefined)} onMouseMove={e => { const b = e.currentTarget.getBoundingClientRect(), p = (e.clientX - b.left) / b.width * W; if (data.length) setOn(data.reduce((a, d) => Math.abs(x(d.at) - p) < Math.abs(x(a.at) - p) ? d : a)) }}>
      <rect width={W} height={H} fill="transparent" />{[0, .5, 1].map(r => <g key={r}><path d={`M${L} ${y(top * r)}H${W}`} stroke="#e7e7e7" /><text x={L - 6} y={y(top * r) + 4} textAnchor="end">{top * r}</text></g>)}
      {line.length > 1 && <><path d={`M${line[0].split(',')[0]} ${y(0)}L${line.join('L')}L${line.at(-1)!.split(',')[0]} ${y(0)}Z`} fill="#2a78d6" opacity=".1" /><polyline points={line.join(' ')} fill="none" stroke="#2a78d6" strokeWidth="2" strokeLinejoin="round" /></>}
      {limit && <><path d={`M${L} ${y(limit)}H${W}`} stroke="#666" strokeWidth="1.5" strokeDasharray="6 4" /><text x={W - 4} y={y(limit) + 14} textAnchor="end">경보 {limit}%</text></>}
      {on && <><path d={`M${x(on.at)} 10V${y(0)}`} stroke="#999" /><circle cx={x(on.at)} cy={y(on[k])} r="4.5" fill="#2a78d6" stroke="#fff" strokeWidth="2" /></>}
      <text x={L} y={H - 4}>{hours}시간 전</text><text x={W} y={H - 4} textAnchor="end">지금</text></svg></div>
}
function Note({ i }: { i: Incident }) {
  const [text, setText] = useState(i.note ?? ''), [edit, setEdit] = useState(false), [error, setError] = useState('')
  const save = async () => { const r = await send(`/incidents/${i.id}/note`, 'PUT', { note: text.trim() }).catch(() => null); if (r?.ok) { setEdit(false); setError('') } else setError('저장하지 못했습니다.') }
  return edit ? <form className="write" onSubmit={e => { e.preventDefault(); save() }}><input autoFocus maxLength={300} value={text} placeholder="원인과 조치 내용" aria-label="원인과 조치 내용" onChange={e => setText(e.target.value)} /><button>저장</button>{error && <small className="bad">{error}</small>}</form>
    : <button className="link" onClick={() => setEdit(true)}>{text || '+ 원인과 조치 기록'}</button>
}

function App() {
  const [s, setS] = useState<State>(), [online, setOnline] = useState(true), [id, setId] = useState(3), [hours, setHours] = useState(6), [data, setData] = useState<{ key: string; rows: Point[] }>()
  useEffect(() => { const e = new EventSource('/api/stream'); e.onmessage = m => { setS(JSON.parse(m.data)); setOnline(true) }; e.onerror = () => setOnline(false); return () => e.close() }, [])
  const key = id + '-' + hours, minute = Math.floor((s?.at ?? 0) / 15)
  useEffect(() => { let live = true; fetch(`/api/servers/${id}/metrics?hours=${hours}`).then(r => r.ok ? r.json() : []).then(rows => { if (live) setData({ key, rows }) }).catch(() => {}); return () => { live = false } }, [id, hours, key, minute])
  if (!s) return <p className="wait">{online ? '불러오는 중입니다.' : '서버에 연결할 수 없습니다.'}</p>
  const cur = s.servers.find(x => x.id === id) ?? s.servers[0], bad = s.servers.filter(x => x.status !== 'ok'), down = bad.some(x => x.status === 'down')
  return <><header><b className="logo">서버온</b><span className={online ? '' : 'bad'}>{online ? `마지막 갱신 ${new Date(s.at * 1000).toLocaleTimeString('ko-KR')}` : '연결이 끊겨 다시 연결하는 중입니다'}</span></header>
    <main><div className={'banner ' + (down ? 'down' : bad.length ? 'warn' : 'ok')}><b>{down ? '응답하지 않는 서버가 있습니다' : bad.length ? '확인이 필요한 서버가 있습니다' : '모든 서버가 정상입니다'}</b><span>{bad.length ? bad.map(b => `${b.name}: ${b.issues.join(', ')}`).join(' / ') : `서버 ${s.servers.length}대 감시 중`}</span></div>
      <div className="servers">{s.servers.map(x => <button key={x.id} className={'panel server ' + x.status + (x.id === cur?.id ? ' on' : '')} onClick={() => setId(x.id)}><span className="row"><b>{x.name}</b><em>{STATUS[x.status]}</em></span><small>{x.role}</small><Spark v={x.spark} />
        <span className="vals">{METRICS.slice(0, 3).map(([k, n, , l]) => <span key={k}><small>{n}</small><b className={x.now && x.now[k] >= l! ? 'bad' : ''}>{x.status === 'down' || !x.now ? '-' : Math.round(x.now[k]) + '%'}</b></span>)}</span></button>)}</div>
      {cur && <section className="panel"><div className="row"><h2>{cur.name} <small>{cur.role}</small></h2><span className="demo"><small>시연</small><button onClick={() => send(`/demo/${cur.name}/cpu`)}>CPU 과부하</button><button onClick={() => send(`/demo/${cur.name}/down`)}>서버 중단</button><button onClick={() => send(`/demo/${cur.name}/ok`)}>복구</button></span>
        <span className="seg">{[1, 6, 24].map(h => <button key={h} className={h === hours ? 'on' : ''} onClick={() => setHours(h)}>{h}시간</button>)}</span></div>
        <div className="charts">{METRICS.map(([k, n, u, l]) => <Chart key={k} data={data?.key === key ? data.rows : []} live={cur.status === 'down' ? null : cur.now} k={k} name={n} unit={u} limit={l} hours={hours} now={s.at} />)}</div></section>}
      <div className="two"><section className="panel"><h2>30일 가동률</h2>{s.servers.map(x => <div className="up" key={x.id}><span>{x.name}</span><span className="days">{x.days.map((d, i) => <i key={i} className={d >= 99.99 ? '' : d >= 98 ? 'part' : 'low'} title={`${29 - i}일 전 ${d}%`} />)}</span><b>{x.uptime.toFixed(2)}%</b></div>)}<p className="key"><i /> 중단 없음 <i className="part" /> 2% 미만 중단 <i className="low" /> 2% 이상 중단</p></section>
        <section className="panel"><h2>장애 기록</h2>{s.incidents.slice(0, 6).map(i => <div className="inc" key={i.id}><span className={'dot ' + (i.ended ? '' : 'live')}>{i.ended ? '해결' : '진행 중'}</span><div><b>{i.server} · {i.title}</b><small>{when(i.started)} · {i.ended ? span(i.ended - i.started) + ' 지속' : span(s.at - i.started) + '째'} · {i.detail}</small><Note i={i} /></div></div>)}</section></div></main></>
}
createRoot(document.getElementById('root')!).render(<App />)
