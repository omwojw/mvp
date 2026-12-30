<script setup>
import L from 'leaflet'
import { computed, onMounted, reactive, ref, watch } from 'vue'
import Detail from './Detail.vue'
import { api, change, short, tone } from './util.js'

const f = reactive({ area: '84', price: '0-10000000', built: 0, households: 0, walk: 99 })
const el = ref(null), data = ref({ mode: 'dong', dongs: [], complexes: [] }), open = ref(null), q = ref(''), hits = ref([]), onlySaved = ref(false), error = ref('')
const read = () => { try { return JSON.parse(localStorage.getItem('saved')) || [] } catch { return [] } }
const saved = ref(read())
let map, layer, ticket = 0
const list = computed(() => data.value.complexes.filter(c => !onlySaved.value || saved.value.includes(c.id)))

const load = async () => {
  const mine = ++ticket, b = map.getBounds(), [min, max] = f.price.split('-')
  const p = new URLSearchParams({ south: b.getSouth(), north: b.getNorth(), west: b.getWest(), east: b.getEast(), zoom: Math.round(map.getZoom()), area: f.area, min_price: min, max_price: max, built_after: f.built, households: f.households, walk: f.walk })
  try { const r = await api('/map?' + p); if (mine === ticket) { data.value = r; error.value = '' } } catch (e) { if (mine === ticket) error.value = e.message }
}
const bubble = (cls, big, small) => {
  const d = document.createElement('div'), b = document.createElement('b'), s = document.createElement('span')
  d.className = 'bubble ' + cls; b.textContent = big; s.textContent = small; d.append(s, b)
  return L.divIcon({ html: d, className: '', iconSize: [0, 0] })
}
const draw = () => {
  layer.clearLayers()
  if (data.value.mode === 'dong' && !onlySaved.value) for (const d of data.value.dongs)
    L.marker([d.lat, d.lng], { icon: bubble('dong', short(d.price), `${d.dong} ${d.count}`), title: d.dong, keyboard: true }).on('click', () => map.setView([d.lat, d.lng], 15)).addTo(layer)
  else for (const c of list.value)
    L.marker([c.lat, c.lng], { icon: bubble(tone(c.change) + (c.id === open.value ? ' on' : ''), short(c.price), c.name), title: c.name, zIndexOffset: c.id === open.value ? 1000 : 0 }).on('click', () => { open.value = c.id }).addTo(layer)
}
const go = c => { open.value = c.id; q.value = ''; hits.value = []; map.setView([c.lat, c.lng], Math.max(15, map.getZoom())) }
const save = id => { saved.value = saved.value.includes(id) ? saved.value.filter(x => x !== id) : [...saved.value, id]; localStorage.setItem('saved', JSON.stringify(saved.value)) }
let timer
watch(q, v => { clearTimeout(timer); if (!v.trim()) { hits.value = []; return } timer = setTimeout(async () => { const r = await api('/search?q=' + encodeURIComponent(v.trim().slice(0, 30))).catch(() => []); if (q.value === v) hits.value = r }, 200) })
watch(f, load)
watch([data, open, onlySaved], draw)
onMounted(() => {
  map = L.map(el.value, { zoomControl: false }).setView([37.5065, 127.09], 13)
  L.control.zoom({ position: 'bottomright' }).addTo(map)
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>' }).addTo(map)
  layer = L.layerGroup().addTo(map)
  map.on('moveend', load); load()
})
</script>
<template>
  <header><b class="logo">집값지도</b>
    <div class="search"><input v-model="q" placeholder="단지명, 동 이름 검색" aria-label="검색" /><ul v-if="hits.length"><li v-for="h in hits" :key="h.id"><button @click="go(h)"><b>{{ h.name }}</b> {{ h.dong }}</button></li></ul></div>
    <select v-model="f.area" aria-label="면적"><option value="59">59㎡</option><option value="84">84㎡</option><option value="114">114㎡</option></select>
    <select v-model="f.price" aria-label="가격"><option value="0-10000000">가격 전체</option><option value="0-150000">15억 이하</option><option value="150000-200000">15억~20억</option><option value="200000-10000000">20억 이상</option></select>
    <select v-model="f.built" aria-label="준공"><option :value="0">준공 전체</option><option :value="2015">2015년 이후</option><option :value="2005">2005년 이후</option></select>
    <select v-model="f.households" aria-label="세대수"><option :value="0">세대수 전체</option><option :value="500">500세대 이상</option><option :value="1000">1,000세대 이상</option></select>
    <select v-model="f.walk" aria-label="역세권"><option :value="99">역 거리 전체</option><option :value="5">도보 5분</option><option :value="10">도보 10분</option></select>
    <span class="demo">시연용 가상 시세</span></header>
  <main><aside>
    <Detail v-if="open" :id="open" :area="f.area" :saved="saved.includes(open)" @close="open = null" @area="f.area = $event" @save="save" />
    <template v-else><div class="count"><b>이 지역 단지 {{ list.length }}곳</b><button :aria-pressed="onlySaved" @click="onlySaved = !onlySaved">★ 관심만</button></div>
      <p v-if="error" class="error">{{ error }}</p><p v-else-if="!list.length" class="error">조건에 맞는 단지가 없습니다.</p>
      <button v-for="c in list" :key="c.id" class="item" @click="go(c)"><span><b>{{ c.name }}</b><small>{{ c.dong }} · {{ c.built }}년 · {{ c.households.toLocaleString() }}세대 · 역 {{ c.walk }}분</small></span><span class="r"><b>{{ short(c.price) }}</b><small :class="tone(c.change)">{{ change(c.change) }}</small></span></button></template>
  </aside><div ref="el" class="map"></div></main>
</template>
