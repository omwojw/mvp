<script setup>
import { onMounted, reactive, ref } from 'vue'
import CourtArt from './CourtArt.vue'
import { api, isPast, label, pad, ranges, won } from './util.js'

const props = defineProps({ user: Object })
const list = ref(null), open = ref(null), message = ref(''), error = ref(''), picked = reactive(new Set())
const load = async () => { list.value = await api('/bookings?phone=' + encodeURIComponent(props.user.phone)) }
const sum = (b, k) => b.slots.reduce((s, x) => s + x[k], 0)
const live = b => b.slots.filter(s => s.active)
const cancelable = b => live(b).some(s => !isPast(b.play_date, s.hour))
const state = b => !live(b).length ? '취소 완료' : live(b).length < b.slots.length ? '부분 취소' : '예약 확정'
const start = b => { open.value = b.id; picked.clear(); error.value = message.value = '' }
const chosen = b => b.slots.filter(s => picked.has(s.hour))
const expected = b => chosen(b).reduce((s, x) => s + Math.floor(x.price * b.refundRate / 100), 0)
const cancel = async b => {
  try {
    const r = await api(`/bookings/${b.id}/cancel`, { hours: [...picked], phone: props.user.phone })
    message.value = `취소되었습니다. 환불 금액 ${won(r.refund)}`
    open.value = null
  } catch (e) { error.value = e.message }
  await load()
}
onMounted(load)
</script>
<template>
  <div class="title"><h1>내 예약</h1><p>여러 시간을 예약했다면 일부 시간만 골라 취소할 수 있습니다.</p></div>
  <p v-if="message" class="notice" role="status">{{ message }}</p>
  <p v-if="list && !list.length" class="card">아직 예약이 없습니다.</p>
  <article v-for="b in list" :key="b.id" class="card mine">
    <CourtArt :type="b.type" />
    <div class="info">
      <span class="tag" :class="{ gray: !live(b).length, amber: live(b).length && live(b).length < b.slots.length }">{{ state(b) }}</span>
      <h2>{{ b.court }}</h2>
      <p>{{ label(b.play_date) }} · {{ ranges((live(b).length ? live(b) : b.slots).map(s => s.hour)) }}</p>
    </div>
    <dl><dt>결제</dt><dd>{{ won(sum(b, 'price')) }}</dd><dt>환불</dt><dd>{{ won(sum(b, 'refunded')) }}</dd></dl>
    <button v-if="cancelable(b) && open !== b.id" class="line" @click="start(b)">예약 취소</button>
    <div v-if="open === b.id" class="cancel">
      <h3>취소할 시간 선택 <small>지금 취소하면 {{ b.refundRate }}% 환불</small></h3>
      <div class="slots">
        <button v-for="s in b.slots" :key="s.hour" :disabled="!s.active || isPast(b.play_date, s.hour)" :class="{ on: picked.has(s.hour) }"
          @click="picked.has(s.hour) ? picked.delete(s.hour) : picked.add(s.hour)">
          <b>{{ pad(s.hour) }}:00</b><small>{{ s.active ? won(s.price) : '취소됨' }}</small>
        </button>
      </div>
      <div class="foot">
        <span>환불 예정 <b>{{ won(expected(b)) }}</b></span><span v-if="error" class="error">{{ error }}</span>
        <button class="line" @click="open = null">닫기</button>
        <button class="primary" :disabled="!picked.size" @click="cancel(b)">{{ picked.size }}시간 취소하기</button>
      </div>
    </div>
  </article>
</template>
