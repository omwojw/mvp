export interface Lesson {
  id: number; title: string; category: string; level: string; place: string; minutes: number; price: number; art: string; about: string
  teacher: string; bio: string; color: string; rating: number | null; reviews: number; next: string | null
}
export interface Session { id: number; start: string; capacity: number; taken: number; waiting: number }
export interface LessonDetail extends Lesson { sessions: Session[]; review_list: { rating: number; text: string; student: string; start: string }[] }
export type Status = 'CONFIRMED' | 'WAITING' | 'CANCELLED'
export interface Enrollment {
  id: number; session_id: number; status: Status; paid: number; refunded: number; promoted: number; start: string; title: string; art: string
  place: string; price: number; teacher: string; rating: number | null; position: number; past: boolean; refund_rate: number
}
export interface Settlement {
  teacher_id: number; name: string; color: string; month: string; students: number; paid: number; refunded: number; fee: number; net: number
  payout: number | null; paid_at: string | null; closed: boolean
}
export interface TeacherData {
  id: number; name: string; bio: string; color: string; lessons: { id: number; title: string }[]; settlements: Settlement[]
  sessions: (Session & { title: string; art: string; minutes: number; people: { id: number; student: string; status: Status; promoted: number }[] })[]
}

export const ME = '김하늘' // 로그인 대신 쓰는 시연용 수강생
export const won = (n: number) => n.toLocaleString('ko-KR') + '원'
export const when = (s: string) => {
  const d = new Date(s.replace(' ', 'T'))
  return `${d.getMonth() + 1}월 ${d.getDate()}일 (${'일월화수목금토'[d.getDay()]}) ${s.slice(11)}`
}
export async function api<T>(path: string, body?: unknown): Promise<T> {
  const r = await fetch('/api' + path, body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : undefined)
  const data = await r.json().catch(() => ({}))
  if (!r.ok) throw new Error(typeof data.detail === 'string' ? data.detail : '입력 내용을 확인해 주세요.')
  return data
}
export const message = (e: unknown) => e instanceof Error ? e.message : '요청을 처리하지 못했습니다.'
