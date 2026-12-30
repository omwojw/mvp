/** 시공할 공간을 색으로 표시하는 평면도. */
const ROOMS = [['침실', 4, 4, 70, 62], ['욕실', 78, 4, 40, 36], ['주방', 122, 4, 74, 50], ['현관', 78, 44, 40, 22], ['거실', 78, 70, 118, 66], ['침실', 4, 70, 70, 66]] as const
export function Plan({ spaces }: { spaces: string[] }) {
  return <svg viewBox="0 0 200 140" className="plan" role="img" aria-label={'시공 공간: ' + spaces.join(', ')}>{ROOMS.map(([n, x, y, w, h], i) => <g key={i}><rect x={x} y={y} width={w} height={h} className={spaces.includes(n) ? 'on' : ''} /><text x={x + w / 2} y={y + h / 2 + 4}>{n}</text></g>)}<path d="M146 54h26M74 90v18M88 66h18" className="door" /></svg>
}
