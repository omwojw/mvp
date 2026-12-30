// 샘플 도면(교각 정면 · 상판 하면)과 손상 표시.
// 손상 좌표는 화면 픽셀이 아닌 도면 기준 0~1 값이라 확대·인쇄 배율이 달라도 위치가 같다.
export const W = 1400, H = 900
// 가로는 항상 1400 단위, 세로는 도면 비율을 따른다.
export const heightOf = page => page ? W * page.h / page.w : H
export const TYPES = { 균열: '#dc2626', 박리·박락: '#ea580c', 누수·백태: '#2563eb', 철근노출: '#7c3aed' }
export const DRAWING = { id: 'B-012', version: 'v3', name: '○○교 P2 교각 · S2 상판' }

const Dim = ({ x1, x2, y, label }) => (
  <g stroke="#64748b" strokeWidth="1">
    <path d={`M${x1} ${y}H${x2}M${x1} ${y - 7}v14M${x2} ${y - 7}v14`} />
    <text x={(x1 + x2) / 2} y={y - 6} textAnchor="middle" fontSize="16" fill="#475569" stroke="none">{label}</text>
  </g>
)

function Base() {
  return (
    <g fill="none" stroke="#1e293b" strokeWidth="2">
      <rect x="20" y="20" width={W - 40} height={H - 40} />
      <text x="60" y="80" fontSize="24" stroke="none" fill="#0f172a">상판 하면도 (S2)</text>
      <rect x="120" y="110" width="1160" height="220" />
      {[165, 220, 275].map(y => <path key={y} d={`M120 ${y}H1280`} strokeDasharray="12 6" strokeWidth="1" />)}
      {[410, 700, 990].map(x => <path key={x} d={`M${x} 110V330`} strokeWidth="1" />)}
      <Dim x1={120} x2={1280} y={370} label="30,000" />
      <text x="60" y="440" fontSize="24" stroke="none" fill="#0f172a">교각 정면도 (P2)</text>
      <path d="M330 460H1070V540L990 570H410L330 540Z" />
      <rect x="480" y="570" width="140" height="220" />
      <rect x="780" y="570" width="140" height="220" />
      <rect x="420" y="790" width="560" height="45" />
      <path d="M200 835H1200" strokeWidth="3" />
      {Array.from({ length: 34 }, (_, i) => <path key={i} d={`M${210 + i * 29} 835l-14 16`} strokeWidth="1" />)}
      <Dim x1={330} x2={1070} y={450} label="12,400" />
      {['A', 'B', 'C', 'D', 'E'].map((c, i) => <text key={c} x={120 + i * 290} y="102" fontSize="16" textAnchor="middle" stroke="none" fill="#475569">{c}</text>)}
    </g>
  )
}

export function Mark({ d, no, selected, height }) {
  const color = TYPES[d.type]
  const pts = d.points.map(([x, y]) => [x * W, y * height])
  const line = pts.map(p => p.join(',')).join(' ')
  const [x, y] = pts[0]
  return (
    <g data-id={d.id} stroke={color} strokeWidth={selected ? 7 : 4} strokeLinecap="round" strokeLinejoin="round">
      {d.shape === 'line' && <polyline points={line} fill="none" />}
      {d.shape === 'area' && <polygon points={line} fill={color} fillOpacity=".22" />}
      {d.shape === 'point' && <circle cx={x} cy={y} r="9" fill={color} />}
      <circle cx={x} cy={y - 24} r="15" fill="#fff" strokeWidth="3" />
      <text x={x} y={y - 18} textAnchor="middle" fontSize="17" fontWeight="700" fill={color} stroke="none">{no}</text>
    </g>
  )
}

export default function Drawing({ damages, page, selected, draft, ...props }) {
  const h = heightOf(page)
  return (
    <svg viewBox={`0 0 ${W} ${h}`} {...props}>
      <rect width={W} height={h} fill="#fff" />
      {page ? <image href={page.url} width={W} height={h} /> : <Base />}
      {damages.map(d => <Mark key={d.id} d={d} no={d.no} height={h} selected={d.id === selected} />)}
      {draft?.length > 0 && <g fill="#0f766e" stroke="#0f766e">
        <polyline points={draft.map(([x, y]) => `${x * W},${y * h}`).join(' ')} fill="none" strokeWidth="3" strokeDasharray="8 5" />
        {draft.map(([x, y], i) => <circle key={i} cx={x * W} cy={y * h} r="6" />)}
      </g>}
    </svg>
  )
}
