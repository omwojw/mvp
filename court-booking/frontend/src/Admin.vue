<script setup>
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { api, days, isPast, label, pad, ranges, won } from './util.js'

const courts = ref([]), date = ref(days[1].iso), list = ref([]), selected = ref(null), error = ref('')
const hours = Array.from({ length: 14 }, (_, i) => 8 + i)
const load = async () => {
  const day = date.value
  const rows = await api('/admin/day?date=' + day).catch(() => null)
  if (rows && day === date.value) list.value = rows
}
const cells = computed(() => {
  const m = {}
  for (const b of list.value) for (const s of b.slots) if (s.active) m[b.court_id + '-' + s.hour] = b
  return m
})
const at = (c, h) => cells.value[c.id + '-' + h]
const real = computed(() => list.value.filter(b => b.kind === 'BOOKING'))
const used = computed(() => real.value.flatMap(b => b.slots).filter(s => s.active).length)
const sum = k => real.value.flatMap(b => b.slots).reduce((s, x) => s + x[k], 0)
const current = computed(() => list.value.find(b => b.id === selected.value?.id))
const live = b => b.slots.filter(s => s.active).map(s => s.hour)
const click = (c, h) => {
  error.value = ''
  const b = at(c, h)
  selected.value = b ? { id: b.id } : isPast(date.value, h) ? null : { court: c, hour: h }
}
const run = async f => {
  error.value = ''
  try { await f(); selected.value = null } catch (e) { error.value = e.message }
  await load()
}
const block = () => run(() => api('/admin/block', { courtId: selected.value.court.id, date: date.value, hours: [selected.value.hour], customer: '시설 점검', phone: '-' }))
const release = b => run(() => api(`/admin/bookings/${b.id}/cancel`, { hours: live(b) }))
watch(date, () => { selected.value = null; error.value = ''; load() })
let timer
onMounted(async () => { courts.value = await api('/courts'); await load(); timer = setInterval(load, 4000) })
onUnmounted(() => clearInterval(timer))
</script>
<template>
  <div class="title row"><div><h1>예약 현황</h1><p>고객 예약과 취소가 자동으로 반영됩니다.</p></div>
    <select v-model="date" aria-label="날짜"><option v-for="d in days" :key="d.iso" :value="d.iso">{{ label(d.iso) }}</option></select></div>
  <div class="stats">
    <div class="card"><small>유효 예약</small><b>{{ real.filter(b => live(b).length).length }}건</b></div>
    <div class="card"><small>가동률</small><b>{{ Math.round(used / (courts.length * hours.length || 1) * 100) }}%</b></div>
    <div class="card"><small>결제 금액</small><b>{{ won(sum('price')) }}</b></div>
    <div class="card"><small>환불 금액</small><b>{{ won(sum('refunded')) }}</b></div>
  </div>
  <div class="admin">
    <section class="card grid">
      <table>
        <thead><tr><th>시간</th><th v-for="c in courts" :key="c.id">{{ c.name }}</th></tr></thead>
        <tbody><tr v-for="h in hours" :key="h"><th>{{ pad(h) }}:00</th>
          <td v-for="c in courts" :key="c.id">
            <button :class="[at(c, h) ? (at(c, h).kind === 'BLOCK' ? 'block' : 'busy') : 'free',
              { first: at(c, h) && at(c, h) !== at(c, h - 1), sel: selected && (selected.id ? at(c, h)?.id === selected.id : selected.court.id === c.id && selected.hour === h) }]"
              :aria-label="`${c.name} ${h}시 ${at(c, h)?.customer || '빈 시간'}`" @click="click(c, h)">
              {{ at(c, h) && at(c, h) !== at(c, h - 1) ? at(c, h).customer : '' }}</button>
          </td></tr></tbody>
      </table>
    </section>
    <aside class="card detail">
      <template v-if="current">
        <span class="tag" :class="{ gray: current.kind === 'BLOCK' }">{{ current.kind === 'BLOCK' ? '이용 중지' : '예약 확정' }}</span>
        <h2>{{ current.customer }}</h2>
        <dl><dt>시설</dt><dd>{{ current.court }}</dd><dt>시간</dt><dd>{{ ranges(live(current)) }}</dd>
          <template v-if="current.kind === 'BOOKING'"><dt>연락처</dt><dd>{{ current.phone }}</dd><dt>결제</dt><dd>{{ current.pay_method }}</dd>
            <dt>금액</dt><dd>{{ won(current.slots.filter(s => s.active).reduce((s, x) => s + x.price, 0)) }}</dd></template></dl>
        <button class="line" @click="release(current)">{{ current.kind === 'BLOCK' ? '이용 중지 해제' : '시설 사유 취소 (전액 환불)' }}</button>
      </template>
      <template v-else-if="selected?.court">
        <span class="tag gray">빈 시간</span><h2>{{ selected.court.name }}</h2><p>{{ pad(selected.hour) }}:00–{{ pad(selected.hour + 1) }}:00</p>
        <button class="primary" @click="block">점검으로 막기</button>
      </template>
      <template v-else><h2>예약 상세</h2><p>시간표에서 예약을 누르면 상세 정보를 보고, 빈 시간을 누르면 점검으로 막을 수 있습니다.</p></template>
      <p v-if="error" class="error">{{ error }}</p>
    </aside>
  </div>
</template>
