import type { Metadata } from 'next'
import Link from 'next/link'
import type { ReactNode } from 'react'
import './style.css'

export const metadata: Metadata = { title: '집견적', description: '인테리어 견적을 항목별로 비교하는 서비스' }
export default function Layout({ children }: { children: ReactNode }) {
  return <html lang="ko"><body><header><Link href="/" className="logo">집견적</Link><nav><Link href="/">견적 받기</Link><Link href="/company">업체용</Link></nav><small>시연용 가상 업체입니다</small></header><main>{children}</main></body></html>
}
