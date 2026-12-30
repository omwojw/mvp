<script setup>
import { computed, ref } from 'vue'

const props = defineProps({ points: Array, metric: String, name: String, unit: String, limit: Object })
const W = 420, H = 150, L = 34, R = 52, hover = ref(null)
const c = computed(() => {
  const v = props.points.map(p => p[props.metric]), top = Math.max(props.limit.crit * 1.08, ...v), low = Math.min(...v) * .85
  const t1 = props.points.at(-1)?.t ?? 0, t0 = t1 - 300000
  const x = t => L + (t - t0) / 300000 * (W - L - R), y = n => 8 + (top - n) / (top - low) * (H - 30)
  const pts = props.points.filter(p => p.t >= t0).map(p => ({ x: x(p.t), y: y(p[props.metric]), v: p[props.metric], t: p.t }))
  return { pts, warn: y(props.limit.warn), crit: y(props.limit.crit), line: pts.map(p => p.x.toFixed(1) + ',' + p.y.toFixed(1)).join(' ') }
})
const move = e => { const b = e.currentTarget.getBoundingClientRect(), x = (e.clientX - b.left) / b.width * W; hover.value = c.value.pts.reduce((a, p) => !a || Math.abs(p.x - x) < Math.abs(a.x - x) ? p : a, null) }
</script>
<template>
  <div class="trend"><h3>{{ name }} <b>{{ hover?.v ?? points.at(-1)?.[metric] }}<small>{{ unit }}</small></b><small v-if="hover">{{ new Date(hover.t).toLocaleTimeString('ko-KR') }}</small></h3>
    <svg :viewBox="`0 0 ${W} ${H}`" role="img" :aria-label="name + ' 최근 5분 추이'" @mousemove="move" @mouseleave="hover = null"><rect :x="L" y="0" :width="W - L - R" :height="H - 20" fill="transparent" />
      <template v-for="[k, n] in [['crit', '위험'], ['warn', '주의']]" :key="k"><path :d="`M${L} ${c[k]}H${W - R}`" stroke="#93a1b3" stroke-width="1.5" stroke-dasharray="6 4" /><text :x="W - R + 5" :y="c[k] + 4">{{ n }} {{ limit[k] }}</text></template>
      <polyline :points="c.line" fill="none" stroke="#3987e5" stroke-width="2" stroke-linejoin="round" />
      <g v-if="hover"><path :d="`M${hover.x} 4V${H - 20}`" stroke="#93a1b3" /><circle :cx="hover.x" :cy="hover.y" r="4.5" fill="#3987e5" stroke="#17202b" stroke-width="2" /></g>
      <text :x="L" :y="H - 4">5분 전</text><text :x="W - R" :y="H - 4" text-anchor="end">지금</text></svg></div>
</template>
