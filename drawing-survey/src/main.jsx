import { useCallback, useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import Drawing, { DRAWING, heightOf, TYPES, W } from './Drawing'
import { importDrawing } from './importer'
import * as store from './store'
import './style.css'

const TOOLS = { move: '이동', point: '점', line: '선', area: '영역' }
const SHAPE = { point: '점', line: '선', area: '영역' }

function App() {
  const [data, setData] = useState({ damages: [], outbox: [], drawings: [] })
  const [drawingId, setDrawingId] = useState(localStorage.drawing || DRAWING.id)
  const [pageNo, setPageNo] = useState(1)
  const [upload, setUpload] = useState('')
  const [uploadError, setUploadError] = useState('')
  const [offline, setOffline] = useState(localStorage.offline === '1')
  const [netError, setNetError] = useState(!navigator.onLine)
  const [view, setView] = useState('survey')

  const refresh = useCallback(async () => setData(await store.load()), [])
  const syncNow = useCallback(async () => {
    if (localStorage.offline !== '1') {
      try { await store.sync(); setNetError(false) } catch { setNetError(true) }
    }
    await refresh()
  }, [refresh])

  useEffect(() => {
    syncNow()
    const timer = setInterval(syncNow, 3000)
    return () => clearInterval(timer)
  }, [syncNow])

  const toggle = () => {
    localStorage.offline = offline ? '0' : '1'
    setOffline(!offline)
    syncNow()
  }
  const save = async (record, deleted) => { await store.write(record, deleted); await syncNow() }

  const drawing = data.drawings.find(d => d.id === drawingId) || DRAWING
  const page = drawing.pages?.[pageNo - 1]
  const open = id => { localStorage.drawing = id; setDrawingId(id); setPageNo(1) }
  const onFile = async e => {
    const file = e.target.files[0]
    e.target.value = ''
    if (!file) return
    setUpload('도면 변환 중…'); setUploadError('')
    try {
      const next = await importDrawing(file)
      await store.addDrawing(next)
      await refresh()
      open(next.id); setView('survey'); syncNow()
    } catch (err) { setUploadError(err.message) }
    setUpload('')
  }

  const list = data.damages.filter(d => !d.deleted && d.drawing === drawing.id)
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
    .map((d, i) => ({ ...d, no: i + 1 }))
  const conflicts = data.outbox.filter(o => o.conflict)
  const pending = data.outbox.length - conflicts.length + data.drawings.filter(d => !d.synced).length
  const down = offline || netError

  return (
    <>
      <header>
        <b className="logo">망도</b>
        <span className="title">
          <select value={drawing.id} onChange={e => open(e.target.value)}>
            <option value={DRAWING.id}>{DRAWING.name} (샘플)</option>
            {data.drawings.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}
          </select>
          {drawing.pages?.length > 1 && <select value={pageNo} onChange={e => setPageNo(Number(e.target.value))}>
            {drawing.pages.map((_, i) => <option key={i} value={i + 1}>{i + 1} / {drawing.pages.length}쪽</option>)}
          </select>}
          <label className="upload">{upload || '＋ 도면 올리기'}<input type="file" accept=".pdf,.png,.jpg,.jpeg,.webp" hidden disabled={!!upload} onChange={onFile} /></label>
          <small>{drawing.version} · 기기 저장됨</small>
        </span>
        <span className={'pill ' + (down ? 'off' : 'on')}>{down ? '● 오프라인' : '● 온라인'}</span>
        <span className="pill">미전송 {pending}</span>
        <span className={'pill' + (conflicts.length ? ' warn' : '')}>충돌 {conflicts.length}</span>
        <button className="ghost" onClick={toggle}>{offline ? '연결 복구' : '시연: 통신 끊기'}</button>
        <button onClick={() => setView(view === 'survey' ? 'report' : 'survey')}>{view === 'survey' ? '보고서' : '조사 화면'}</button>
      </header>
      {uploadError && <p className="banner">{uploadError}</p>}
      {view === 'survey'
        ? <Survey key={drawing.id + pageNo} drawing={drawing} pageNo={pageNo} page={page} list={list} conflicts={conflicts} save={save} down={down} syncNow={syncNow} />
        : <Report drawing={drawing} list={list} unsent={pending + conflicts.length} />}
    </>
  )
}

function Survey({ drawing, pageNo, page, list, conflicts, save, down, syncNow }) {
  const H = heightOf(page)
  const onPage = list.filter(d => d.page === pageNo)
  const [tool, setTool] = useState('move')
  const [type, setType] = useState('균열')
  const [draft, setDraft] = useState([])
  const [selected, setSelected] = useState(null)
  const [cam, setCam] = useState({ x: 0, y: 0, z: 1 })
  const svg = useRef(null)
  const drag = useRef(null)
  const current = list.find(d => d.id === selected)

  const toDrawing = e => {
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(svg.current.querySelector('#plane').getScreenCTM().inverse())
    return [p.x / W, p.y / H]
  }
  const zoom = (factor, cx = W / 2, cy = H / 2) => setCam(c => {
    const z = Math.min(8, Math.max(1, c.z * factor))
    return { z, x: cx - (cx - c.x) * z / c.z, y: cy - (cy - c.y) * z / c.z }
  })

  useEffect(() => {
    const el = svg.current
    const wheel = e => {
      e.preventDefault()
      const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(el.getScreenCTM().inverse())
      zoom(e.deltaY < 0 ? 1.15 : 1 / 1.15, p.x, p.y)
    }
    el.addEventListener('wheel', wheel, { passive: false })
    return () => el.removeEventListener('wheel', wheel)
  }, [])

  const create = points => {
    const id = crypto.randomUUID()
    save({ id, drawing: drawing.id, drawingVersion: drawing.version, page: pageNo, shape: tool, type, points, width: '', length: '', note: '', createdAt: new Date().toISOString() })
    setSelected(id)
    setDraft([])
  }
  const down_ = e => {
    drag.current = { x: e.clientX, y: e.clientY, cam, moved: false }
  }
  const move = e => {
    const d = drag.current
    if (!d || e.buttons !== 1) return
    const dx = e.clientX - d.x, dy = e.clientY - d.y
    if (Math.hypot(dx, dy) > 5) d.moved = true
    if (d.moved) {
      const scale = 1 / svg.current.getScreenCTM().a
      setCam({ ...d.cam, x: d.cam.x + dx * scale, y: d.cam.y + dy * scale })
    }
  }
  const up = e => {
    const moved = drag.current?.moved
    drag.current = null
    if (moved) return
    if (tool === 'move') return setSelected(e.target.closest('[data-id]')?.dataset.id ?? null)
    const p = toDrawing(e)
    if (p.some(v => v < 0 || v > 1)) return
    if (tool === 'point') create([p])
    else setDraft([...draft, p])
  }
  const need = tool === 'area' ? 3 : 2
  const patch = change => { const { no, ...record } = current; save({ ...record, ...change }) }
  const otherEdit = async () => {
    await fetch('/api/demo/other', { method: 'POST', body: JSON.stringify({ id: current.id }) })
    if (!down) syncNow()
  }

  return (
    <main className="survey">
      <section className="canvas">
        <div className="toolbar">
          {Object.entries(TOOLS).map(([k, v]) => <button key={k} className={tool === k ? '' : 'ghost'} onClick={() => { setTool(k); setDraft([]) }}>{v}</button>)}
          <span className="sep" />
          {Object.entries(TYPES).map(([k, c]) => <button key={k} className={'type' + (type === k ? ' sel' : '')} style={{ '--c': c }} onClick={() => setType(k)}>{k}</button>)}
          <span className="sep" />
          <button className="ghost" onClick={() => zoom(1.4)}>＋</button>
          <button className="ghost" onClick={() => zoom(1 / 1.4)}>－</button>
          <button className="ghost" onClick={() => setCam({ x: 0, y: 0, z: 1 })}>{Math.round(cam.z * 100)}%</button>
          {draft.length >= need && <button onClick={() => create(draft)}>표시 완료</button>}
          {draft.length > 0 && <button className="ghost" onClick={() => setDraft([])}>취소</button>}
        </div>
        <svg ref={svg} viewBox={`0 0 ${W} ${H}`} className={'stage ' + tool} onPointerDown={down_} onPointerMove={move} onPointerUp={up}>
          <g id="plane" transform={`translate(${cam.x} ${cam.y}) scale(${cam.z})`}>
            <Drawing damages={onPage} page={page} selected={selected} draft={draft} width={W} height={H} />
          </g>
        </svg>
        <p className="hint">{tool === 'move' ? '끌어서 이동, 휠로 확대·축소' : tool === 'point' ? '도면을 눌러 표시' : `점을 ${need}개 이상 찍고 '표시 완료'`}</p>
      </section>
      <aside>
        {conflicts.map(op => <div key={op.id} className="card conflict">
          <b>같은 손상을 다른 점검자가 수정했습니다</b>
          <p>내 기록: 폭 {op.data.width || '-'}mm · {op.deleted ? '삭제' : op.data.note || '메모 없음'}</p>
          <p>서버 기록: 폭 {op.conflict.width || '-'}mm · {op.conflict.deleted ? '삭제' : op.conflict.note || '메모 없음'}</p>
          <div className="row">
            <button onClick={() => store.resolveConflict(op, true).then(syncNow)}>내 기록 반영</button>
            <button className="ghost" onClick={() => store.resolveConflict(op, false).then(syncNow)}>서버 기록 반영</button>
          </div>
        </div>)}
        {current && <div className="card" key={current.id + current.version}>
          <h3><i style={{ background: TYPES[current.type] }} />{current.no}. 손상 정보</h3>
          <label>유형<select value={current.type} onChange={e => patch({ type: e.target.value })}>{Object.keys(TYPES).map(t => <option key={t}>{t}</option>)}</select></label>
          <div className="row">
            <label>폭 (mm)<input inputMode="decimal" defaultValue={current.width} onBlur={e => e.target.value !== current.width && patch({ width: e.target.value })} /></label>
            <label>길이 (m)<input inputMode="decimal" defaultValue={current.length} onBlur={e => e.target.value !== current.length && patch({ length: e.target.value })} /></label>
          </div>
          <label>조사 내용<textarea rows="3" defaultValue={current.note} onBlur={e => e.target.value !== current.note && patch({ note: e.target.value })} /></label>
          <div className="row">
            <button className="ghost" onClick={() => { const { no, ...r } = current; save(r, true); setSelected(null) }}>삭제</button>
            <button className="ghost" onClick={otherEdit} disabled={!current.version}>시연: 다른 점검자 수정</button>
          </div>
        </div>}
        <div className="card">
          <h3>손상 목록 {list.length}건</h3>
          {list.length === 0 && <p className="hint">점·선·영역 도구로 손상을 표시하세요.</p>}
          {list.map(d => <button key={d.id} className={'item' + (d.id === selected ? ' sel' : '')} onClick={() => setSelected(d.id)}>
            <i style={{ background: TYPES[d.type] }} />{d.no}. {d.type} <span>{drawing.pages?.length > 1 && `${d.page}쪽 · `}{SHAPE[d.shape]}{d.width && ` · ${d.width}mm`}</span>
          </button>)}
        </div>
      </aside>
    </main>
  )
}

const Head = ({ drawing, sub }) => (
  <div className="rhead"><h2>외관조사 보고서</h2>
    <p>{drawing.name} · 도면 {drawing.version}{sub} · 조사일 {new Date().toLocaleDateString('ko-KR')}</p></div>
)

function Report({ drawing, list, unsent }) {
  // 손상이 있는 페이지마다 망도 한 장
  const found = [...new Set(list.map(d => d.page))].sort((a, b) => a - b)
  const pages = found.length ? found : [1]
  return (
    <main className="report">
      <div className="noprint rbar">
        {unsent > 0
          ? <p className="notice">전송 또는 충돌 정리가 안 된 기록이 {unsent}건 있어 출력할 수 없습니다.</p>
          : <p>A4 가로 양식입니다. 인쇄 창에서 'PDF로 저장'을 선택하세요.</p>}
        <button disabled={unsent > 0} onClick={() => window.print()}>PDF 출력</button>
      </div>
      {pages.map(n => {
        const here = list.filter(d => d.page === n)
        return <section className="sheet map" key={n}>
          <Head drawing={drawing} sub={drawing.pages?.length > 1 ? ` · ${n}쪽` : ''} />
          <Drawing damages={here} page={drawing.pages?.[n - 1]} />
          <p className="legend">{Object.entries(TYPES).map(([k, c]) => <span key={k}><i style={{ background: c }} />{k} {here.filter(d => d.type === k).length}건</span>)}</p>
        </section>
      })}
      <section className="sheet">
        <Head drawing={drawing} />
        <table>
          <thead><tr><th>번호</th><th>쪽</th><th>유형</th><th>표시</th><th>폭(mm)</th><th>길이(m)</th><th>조사 내용</th></tr></thead>
          <tbody>{list.map(d => <tr key={d.id}><td>{d.no}</td><td>{d.page}</td><td>{d.type}</td><td>{SHAPE[d.shape]}</td><td>{d.width || '-'}</td><td>{d.length || '-'}</td><td>{d.note}</td></tr>)}</tbody>
          <tfoot><tr><td colSpan="7">총 {list.length}건</td></tr></tfoot>
        </table>
      </section>
    </main>
  )
}

createRoot(document.getElementById('root')).render(<App />)
