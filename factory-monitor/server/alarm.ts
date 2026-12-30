export type Metric = 'temp' | 'vib' | 'amp'
export type Level = 'ok' | 'warn' | 'crit'
export type Limits = Record<Metric, { warn: number; crit: number }>
export type Change = { type: 'raise' | 'escalate' | 'clear'; metric: Metric; level: Level; value: number }

/** 잠깐 튄 값으로 울리지 않도록 연속 3회 초과해야 알람을 내고, 연속 5회 정상이어야 해제한다. */
export const RAISE_AFTER = 3
export const CLEAR_AFTER = 5
export const METRICS: Metric[] = ['temp', 'vib', 'amp']

export const levelOf = (v: number, l: { warn: number; crit: number }): Level => v >= l.crit ? 'crit' : v >= l.warn ? 'warn' : 'ok'

export class AlarmTracker {
  private state = new Map<Metric, { active: Level; over: number; critical: number; normal: number }>()

  update(values: Record<Metric, number>, limits: Limits): Change[] {
    const out: Change[] = []
    for (const metric of METRICS) {
      const s = this.state.get(metric) ?? { active: 'ok' as Level, over: 0, critical: 0, normal: 0 }
      const level = levelOf(values[metric], limits[metric])
      s.over = level === 'ok' ? 0 : s.over + 1
      s.critical = level === 'crit' ? s.critical + 1 : 0
      s.normal = level === 'ok' ? s.normal + 1 : 0
      const next: Level = s.critical >= RAISE_AFTER ? 'crit' : s.over >= RAISE_AFTER ? 'warn' : 'ok'
      if (s.active === 'ok' && next !== 'ok') { s.active = next; out.push({ type: 'raise', metric, level: next, value: values[metric] }) }
      else if (s.active === 'warn' && next === 'crit') { s.active = 'crit'; out.push({ type: 'escalate', metric, level: 'crit', value: values[metric] }) }
      else if (s.active !== 'ok' && s.normal >= CLEAR_AFTER) { s.active = 'ok'; out.push({ type: 'clear', metric, level: 'ok', value: values[metric] }) }
      this.state.set(metric, s)
    }
    return out
  }

  get level(): Level {
    const all = [...this.state.values()].map(s => s.active)
    return all.includes('crit') ? 'crit' : all.includes('warn') ? 'warn' : 'ok'
  }
}

export function validLimits(x: unknown): x is Limits {
  const o = x as Limits
  return !!o && METRICS.every(m => Number.isFinite(o[m]?.warn) && Number.isFinite(o[m]?.crit) && o[m].warn > 0 && o[m].warn < o[m].crit && o[m].crit < 10000)
}
