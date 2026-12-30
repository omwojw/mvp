import { useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { api } from './api'
import Ops from './Ops'
import Bank from './Bank'
import Report from './Report'
import './style.css'

const PRODUCTS = {
  ops: { name: '운영 관리', price: '월 19,000원', color: '#2563eb', desc: '원생·출결·수강료·상담·안내문', icon: '🗂' },
  bank: { name: '음악이론 문제은행', price: '월 15,000원', color: '#059669', desc: '수준별 문제·학습지·정답지 PDF', icon: '🎼' },
  report: { name: '성장리포트', price: '월 12,000원', color: '#7c3aed', desc: '성장 비교 그래프·AI 피드백', icon: '📈' },
}

function Login({ done }) {
  const [signup, setSignup] = useState(false)
  const [f, setF] = useState({ email: 'demo@demo.com', password: 'demo1234', academy: '' })
  const [error, setError] = useState('')
  const submit = async e => {
    e.preventDefault()
    try { localStorage.token = (await api(signup ? '/signup' : '/login', f)).token; done() } catch (err) { setError(err.message) }
  }
  const input = (key, props) => <input value={f[key]} onChange={e => setF({ ...f, [key]: e.target.value })} {...props} />
  return (
    <form className="login card" onSubmit={submit}>
      <h2>♪ 음악원 도구상자</h2>
      <p className="hint">음악학원·교습소를 위한 프로그램</p>
      {input('email', { placeholder: '이메일' })}
      {input('password', { type: 'password', placeholder: '비밀번호 (8자 이상)' })}
      {signup && input('academy', { placeholder: '학원명' })}
      <button className="wide">{signup ? '회원가입' : '로그인'}</button>
      {error && <p className="error">{error}</p>}
      <button type="button" className="link" onClick={() => { setSignup(!signup); setError(''); setF({ email: '', password: '', academy: '' }) }}>{signup ? '로그인으로' : '회원가입'}</button>
    </form>
  )
}

function Program({ id, me }) {
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  useEffect(() => { if (id !== 'bank') api('/data/' + id).then(setData).catch(e => setError(e.message)) }, [id])
  const save = next => { setData(next); api('/data/' + id, next, 'PUT').then(() => setError('')).catch(() => setError('저장하지 못했습니다. 연결을 확인해 주세요.')) }
  if (id === 'bank') return <Bank academy={me.academy} />
  const View = id === 'ops' ? Ops : Report
  return <>{error && <p className="error">{error}</p>}{data && <View data={data} save={save} academy={me.academy} />}</>
}

function App() {
  const [me, setMe] = useState(null)
  const [ready, setReady] = useState(false)
  const [page, setPage] = useState(location.hash.slice(1) || 'store')
  const load = () => api('/me').then(setMe).catch(() => setMe(null)).finally(() => setReady(true))
  useEffect(() => {
    load()
    const onHash = () => setPage(location.hash.slice(1) || 'store')
    addEventListener('hashchange', onHash)
    return () => removeEventListener('hashchange', onHash)
  }, [])
  if (!ready) return null
  if (!me) return <Login done={load} />

  const buy = async program => {
    if (!confirm(`${PRODUCTS[program].name} 결제를 진행합니다. (시연용: 실제 결제 없음)`)) return
    await api('/buy', { program }); await load()
  }
  const allowed = me.licenses.includes(page)
  return (
    <>
      <header>
        <a className="logo" href="#store">♪ 음악원 도구상자</a>
        <nav>{Object.entries(PRODUCTS).map(([k, p]) => <a key={k} href={'#' + k} className={page === k ? 'on' : ''}>{!me.licenses.includes(k) && '🔒 '}{p.name}</a>)}</nav>
        <span>{me.academy}</span>
        <button className="ghost" onClick={() => { delete localStorage.token; setMe(null) }}>로그아웃</button>
      </header>
      <main>
        {PRODUCTS[page] && allowed ? <Program key={page} id={page} me={me} /> : <>
          <h1>{PRODUCTS[page] ? `${PRODUCTS[page].name}은 구매 후 이용할 수 있습니다` : '필요한 프로그램만 골라 쓰세요'}</h1>
          <p className="hint">프로그램별로 따로 구매하며, 구매한 계정만 이용할 수 있습니다.</p>
          <div className="store">{Object.entries(PRODUCTS).map(([k, p]) => <article key={k} className="card" style={{ '--c': p.color }}>
            <i>{p.icon}</i><h3>{p.name}</h3><p>{p.desc}</p><b>{p.price} <small>(예시 가격)</small></b>
            {me.licenses.includes(k) ? <a className="btn" href={'#' + k}>열기</a> : <button className="wide" onClick={() => buy(k)}>구매하기</button>}
            <span className={'badge ' + (me.licenses.includes(k) ? 'good' : '')}>{me.licenses.includes(k) ? '이용 중' : '미구매'}</span>
          </article>)}</div>
        </>}
      </main>
    </>
  )
}

createRoot(document.getElementById('root')).render(<App />)
