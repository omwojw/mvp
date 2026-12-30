<script setup>
import { computed, onMounted, reactive, ref, watch } from 'vue'

const SKILLS = ['치매', '거동 보조', '석션', '욕창 관리', '식사 보조', '재활 운동'], REGIONS = ['강남구', '서초구', '송파구', '강동구', '마포구', '서대문구', '영등포구', '동작구']
const OFFER = { SENT: '응답 대기', ACCEPTED: '수락', DECLINED: '거절', CLOSED: '마감' }
const day = n => { const d = new Date(); d.setDate(d.getDate() + n); return new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10) }
const tab = ref('guardian'), requests = ref([]), id = ref(0), list = ref([]), open = ref(0), form = ref(null), note = ref(''), carers = ref([]), me = ref(1), box = ref({ offers: [], days: [] }), busy = ref(false)
const cur = computed(() => requests.value.find(r => r.id === id.value))
const won = n => (n / 10000).toLocaleString() + '만원'
const nights = r => Math.round((new Date(r.end_date) - new Date(r.start_date)) / 864e5) + 1
const md = d => { const x = new Date(d); return x.getMonth() + 1 + '월 ' + x.getDate() + '일' }
const api = async (path, body) => {
  const r = await fetch('/api' + path, body === undefined ? {} : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).catch(() => null)
  const d = await r?.text().then(t => t ? JSON.parse(t) : null).catch(() => null)
  if (!r?.ok) throw new Error(d?.message ?? '잠시 후 다시 시도해 주세요.')
  return d
}
const run = async f => { if (busy.value) return; busy.value = true; note.value = ''; try { await f() } catch (e) { note.value = e.message } finally { busy.value = false } }
// 조회는 중복 클릭 방지와 무관하게 항상 실행한다.
const read = async f => { try { await f() } catch (e) { note.value = e.message } }
const load = async () => { requests.value = await api('/requests'); id.value ||= requests.value[0]?.id }
const matches = async () => { const want = id.value; if (!want) return; const d = await api(`/requests/${want}/matches`); if (want === id.value) list.value = d }
const inbox = async () => { const want = me.value; carers.value = await api('/caregivers'); const d = await api(`/caregivers/${want}/offers`); if (want === me.value) box.value = d }
const offer = m => run(async () => { try { await api(`/requests/${id.value}/offers/${m.caregiver.id}`, {}) } finally { await load(); await matches() } })
const answer = (o, a) => run(async () => { try { await api(`/caregivers/${me.value}/offers/${o.offer_id}/${a}`, {}) } finally { await inbox() } })
const write = () => { note.value = ''; form.value = reactive({ guardian: '', patient: '', region: '강남구', place: '병원', start: day(3), end: day(9), night: false, gender: null, budget: 150000, skills: [], memo: '' }) }
const save = () => run(async () => { const d = await api('/requests', form.value); form.value = null; await load(); id.value = d.id })
const calendar = computed(() => Array.from({ length: 21 }, (_, i) => ({ d: day(i), on: box.value.days.includes(day(i)) })))
watch(id, () => { open.value = 0; list.value = []; read(matches) })
watch([tab, me], () => { note.value = ''; read(async () => { if (tab.value === 'carer') await inbox(); else { await load(); await matches() } }) })
onMounted(() => read(load))
</script>
<template>
  <header><b class="logo">곁애</b><nav><button :class="{ on: tab === 'guardian' }" @click="tab = 'guardian'">보호자</button><button :class="{ on: tab === 'carer' }" @click="tab = 'carer'">간병인</button></nav><small>시연용 가상 인물입니다</small></header>
  <p v-if="note && !form" class="error" role="alert">{{ note }}</p>
  <main v-if="tab === 'guardian'">
    <aside><button class="main wide" @click="write">간병 요청하기</button><h2>요청 내역</h2>
      <button v-for="r in requests" :key="r.id" :class="['req', { on: r.id === id }]" @click="id = r.id"><span><b>{{ r.patient }}</b><em :class="{ done: r.status === 'MATCHED' }">{{ r.status === 'MATCHED' ? '매칭 완료' : '찾는 중' }}</em></span><small>{{ r.region }} {{ r.place }} · {{ md(r.start_date) }}부터 {{ nights(r) }}일</small><small>{{ r.matched ? r.matched + ' 간병인 확정' : '제안 ' + r.offers + '명' }}</small></button></aside>
    <section v-if="cur"><div class="need"><h1>{{ cur.patient }}께 맞는 간병인</h1><p>{{ cur.region }} {{ cur.place }}, {{ md(cur.start_date) }}~{{ md(cur.end_date) }}, {{ cur.night ? '야간 포함' : '주간' }}, 하루 {{ won(cur.budget) }}{{ cur.gender ? (cur.gender === 'F' ? ', 여성' : ', 남성') : '' }}</p><p v-if="cur.memo" class="memo">{{ cur.memo }}</p></div>
      <article v-for="(m, i) in list" :key="m.caregiver.id" :class="{ picked: m.offer }"><div class="face" :class="'f' + m.caregiver.id % 4" aria-hidden="true">{{ m.caregiver.name[0] }}</div>
        <div class="info"><h3>{{ m.caregiver.name }} <small>{{ m.caregiver.gender === 'F' ? '여' : '남' }}, {{ m.caregiver.age }}세</small><i v-if="i === 0 && cur.status === 'OPEN'">가장 잘 맞아요</i></h3><p>{{ m.caregiver.intro }}</p><p class="meta">경력 {{ m.caregiver.career }}년 · ★ {{ m.caregiver.rating }} ({{ m.caregiver.reviews }}) · {{ m.caregiver.region }} · 하루 {{ won(m.caregiver.wage) }}</p>
          <p class="tags"><span v-for="s in m.skills" :key="s" :class="{ hit: cur.skills.split(',').includes(s) }">{{ cur.skills.split(',').includes(s) ? '✓ ' : '' }}{{ s }}</span></p>
          <div v-if="open === m.caregiver.id" class="parts"><div v-for="p in m.parts" :key="p.name"><span>{{ p.name }}</span><span class="bar"><i :style="{ width: p.score / p.max * 100 + '%' }" /></span><b>{{ p.score }}/{{ p.max }}</b><small>{{ p.reason }}</small></div></div></div>
        <div class="side"><button class="score" :aria-expanded="open === m.caregiver.id" @click="open = open === m.caregiver.id ? 0 : m.caregiver.id"><b>{{ m.total }}</b>점<small>{{ open === m.caregiver.id ? '접기' : '점수 근거' }}</small></button>
          <span v-if="m.offer" :class="['state', m.offer]">{{ OFFER[m.offer] }}</span><button v-else-if="cur.status === 'OPEN'" class="main" :disabled="busy" @click="offer(m)">제안 보내기</button></div></article>
      <p v-if="!list.length && !busy" class="empty">조건에 맞는 간병인이 없습니다. 기간이나 성별 조건을 넓혀 다시 요청해 주세요.</p></section>
  </main>
  <main v-else>
    <aside><h2>간병인 선택</h2><button v-for="c in carers" :key="c.id" :class="['req', { on: c.id === me }]" @click="me = c.id"><span><b>{{ c.name }}</b><em v-if="c.waiting">새 제안 {{ c.waiting }}</em></span><small>{{ c.region }}</small></button></aside>
    <section><div class="need"><h1>받은 제안</h1><p>수락하면 바로 확정되고, 같은 기간의 다른 일정은 받을 수 없습니다.</p></div>
      <div class="cal"><h3>앞으로 3주 일정</h3><div><span v-for="c in calendar" :key="c.d" :class="{ on: c.on }"><small>{{ '일월화수목금토'[new Date(c.d).getDay()] }}</small>{{ +c.d.slice(8) }}<b v-if="c.on">근무</b></span></div></div>
      <article v-for="o in box.offers" :key="o.offer_id"><div class="info"><h3>{{ o.patient }} <small>보호자 {{ o.guardian }}</small></h3><p>{{ o.memo }}</p><p class="meta">{{ o.region }} {{ o.place }} · {{ md(o.start_date) }}~{{ md(o.end_date) }} ({{ nights(o) }}일) · {{ o.night ? '야간 포함' : '주간' }}</p><p class="tags"><span v-for="s in o.skills.split(',').filter(Boolean)" :key="s">{{ s }}</span></p></div>
        <div class="side"><b class="pay">하루 {{ won(o.budget) }}</b><template v-if="o.offer_status === 'SENT'"><button class="main" :disabled="busy" @click="answer(o, 'accept')">수락하기</button><button :disabled="busy" @click="answer(o, 'decline')">거절</button></template><span v-else :class="['state', o.offer_status]">{{ OFFER[o.offer_status] }}</span></div></article>
      <p v-if="!box.offers.length && !busy" class="empty">아직 받은 제안이 없습니다.</p></section>
  </main>
  <div v-if="form" class="back" @click.self="form = null"><form role="dialog" aria-label="간병 요청" @submit.prevent="save"><h2>간병 요청하기</h2>
    <div class="grid"><label>보호자 이름<input v-model="form.guardian" required maxlength="20" /></label><label>돌봄 받으실 분<input v-model="form.patient" required maxlength="20" placeholder="예: 78세 어머니" /></label><label>지역<select v-model="form.region"><option v-for="r in REGIONS" :key="r">{{ r }}</option></select></label><label>장소<select v-model="form.place"><option>병원</option><option>자택</option><option>요양시설</option></select></label>
      <label>시작일<input v-model="form.start" type="date" :min="day(0)" required /></label><label>종료일<input v-model="form.end" type="date" :min="form.start" required /></label><label>하루 예산(원)<input v-model.number="form.budget" type="number" step="5000" min="80000" max="500000" required /></label><label>간병인 성별<select v-model="form.gender"><option :value="null">상관없음</option><option value="F">여성</option><option value="M">남성</option></select></label></div>
    <fieldset><legend>필요한 돌봄</legend><label v-for="s in SKILLS" :key="s" :class="{ on: form.skills.includes(s) }"><input v-model="form.skills" type="checkbox" :value="s" />{{ s }}</label></fieldset><label class="check"><input v-model="form.night" type="checkbox" />야간에도 필요합니다</label><label>전달할 내용<textarea v-model="form.memo" maxlength="300" rows="2" /></label>
    <p v-if="note" class="error" role="alert">{{ note }}</p><div class="acts"><button type="button" @click="form = null">취소</button><button class="main" :disabled="busy">맞는 간병인 보기</button></div></form></div>
</template>
