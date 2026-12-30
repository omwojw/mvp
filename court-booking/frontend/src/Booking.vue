<script setup>
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import CourtArt from './CourtArt.vue'
import { api, days, isPast, label, pad, ranges, won } from './util.js'

const props = defineProps({ user: Object })
const emit = defineEmits(['done'])
const courts = ref([]), court = ref(null), date = ref(days[1].iso), taken = ref([]), picked = ref([])
const method = ref('카드'), error = ref(''), busy = ref(false)

const load = async () => {
  const day = date.value
  const rows = await api('/schedule?date=' + day).catch(() => null)
  if (!rows || day !== date.value) return
  taken.value = rows
  // 고르는 사이 다른 사람이 예약한 시간은 선택에서 뺀다
  const lost = picked.value.filter(h => isTaken(court.value?.id, h))
  if (lost.length) {
    picked.value = picked.value.filter(h => !lost.includes(h))
    error.value ||= `${ranges(lost)} 시간은 방금 예약이 마감되었습니다.`
  }
}
const isTaken = (id, h) => taken.value.some(t => t.courtId === id && t.hour === h)
const hoursOf = c => Array.from({ length: c.close - c.open }, (_, i) => c.open + i)
const free = c => hoursOf(c).filter(h => !isTaken(c.id, h) && !isPast(date.value, h)).length
const price = h => h >= 18 ? court.value.peakPrice : court.value.price
const total = computed(() => picked.value.reduce((s, h) => s + price(h), 0))
const toggle = h => {
  error.value = ''
  picked.value = picked.value.includes(h) ? picked.value.filter(x => x !== h) : [...picked.value, h]
}
const pay = async () => {
  busy.value = true
  error.value = ''
  try {
    await api('/bookings', { courtId: court.value.id, date: date.value, hours: picked.value, customer: props.user.name, phone: props.user.phone, method: method.value })
    emit('done')
  } catch (e) {
    error.value = e.message
    await load()
  }
  busy.value = false
}
watch(date, () => { picked.value = []; error.value = ''; load() })
watch(court, () => { picked.value = []; error.value = '' })
let timer
onMounted(async () => {
  courts.value = await api('/courts')
  court.value = courts.value[0]
  await load()
  timer = setInterval(load, 4000)
})
onUnmounted(() => clearInterval(timer))
</script>
<template>
  <div class="title"><h1>잠실 스포츠파크</h1><p>서울 송파구 · 매일 08:00–22:00 · 주차 가능</p></div>
  <div class="days">
    <button v-for="(d, i) in days" :key="d.iso" :class="{ on: date === d.iso, sun: d.dow === 0, sat: d.dow === 6 }" @click="date = d.iso">
      <small>{{ i === 0 ? '오늘' : d.week }}</small><b>{{ d.day }}</b>
    </button>
  </div>
  <div class="book" v-if="court">
    <section class="courts">
      <button v-for="c in courts" :key="c.id" class="court" :class="{ on: c.id === court.id }" @click="court = c">
        <CourtArt :type="c.type" />
        <span><b>{{ c.name }}</b><small>{{ c.place }}</small>
          <em>{{ won(c.price) }}<i>/시간</i></em></span>
        <u :class="{ few: free(c) <= 4 }">{{ free(c) ? free(c) + '시간 가능' : '마감' }}</u>
      </button>
    </section>
    <section class="card pick">
      <h2>{{ court.name }} <small>{{ label(date) }}</small></h2>
      <div class="legend"><span><i class="a"></i>예약 가능</span><span><i class="b"></i>선택</span><span><i class="c"></i>마감</span></div>
      <template v-for="[name, from, to] in [['오전', 0, 12], ['오후', 12, 18], ['야간', 18, 24]]" :key="name">
        <h3>{{ name }}</h3>
        <div class="slots">
          <button v-for="h in hoursOf(court).filter(h => h >= from && h < to)" :key="h" :disabled="isTaken(court.id, h) || isPast(date, h)"
            :class="{ on: picked.includes(h) }" @click="toggle(h)">
            <b>{{ pad(h) }}:00</b><small>{{ isTaken(court.id, h) ? '마감' : isPast(date, h) ? '지남' : won(price(h)) }}</small>
          </button>
        </div>
      </template>
    </section>
    <aside class="card pay">
      <h2>예약 확인</h2>
      <dl>
        <dt>시설</dt><dd>{{ court.name }}</dd><dt>날짜</dt><dd>{{ label(date) }}</dd>
        <dt>시간</dt><dd>{{ picked.length ? ranges(picked) : '시간을 선택해 주세요' }}</dd><dt>예약자</dt><dd>{{ user.name }}</dd>
      </dl>
      <h3>결제 수단</h3>
      <div class="methods"><button v-for="m in ['카드', '간편결제', '계좌이체']" :key="m" :class="{ on: method === m }" @click="method = m">{{ m }}</button></div>
      <div class="total"><span>결제 금액</span><b>{{ won(total) }}</b></div>
      <p v-if="error" class="error" role="alert">{{ error }}</p>
      <button class="primary" :disabled="!picked.length || busy" @click="pay">{{ picked.length ? won(total) + ' 결제하기' : '시간을 선택해 주세요' }}</button>
      <ul class="policy"><li>이용 3일 전까지 <b>100% 환불</b></li><li>이용 1~2일 전 <b>50% 환불</b></li><li>이용 당일 환불 불가</li></ul>
    </aside>
  </div>
</template>
