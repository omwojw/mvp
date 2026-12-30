import { useState } from 'react'
import { createRoot } from 'react-dom/client'
import { ME } from './api'
import { Admin, Teacher } from './Manage'
import { Detail, Find, Mine } from './Student'
import './style.css'

const tabs = { find: '클래스 찾기', mine: '내 수강', teacher: '강사센터', admin: '운영자 정산' }
type Tab = keyof typeof tabs

function App() {
  const first = location.hash.slice(1)
  const [tab, setTab] = useState<Tab>(first in tabs ? first as Tab : 'find')
  const [lesson, setLesson] = useState<number>()
  const go = (t: Tab) => { setTab(t); setLesson(undefined); history.replaceState(null, '', '#' + t); scrollTo(0, 0) }
  return <>
    <header><b className="logo">배움한칸</b><nav>{(Object.keys(tabs) as Tab[]).map(t =>
      <button key={t} className={t === tab ? 'on' : ''} onClick={() => go(t)}>{tabs[t]}</button>)}</nav>
      <span>{tab === 'teacher' ? '윤서아 강사' : tab === 'admin' ? '운영자' : ME + '님'}</span></header>
    <main>{tab === 'find' ? lesson ? <Detail id={lesson} back={() => go('find')} done={() => go('mine')} /> : <Find open={id => { setLesson(id); scrollTo(0, 0) }} />
      : tab === 'mine' ? <Mine /> : tab === 'teacher' ? <Teacher /> : <Admin />}</main>
  </>
}
createRoot(document.getElementById('root')!).render(<App />)
