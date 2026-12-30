<script setup>
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import Trend from './Trend.vue'

const METRICS = { temp: ['온도', '°C'], vib: ['진동', 'mm/s'], amp: ['전류', 'A'] }, LEVEL = { ok: ['정상', '●'], warn: ['주의', '▲'], crit: ['위험', '■'] }
const POS = [[40, 50], [210, 50], [380, 50], [40, 215], [210, 215], [380, 215], [580, 50], [580, 215]]
const machines = ref([]), alarms = ref([]), id = ref(1), points = ref([]), online = ref(false), note = ref(''), form = ref(null), now = ref(new Date())
let ws, retry, timer, closed = false
const m = computed(() => machines.value.find(x => x.id === id.value))
const active = computed(() => alarms.value.filter(a => !a.cleared))
const total = k => machines.value.reduce((s, x) => s + x[k], 0)
const name = i => machines.value.find(x => x.id === i)?.name
const time = t => new Date(t).toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false })
const span = a => { const s = Math.round(((a.cleared ?? +now.value) - a.raised) / 1000); return s < 60 ? Math.max(0, s) + '초' : Math.floor(s / 60) + '분' }
const connect = () => {
  ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`)
  ws.onopen = () => { online.value = true; history() }
  ws.onmessage = e => { const d = JSON.parse(e.data); machines.value = d.machines; alarms.value = d.alarms; const p = m.value?.now; if (p && points.value.length && p.t > points.value.at(-1).t) points.value = [...points.value.slice(-599), p] }
  ws.onclose = () => { online.value = false; if (!closed) retry = setTimeout(connect, 2000) }
}
const history = async () => { const want = id.value, r = await fetch(`/api/machines/${want}/history`).catch(() => null); if (r?.ok) { const d = await r.json(); if (want === id.value) points.value = d } }
const send = async (path, method = 'POST', body) => { const r = await fetch('/api' + path, { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body ?? {}) }).catch(() => null); note.value = r?.ok ? '' : (await r?.json().catch(() => null))?.message ?? '서버에 연결할 수 없습니다.'; return r?.ok }
const edit = () => { form.value = JSON.parse(JSON.stringify(m.value.limits)); note.value = '' }
const store = async () => { if (await send(`/machines/${id.value}/limits`, 'PUT', form.value)) form.value = null }
watch(id, () => { points.value = []; form.value = null; note.value = ''; history() })
onMounted(() => { connect(); timer = setInterval(() => { now.value = new Date() }, 1000) })
onUnmounted(() => { closed = true; clearTimeout(retry); clearInterval(timer); ws.close() })
</script>
<template>
  <header><b class="logo">라인워치</b><span>1공장 생산동</span><span :class="['live', { off: !online }]">{{ online ? '● 실시간 수신 중' : '○ 연결 끊김, 다시 연결하는 중' }}</span><time>{{ now.toLocaleDateString('ko-KR') }} {{ time(now) }}</time></header>
  <main v-if="machines.length">
    <div class="kpis"><div><small>정상 가동</small><b>{{ machines.filter(x => x.level === 'ok').length }}<small> / {{ machines.length }}대</small></b></div>
      <div :class="{ alert: active.some(a => a.level === 'crit') }"><small>진행 중 알람</small><b>{{ active.length }}건</b></div>
      <div><small>오늘 생산</small><b>{{ total('made').toLocaleString() }}<small> / {{ total('target').toLocaleString() }}</small></b></div><div><small>양품률</small><b>{{ ((1 - total('bad') / total('made')) * 100).toFixed(1) }}%</b></div></div>
    <section class="panel floor"><h2>설비 배치도 <span class="key"><i v-for="(l, k) in LEVEL" :key="k" :class="k">{{ l[1] }} {{ l[0] }}</i></span></h2>
      <svg viewBox="0 0 770 370"><g class="zone"><rect x="20" y="22" width="530" height="150" rx="6" /><rect x="20" y="188" width="530" height="150" rx="6" /><rect x="562" y="22" width="190" height="150" rx="6" /><rect x="562" y="188" width="190" height="150" rx="6" /><text x="30" y="40">가공 라인</text><text x="30" y="206">성형 라인</text><text x="572" y="40">조립</text><text x="572" y="206">출하</text></g>
        <g v-for="(x, i) in machines" :key="x.id" :class="['mc', x.level, { on: x.id === id }]" :transform="`translate(${POS[i]})`" tabindex="0" role="button" :aria-label="`${x.name} ${LEVEL[x.level][0]}`" @click="id = x.id" @keydown.enter="id = x.id">
          <rect width="152" height="108" rx="8" /><text x="12" y="24" class="n">{{ x.name }}</text><text x="140" y="24" text-anchor="end" class="s">{{ LEVEL[x.level][1] }} {{ LEVEL[x.level][0] }}</text>
          <text x="12" y="57" class="v">{{ x.now.temp.toFixed(1) }}°C</text><text x="12" y="77" class="t">진동 {{ x.now.vib.toFixed(1) }} · 전류 {{ x.now.amp.toFixed(1) }}</text><rect x="12" y="90" width="128" height="5" rx="2.5" class="bg" /><rect x="12" y="90" :width="128 * Math.min(1, x.made / x.target)" height="5" rx="2.5" class="fg" /></g></svg></section>
    <section class="panel alarms"><h2>알람</h2><div v-for="a in alarms.slice(0, 7)" :key="a.id" :class="['alarm', a.level, { done: a.cleared }]"><span class="lv">{{ LEVEL[a.level][1] }}</span><div><b>{{ name(a.machine) }} {{ METRICS[a.metric][0] }} {{ LEVEL[a.level][0] }}</b><small>{{ time(a.raised) }} · 최고 {{ a.value.toFixed(1) }}{{ METRICS[a.metric][1] }} · {{ a.cleared ? span(a) + ' 만에 해제' : span(a) + '째 지속' }}</small></div>
      <button v-if="!a.acked" @click="send(`/alarms/${a.id}/ack`)">확인</button><small v-else>{{ a.acked_by }} 확인</small></div><p v-if="!alarms.length">알람이 없습니다.</p></section>
    <section v-if="m" class="panel trends"><h2>{{ m.name }} <small>최근 5분 · 생산 {{ m.made }} / {{ m.target }}</small><span class="acts"><button @click="edit">알람 기준 설정</button><button @click="send(`/demo/${m.id}/fault`)">이상 상황 시연</button></span></h2>
      <p v-if="note" class="error" role="alert">{{ note }}</p>
      <form v-if="form" class="limits" @submit.prevent="store"><fieldset v-for="(n, k) in METRICS" :key="k"><legend>{{ n[0] }} ({{ n[1] }})</legend><label>주의<input v-model.number="form[k].warn" type="number" step="0.1" required /></label><label>위험<input v-model.number="form[k].crit" type="number" step="0.1" required /></label></fieldset><button class="main">저장</button><button type="button" @click="form = null; note = ''">취소</button></form>
      <div class="charts"><Trend v-for="(n, k) in METRICS" :key="k" :points="points" :metric="k" :name="n[0]" :unit="n[1]" :limit="m.limits[k]" /></div></section>
  </main>
</template>
