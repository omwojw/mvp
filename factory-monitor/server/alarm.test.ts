import assert from 'node:assert/strict'
import { test } from 'node:test'
import { AlarmTracker, validLimits, type Limits } from './alarm.ts'

const limits: Limits = { temp: { warn: 70, crit: 85 }, vib: { warn: 4, crit: 7 }, amp: { warn: 30, crit: 40 } }
const run = (t: AlarmTracker, temps: number[]) => temps.flatMap(temp => t.update({ temp, vib: 1, amp: 10 }, limits).map(c => c.type + ':' + c.level))

test('한두 번 튄 값으로는 알람이 울리지 않는다', () => {
  assert.deepEqual(run(new AlarmTracker(), [90, 90, 60, 90, 60]), [])
})
test('연속 3회 초과하면 한 번만 울린다', () => {
  assert.deepEqual(run(new AlarmTracker(), [75, 75, 75, 75, 75]), ['raise:warn'])
})
test('주의에서 위험으로 올라가면 단계가 바뀐다', () => {
  assert.deepEqual(run(new AlarmTracker(), [75, 75, 75, 90, 90, 90, 90]), ['raise:warn', 'escalate:crit'])
})
test('경계에서 오르내려도 해제와 발생을 반복하지 않는다', () => {
  const t = new AlarmTracker()
  assert.deepEqual(run(t, [75, 75, 75, 69, 71, 69, 71, 69, 69]), ['raise:warn'])
  assert.equal(t.level, 'warn')
  assert.deepEqual(run(t, [60, 60, 60]), ['clear:ok'])
  assert.equal(t.level, 'ok')
})
test('임계값 검증', () => {
  assert.ok(validLimits(limits))
  assert.ok(!validLimits({ ...limits, temp: { warn: 90, crit: 85 } }))
  assert.ok(!validLimits({ ...limits, temp: { warn: NaN, crit: 85 } }))
  assert.ok(!validLimits(null))
})
