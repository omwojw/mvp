import { useCallback, useEffect, useState } from 'react'

export type Kind = 'SALE' | 'PURCHASE'
export type Status = 'REQUESTED' | 'OPEN' | 'PARTIAL' | 'DONE' | 'CANCELLED' | 'REJECTED'
export interface User { name: string; role: 'ADMIN' | 'SALES' | 'STOCK' }
export interface Partner { id: number; name: string; type: 'CUSTOMER' | 'SUPPLIER'; terms: number }
export interface Item {
  id: number; code: string; name: string; spec: string; unit: string; cost: number; price: number; safety: number; onHand: number
  supplierId: number; supplier: string; reserved: number; incoming: number; requested: number
}
export interface Order {
  id: number; no: string; kind: Kind; status: Status; partner: string; orderDate: string; dueDate: string; createdBy: string; approvedBy?: string
  amount: number; qty: number; done: number; late: boolean
}
export interface Line { id: number; itemId: number; code: string; name: string; unit: string; qty: number; done: number; price: number; onHand: number }
export interface Receivable { id: number; name: string; manager: string; phone: string; terms: number; balance: number; notDue: number; late30: number; lateMore: number }
export interface Month { ym: string; sale: number; purchase: number }

export const num = (n: number) => n.toLocaleString('ko-KR')
export const won = (n: number) => num(n) + '원'
export const day = (s: string) => s.slice(5).replace('-', '/')
export const available = (i: Item) => i.onHand - i.reserved
/** 가용 재고에 입고 예정과 결재 대기 수량을 더해도 안전재고에 못 미치는 수량 */
export const shortage = (i: Item) => Math.max(0, i.safety - available(i) - i.incoming - i.requested)
export const can = (u: User, role: User['role']) => u.role === 'ADMIN' || u.role === role

export async function api<T>(path: string, body?: unknown): Promise<T> {
  const r = await fetch('/api' + path, body === undefined ? undefined : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
  const data = await r.json().catch(() => ({}))
  if (r.status === 401 && path !== '/login' && path !== '/me') location.reload()
  if (!r.ok) throw new Error(data.message || '요청을 처리하지 못했습니다.')
  return data
}
export const message = (e: unknown) => e instanceof Error ? e.message : '요청을 처리하지 못했습니다.'

export function useApi<T>(path: string | null): [T | undefined, () => Promise<void>] {
  const [state, setState] = useState<{ path: string; data: T }>()
  const load = useCallback(async () => { if (path) { const data = await api<T>(path); setState({ path, data }) } }, [path])
  useEffect(() => {
    let live = true
    if (path) api<T>(path).then(data => { if (live) setState({ path, data }) }).catch(() => {})
    return () => { live = false }
  }, [path])
  return [state && state.path === path ? state.data : undefined, load]
}
