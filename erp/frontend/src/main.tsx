import { FormEvent, useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { api, Item, message, User } from './api'
import Dashboard from './Dashboard'
import Orders from './Orders'
import Receivables from './Receivables'
import Stock from './Stock'
import './style.css'

const tabs = { home: '대시보드', sale: '수주·출고', purchase: '발주·입고', stock: '재고', money: '미수금' }
export type Tab = keyof typeof tabs
export type Go = (tab: Tab, id?: number, draft?: Item[]) => void
const roles = { ADMIN: '관리자', SALES: '영업', STOCK: '창고·구매' }

function Login({ done }: { done: (u: User) => void }) {
  const [error, setError] = useState('')
  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault(); const f = new FormData(e.currentTarget)
    try { done(await api<User>('/login', { login: f.get('login'), password: f.get('password') })) } catch (x) { setError(message(x)) }
  }
  return <form className="panel login" onSubmit={submit}><b className="logo">온흐름 ERP</b><label>아이디<input name="login" autoComplete="username" required autoFocus /></label><label>비밀번호<input name="password" type="password" autoComplete="current-password" required /></label>
    {error && <p className="error" role="alert">{error}</p>}<button className="primary">로그인</button><small>시연 계정: 관리자 admin, 영업 sales, 창고 stock<br />비밀번호는 모두 demo1234</small></form>
}

function App() {
  const [user, setUser] = useState<User | null>()
  const [view, setView] = useState<{ tab: Tab; id?: number; draft?: Item[]; n: number }>(() => { const h = location.hash.slice(1); return { tab: h in tabs ? h as Tab : 'home', n: 0 } })
  useEffect(() => { api<User>('/me').then(setUser).catch(() => setUser(null)) }, [])
  const go: Go = (tab, id, draft) => { setView({ tab, id, draft, n: view.n + 1 }); history.replaceState(null, '', '#' + tab); scrollTo(0, 0) }
  if (user === undefined) return null
  if (!user) return <Login done={setUser} />
  const { tab, id, draft, n } = view
  return <div className="shell"><aside><b className="logo">온흐름 ERP</b><nav>{(Object.keys(tabs) as Tab[]).map(t => <button key={t} className={t === tab ? 'on' : ''} aria-current={t === tab ? 'page' : undefined} onClick={() => go(t)}>{tabs[t]}</button>)}</nav>
    <div className="me"><b>{user.name}</b><small>{roles[user.role]}</small><button className="link" onClick={async () => { await api('/logout', {}); setUser(null) }}>로그아웃</button></div></aside>
    <main><h1>{tabs[tab]}</h1><div key={n}>{tab === 'home' ? <Dashboard go={go} /> : tab === 'sale' ? <Orders kind="SALE" user={user} first={id} /> : tab === 'purchase' ? <Orders kind="PURCHASE" user={user} first={id} draft={draft} /> : tab === 'stock' ? <Stock user={user} go={go} /> : <Receivables user={user} />}</div></main></div>
}
createRoot(document.getElementById('root')!).render(<App />)
