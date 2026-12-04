<template>
<!-- 預設立繪：隨遊戲附的向量剪影（不在遊戲裡生）。正式的預設立繪圖做好之後換掉這個檔。 -->
<svg class="sil" viewBox="0 0 120 150" role="img" aria-label="預設立繪（還沒有生成的圖）" preserveAspectRatio="xMidYMid meet">
  <circle cx="60" cy="52" r="30" fill="var(--b)" />
  <path d="M14 150c0-34 20-56 46-56s46 22 46 56z" fill="var(--b)" />
  <rect x="52" y="118" width="16" height="6" rx="3" fill="var(--a)" />
</svg>
</template>

<style scoped>
.sil { width: 100%; height: 100%; display: block; opacity: .85; }
</style>
