<script setup lang="ts">
import { computed, onMounted, watch } from 'vue'
import { useEngine } from '../../stores/engine'
import { avatarGlyph } from '../../lib/avatarView'
import { portraitSrc } from '../../lib/defaultArt'
import type { AvatarSize } from '../../lib/avatarView'

/**
 * 小頭像（G1；用在隊伍、人物、關係、名冊的清單）：這個人有立繪就顯示目前那一版（裁到上半身），沒有就顯示名字的第一個字。
 * 只讀引擎的圖庫（eng.images.view、urlOf）；**不會自己生圖**：沒有圖的人要到角色卡或關係詳情的立繪框生成。
 * 立繪重畫、換版本、刪除之後，圖庫的快取更新，這裡跟著換。
 */
const props = withDefaults(defineProps<{ subject: { kind: string; id: string }; name?: string; size?: AvatarSize }>(), { size: 'md' })
const eng = useEngine()

const key = computed(() => eng.images.portraitKey(props.subject))
const meta = computed(() => eng.images.view(key.value).current)
/** 玩家生的圖優先；沒有才是 NPC 的預設立繪（0kl）；都沒有顯示名字第一個字 */
const url = computed(() => portraitSrc(props.subject, meta.value ? eng.images.urlOf(key.value, meta.value.version) : null))
const glyph = computed(() => avatarGlyph(props.name))

onMounted(() => { void eng.images.load(key.value) })
watch(key, (k) => { void eng.images.load(k) })
watch(() => meta.value?.version, (v) => { if (v) void eng.images.ensureUrl(key.value, v) }, { immediate: true })
</script>

<template>
<span class="pav" :class="`pav-${size}`" :data-avatar="subject.id" :data-has-image="url ? '1' : undefined" aria-hidden="true">
  <img v-if="url" :src="url" alt="" loading="lazy" draggable="false">
  <span v-else class="pav-glyph">{{ glyph }}</span>
</span>
</template>

<style scoped>
.pav { display: grid; place-items: center; flex: none; overflow: hidden; background: var(--bg-2); color: var(--b); font-weight: 900; border-radius: 10px; }
.pav-sm { width: 28px; height: 28px; font-size: var(--fs-fine); border-radius: 8px; }
.pav-md { width: 40px; height: 40px; font-size: var(--fs-card); }
.pav-lg { width: 56px; height: 56px; font-size: var(--fs-section); border-radius: 12px; }
.pav img { width: 100%; height: 100%; object-fit: cover; object-position: top; display: block; }
.pav-glyph { line-height: 1; }
</style>
