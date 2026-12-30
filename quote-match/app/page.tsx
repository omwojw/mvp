import Link from 'next/link'
import { requests, SPACES } from '../lib/quote.ts'
import { db } from '../lib/server.ts'
import { createRequest } from './actions.ts'
import { Plan } from './plan.tsx'
import { ActionForm } from './ui.tsx'

export const dynamic = 'force-dynamic'
export default function Home() {
  const day = (n: number) => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10)
  return <div className="home"><section><h1>같은 조건으로 받은 견적을<br />항목별로 비교하세요</h1><p className="lead">한 번 요청하면 최대 5개 업체가 견적을 보냅니다. 연락처는 계약할 업체에만 공개됩니다.</p>
    <h2>내 견적 요청</h2><div className="list">{requests(db()).map(r => <Link href={'/requests/' + r.id} key={r.id} className="card"><Plan spaces={r.spaces.split(',')} /><div><b>{r.region} {r.kind} {r.size}평</b><p>{r.spaces.replaceAll(',', ', ')} · 예산 {r.budget.toLocaleString()}만원</p><span className={'state ' + r.status}>{r.status === 'OPEN' ? `견적 ${r.quotes}개 도착` : '계약 완료'}</span></div></Link>)}</div></section>
    <aside className="card"><h2>새 견적 요청</h2><ActionForm action={createRequest} label="무료로 견적 받기" className="form">
      <div className="grid"><label>이름<input name="customer" required maxLength={20} /></label><label>연락처<input name="phone" required placeholder="010-0000-0000" pattern="01[0-9]-[0-9]{4}-[0-9]{4}" /></label><label>건물 유형<select name="kind"><option>아파트</option><option>빌라</option><option>단독주택</option><option>상가</option></select></label><label>지역<input name="region" required defaultValue="서울 마포구" maxLength={30} /></label><label>평수<input name="size" type="number" min={5} max={200} defaultValue={24} required /></label><label>예산(만원)<input name="budget" type="number" min={100} max={50000} defaultValue={3000} required /></label></div>
      <fieldset><legend>시공할 공간</legend>{SPACES.map(s => <label key={s}><input type="checkbox" name="spaces" value={s} />{s}</label>)}</fieldset><label>희망 착공일<input name="start" type="date" min={day(0)} defaultValue={day(30)} required /></label><label>요청 내용<textarea name="memo" rows={3} maxLength={300} placeholder="원하는 분위기나 고칠 부분을 적어 주세요" /></label></ActionForm></aside></div>
}
