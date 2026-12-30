<script setup>
import { ref } from 'vue'
import Booking from './Booking.vue'
import Mine from './Mine.vue'
import Admin from './Admin.vue'

// 로그인 대신 쓰는 시연용 고객
const user = { name: '김민수', phone: '010-1234-5678' }
const tabs = { book: '예약하기', mine: '내 예약', admin: '시설 관리자' }
const tab = ref(tabs[location.hash.slice(1)] ? location.hash.slice(1) : 'book')
const go = t => { tab.value = t; history.replaceState(null, '', '#' + t) }
</script>
<template>
  <header>
    <div class="bar">
      <b class="logo">PLAY<i>COURT</i></b>
      <nav><button v-for="(t, k) in tabs" :key="k" :class="{ on: tab === k }" @click="go(k)">{{ t }}</button></nav>
      <span class="who">{{ tab === 'admin' ? '잠실 스포츠파크 관리자' : user.name + '님' }}</span>
    </div>
  </header>
  <main>
    <Booking v-if="tab === 'book'" :user="user" @done="go('mine')" />
    <Mine v-else-if="tab === 'mine'" :user="user" />
    <Admin v-else />
  </main>
</template>
