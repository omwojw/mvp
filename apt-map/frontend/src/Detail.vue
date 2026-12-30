<script setup>
import { computed, ref, watch } from 'vue'
import { api, change, eok, short, tone } from './util.js'

const props = defineProps({ id: Number, area: String, saved: Boolean })
defineEmits(['close', 'area', 'save'])
const d = ref(null), hover = ref(null)
watch(() => [props.id, props.area], async ([id, area]) => {
  const r = await api(`/complexes/${id}?area=${area}`).catch(() => null)
  if (r && id === props.id && area === props.area) { d.value = r; hover.value = null }
}, { immediate: true })
const W = 340, H = 170, L = 44, B = 24, T = 14
const chart = computed(() => {
  const start = new Date(d.value.deals.at(-1).on_date).getTime(), end = Date.now()
  const prices = d.value.deals.map(x => x.price), step = Math.max(5000, Math.ceil((Math.max(...prices) - Math.min(...prices)) / 3 / 5000) * 5000)
  const low = Math.floor(Math.min(...prices) / step) * step, high = Math.ceil(Math.max(...prices) / step) * step
  const x = t => L + (t - start) / (end - start) * (W - L - 10), y = p => T + (high - p) / (high - low) * (H - T - B)
  const line = d.value.trend.map(q => { const [yy, n] = q.quarter.split('-').map(Number); return { ...q, x: Math.max(L, Math.min(W - 10, x(new Date(yy, n * 3 - 2, 15).getTime()))), y: y(q.price) } })
  const years = []; for (let yy = new Date(start).getFullYear() + 1; yy <= new Date().getFullYear(); yy++) years.push({ yy, x: x(new Date(yy, 0, 1).getTime()) })
  return { dots: d.value.deals.map(p => ({ x: x(new Date(p.on_date).getTime()), y: y(p.price) })), line, years, ticks: Array.from({ length: Math.round((high - low) / step) + 1 }, (_, i) => low + i * step).map(p => ({ p, y: y(p) })) }
})
</script>
<template>
  <section v-if="d" class="detail">
    <div class="top"><button class="text" @click="$emit('close')">← 목록</button><button class="save" :aria-pressed="saved" @click="$emit('save', d.id)">{{ saved ? '★ 관심 단지' : '☆ 관심 등록' }}</button></div>
    <h2>{{ d.name }}</h2><p>{{ d.dong }} · {{ d.built }}년 준공 · {{ d.households.toLocaleString() }}세대</p>
    <div class="tabs"><button v-for="a in ['59', '84', '114']" :key="a" :class="{ on: a === area }" @click="$emit('area', a)">{{ a }}㎡</button></div>
    <small>최근 실거래가 · {{ d.on_date }} · {{ d.floor }}층</small>
    <div class="price"><b>{{ eok(d.price) }}</b><span :class="tone(d.change)">{{ change(d.change) }} <small>1년 전 대비</small></span></div>
    <h3>실거래가 추이 <small>점: 거래, 선: 분기 평균</small></h3>
    <div class="chart"><svg :viewBox="`0 0 ${W} ${H}`" role="img" aria-label="실거래가 추이">
      <g v-for="t in chart.ticks" :key="t.p"><path :d="`M${L} ${t.y}H${W}`" stroke="#e7e7e7" /><text :x="L - 6" :y="t.y + 4" text-anchor="end">{{ short(t.p) }}</text></g>
      <text v-for="t in chart.years" :key="t.yy" :x="t.x" :y="H - 5" text-anchor="middle">{{ t.yy }}</text>
      <circle v-for="(p, i) in chart.dots" :key="i" :cx="p.x" :cy="p.y" r="2.5" fill="#6d3df0" opacity=".28" />
      <polyline :points="chart.line.map(p => p.x + ',' + p.y).join(' ')" fill="none" stroke="#6d3df0" stroke-width="2" stroke-linejoin="round" />
      <g v-for="p in chart.line" :key="p.quarter" @mouseenter="hover = p" @mouseleave="hover = null"><rect :x="p.x - 13" :y="T" width="26" :height="H - T - B" fill="transparent" /><circle v-if="hover?.quarter === p.quarter" :cx="p.x" :cy="p.y" r="4.5" fill="#6d3df0" stroke="#fff" stroke-width="2" /></g></svg>
      <div v-if="hover" class="tip" :style="{ left: Math.min(76, Math.max(24, hover.x / W * 100)) + '%' }">{{ hover.quarter.replace('-', '년 ') }}분기<b>{{ eok(hover.price) }}</b>{{ hover.count }}건</div></div>
    <dl><dt>3년 최고가</dt><dd>{{ eok(d.high.price) }} <small>{{ d.high.on_date }}</small></dd><dt>지하철역</dt><dd>도보 {{ d.walk }}분</dd><dt>초등학교</dt><dd>{{ d.school }}m</dd><dt>주차</dt><dd>세대당 {{ d.parking }}대</dd></dl>
    <h3>최근 거래</h3><table><tbody><tr v-for="(x, i) in d.deals.slice(0, 6)" :key="i"><td>{{ x.on_date }}</td><td>{{ x.floor }}층</td><td><b>{{ eok(x.price) }}</b></td></tr></tbody></table>
  </section>
</template>
