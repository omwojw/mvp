'use client'
import { useRouter } from 'next/navigation'
import { startTransition, useActionState, useEffect, useRef, type ReactNode } from 'react'
import type { State } from './actions.ts'

/** 서버 액션 폼. 오류를 폼 안에 보여 주고, 성공하면 reset이 켜진 폼만 비운다. */
export function ActionForm({ action, label, children, className, confirm, reset }: { action: (s: State, f: FormData) => Promise<State>; label: string; children?: ReactNode; className?: string; confirm?: string; reset?: boolean }) {
  const form = useRef<HTMLFormElement>(null)
  const [state, run, busy] = useActionState(action, { error: '' })
  useEffect(() => { if (state.done && reset) form.current?.reset() }, [state, reset])
  // 오류가 나도 입력한 값이 남도록 폼 초기화를 피해 직접 실행한다.
  return <form ref={form} className={className} onSubmit={e => { e.preventDefault(); if (!confirm || window.confirm(confirm)) { const f = new FormData(e.currentTarget); startTransition(() => run(f)) } }}>{children}{state.error && <p className="error" role="alert">{state.error}</p>}<button className="main" disabled={busy}>{busy ? '처리 중' : label}</button></form>
}

export function Refresh() {
  const router = useRouter()
  useEffect(() => { const t = setInterval(() => { if (!document.hidden) router.refresh() }, 5000); return () => clearInterval(t) }, [router])
  return null
}
