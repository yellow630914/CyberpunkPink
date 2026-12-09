<script setup lang="ts">
import { computed } from 'vue'
import { textCount } from '../../lib/mediaView'

/**
 * 玩家打的字（片的標題、簡介）：即時字數；超過引擎的上限不硬擋：字數變紅、照樣送出，由引擎截斷並顯示它回的提醒。
 * 原樣送出：不 trim、不篩選、不改寫、不提示內容；沒寫就顯示引擎給的模板字（placeholder）。計數照「字」算，和引擎一樣（表情符號算一個字）。
 */
const props = defineProps<{ modelValue: string; limit: number; label: string; placeholder?: string; multiline?: boolean; field: string }>()
const emit = defineEmits<{ (e: 'update:modelValue', v: string): void }>()
const used = computed(() => textCount(props.modelValue))
const over = computed(() => used.value > props.limit)
function onInput(ev: Event): void {
  emit('update:modelValue', (ev.target as HTMLInputElement | HTMLTextAreaElement).value)
}
</script>

<template>
  <label class="cf" :data-field="field">
    <span class="k">{{ label }}（選填）</span>
    <textarea v-if="multiline" class="inp" rows="2" :value="modelValue" :placeholder="placeholder" :aria-label="label" :data-input="field" @input="onInput" />
    <input v-else class="inp" type="text" :value="modelValue" :placeholder="placeholder" :aria-label="label" :data-input="field" @input="onInput">
    <span class="row">
      <small class="cnt mono" :class="{ over }" :data-count="field">{{ used }}／{{ limit }}</small>
      <small v-if="over" class="over" :data-over="field">超過了：照樣送出，由系統截到 {{ limit }} 字並提醒你。</small>
    </span>
  </label>
</template>

<style scoped>
.cf { display: grid; gap: var(--space-2); min-width: 0; }
.inp { width: 100%; resize: vertical; background: var(--bg-term); color: var(--ink); border: 0; box-shadow: inset 0 0 0 2px var(--line); padding: var(--space-3) var(--space-4); font: 600 var(--fs-md) var(--font); }
.row { display: flex; gap: var(--space-3); align-items: baseline; flex-wrap: wrap; }
.cnt { color: var(--ink-3); font-size: var(--fs-fine); }
.cnt.over, .over { color: var(--danger); font-weight: 800; }
</style>
