// 태블릿 저장소. 손상 기록과 전송 대기열을 한 트랜잭션으로 저장한다.
// (MVP 는 브라우저 IndexedDB, 실제 태블릿 앱은 SQLite)
const open = new Promise((resolve, reject) => {
  const req = indexedDB.open('survey', 2)
  req.onupgradeneeded = () => {
    for (const name of ['damages', 'outbox', 'drawings'])
      if (!req.result.objectStoreNames.contains(name)) req.result.createObjectStore(name, { keyPath: 'id' })
  }
  req.onsuccess = () => {
    req.result.onversionchange = () => req.result.close()
    resolve(req.result)
  }
  req.onerror = () => reject(req.error)
})

async function tx(mode, work) {
  const db = await open
  return new Promise((resolve, reject) => {
    const t = db.transaction(['damages', 'outbox', 'drawings'], mode)
    const out = work(t.objectStore('damages'), t.objectStore('outbox'), t.objectStore('drawings'))
    t.oncomplete = () => resolve(out)
    t.onerror = t.onabort = () => reject(t.error)
  })
}

const uid = () => crypto.randomUUID()
export const device = localStorage.device || (localStorage.device = '점검자 A-' + uid().slice(0, 4))

export async function load() {
  const [d, o, g] = await tx('readonly', (ds, os, gs) => [ds.getAll(), os.getAll(), gs.getAll()])
  return { damages: d.result, outbox: o.result, drawings: g.result }
}

export const addDrawing = drawing => tx('readwrite', (ds, os, gs) => gs.put({ ...drawing, synced: false }))

async function syncDrawings() {
  const local = (await load()).drawings
  for (const { synced, ...drawing } of local.filter(d => !d.synced)) {
    const res = await fetch('/api/drawings', { method: 'POST', body: JSON.stringify(drawing) })
    if (!res.ok) throw new Error('도면 전송 실패')
    await tx('readwrite', (ds, os, gs) => gs.put({ ...drawing, synced: true }))
  }
  for (const id of await (await fetch('/api/drawings')).json()) {
    if (local.some(d => d.id === id)) continue
    const drawing = await (await fetch('/api/drawings/' + id)).json()
    await tx('readwrite', (ds, os, gs) => gs.put({ ...drawing, synced: true }))
  }
}

export const write = (record, deleted = false) => tx('readwrite', (ds, os) => {
  const prev = os.get(record.id)
  prev.onsuccess = () => {
    const { id, version = 0, device: _d, deleted: _x, ...data } = record
    ds.put({ ...record, deleted })
    os.put({ id, opId: uid(), device, deleted, data, baseVersion: prev.result?.baseVersion ?? version })
  }
})

let running = false
export async function sync() {
  if (running) return
  running = true
  try {
    await syncDrawings()
    for (const op of (await load()).outbox) {
      if (op.conflict) continue
      const res = await fetch('/api/sync', { method: 'POST', body: JSON.stringify(op) })
      if (!res.ok) throw new Error('전송 실패')
      const result = await res.json()
      await tx('readwrite', (ds, os) => {
        const now = os.get(op.id)
        now.onsuccess = () => {
          if (result.status === 'conflict') return os.put({ ...now.result, conflict: result.server })
          const rec = ds.get(op.id)
          rec.onsuccess = () => ds.put({ ...rec.result, version: result.version })
          // 전송 중에 다시 고친 기록은 대기열에 남긴다
          if (now.result.opId === op.opId) os.delete(op.id)
          else os.put({ ...now.result, baseVersion: result.version })
        }
      })
    }
    const server = await (await fetch('/api/damages')).json()
    await tx('readwrite', (ds, os) => {
      const keys = os.getAllKeys()
      keys.onsuccess = () => server.filter(r => !keys.result.includes(r.id)).forEach(r => ds.put(r))
    })
  } finally { running = false }
}

export const resolveConflict = (op, keepMine) => tx('readwrite', (ds, os) => {
  if (keepMine) {
    const { conflict, ...rest } = op
    os.put({ ...rest, opId: uid(), baseVersion: conflict.version })
  } else {
    ds.put(op.conflict)
    os.delete(op.id)
  }
})
