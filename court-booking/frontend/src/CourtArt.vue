<script setup>
defineProps({ type: String })
const bg = { futsal: '#2f9e5b', tennis: '#3a6fb0', badminton: '#2c8c82', basketball: '#d08a4a' }
</script>
<template>
  <svg viewBox="0 0 160 100" class="art" aria-hidden="true">
    <rect width="160" height="100" :fill="bg[type]" />
    <g v-if="type === 'futsal'" fill="none" stroke="#fff" stroke-width="1.6">
      <rect v-for="i in 4" :key="i" :x="i * 40 - 40" y="0" width="20" height="100" fill="#fff" opacity=".07" stroke="none" />
      <rect x="12" y="12" width="136" height="76" /><path d="M80 12v76" /><circle cx="80" cy="50" r="13" />
      <path d="M12 30a20 20 0 0 1 0 40M148 30a20 20 0 0 0 0 40" />
    </g>
    <g v-else-if="type === 'basketball'" fill="none" stroke="#fff" stroke-width="1.6">
      <rect x="12" y="12" width="136" height="76" /><path d="M80 12v76" /><circle cx="80" cy="50" r="11" />
      <rect x="12" y="38" width="28" height="24" fill="#fff" fill-opacity=".18" /><rect x="120" y="38" width="28" height="24" fill="#fff" fill-opacity=".18" />
      <path d="M12 20h10a30 30 0 0 1 0 60H12M148 20h-10a30 30 0 0 0 0 60h10" />
    </g>
    <g v-else fill="none" stroke="#fff" stroke-width="1.6">
      <rect x="20" y="16" width="120" height="68" fill="#fff" fill-opacity=".1" /><path d="M20 25h120M20 75h120M80 10v80" />
      <path v-if="type === 'tennis'" d="M48 25v50M112 25v50M48 50h64" />
      <path v-else d="M66 16v68M94 16v68M28 16v68M132 16v68M20 50h46M94 50h46" />
    </g>
  </svg>
</template>
