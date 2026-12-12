<script setup lang="ts">
import { computed, reactive, ref } from 'vue'
import { MANUAL_SCENES_MAX, SCENE_NOTE_MAX } from '@engine/src'
import Dialog from '../components/Dialog.vue'
import Hint from '../components/Hint.vue'
import ReasonButton from '../components/ReasonButton.vue'
import { useEngine } from '../stores/engine'
import { useUi } from '../stores/ui'
import { presetSpots } from '../lib/imageView'

/**
 * 手動分段插圖（照 ElondiaRPG 的 SceneSplitDialog；A8）：在段落後面勾要畫的位置（最多 MANUAL_SCENES_MAX 個），每個位置可以寫一句方向（SCENE_NOTE_MAX 字內）。
 * 已經有圖的位置預先勾好：沒寫方向的照舊留著；寫了方向的照方向重畫成那一張的新一版；取消勾選的舊圖會刪掉。AI 漏掉的位置會寫在那則日誌的最後。
 * 位置怎麼對、方向怎麼用、上限是多少、能不能畫（illustrateBlock）都是引擎的；這裡只收玩家勾的位置與寫的字。
 */
const props = defineProps<{ entryId: number; stacked?: boolean; reportId: string }>()
const eng = useEngine()
const ui = useUi()

const paragraphs = computed(() => eng.images.paragraphs(props.reportId))
const existing = computed(() => eng.images.scenesOf(props.reportId))
const preset = presetSpots(eng.images.scenesOf(props.reportId), eng.images.paragraphs(props.reportId).length, MANUAL_SCENES_MAX)
const picked = ref<number[]>([...preset])
const notes = reactive<Record<number, string>>({})
const first = ref(false)
const full = computed(() => picked.value.length >= MANUAL_SCENES_MAX)
const has = (n: number): boolean => existing.value.some((s) => !s.stale && s.after === n)
const dropped = computed(() => preset.filter((n) => !picked.value.includes(n)).length)
const block = computed(() => eng.images.illustrateBlock(props.reportId))
const why = computed(() => block.value?.reason ?? (picked.value.length === 0 ? '先在段落後面勾至少一個位置。' : null))

function toggle(n: number): void {
  if (picked.value.includes(n)) picked.value = picked.value.filter((x) => x !== n)
  else if (!full.value) picked.value = [...picked.value, n].sort((a, b) => a - b)
}
function go(): void {
  const spots = [...picked.value]
  const text: Record<number, string> = {}
  for (const n of spots) if ((notes[n] ?? '').trim()) text[n] = notes[n]!.trim()
  const id = eng.images.illustrate(props.reportId, { spots, notes: text, ...(first.value ? { pov: 'first' as const } : {}) })
  const j = eng.images.job(id)
  if (j?.status === 'failed') { ui.toast(j.error ?? '現在畫不了。', 'warn'); return }
  ui.toast('排進佇列了。')
  ui.close(props.entryId)
}
const clip = (s: string): string => (s.length > 60 ? `${s.slice(0, 60)}…` : s)
</script>

<template>
<Dialog :entry-id="entryId" :stacked="stacked" title="手動分段插圖" :sub="`最多 ${MANUAL_SCENES_MAX} 張`" size="md">
  <template #header><Hint title="手動分段">在段落後面勾要畫的位置，每個位置可以寫一句方向（例如「從背後拍」）。已經有圖、沒寫方向的位置照舊留著；寫了方向的會重畫成新的一版；取消勾選的舊圖會刪掉。</Hint></template>
  <section class="panel cut pad ssd" data-scene-split>
    <p v-if="paragraphs.length === 0" class="empty-note" data-split-empty>這則紀錄沒有正文，沒有可以分段的地方。</p>
    <ol class="ssd-list">
      <li v-for="(p, i) in paragraphs" :key="i" class="ssd-row" :class="{ on: picked.includes(i + 1) }" :data-para="i + 1">
        <p class="ssd-text">{{ clip(p) }}</p>
        <label class="ssd-pick" :class="{ off: !picked.includes(i + 1) && full }">
          <input type="checkbox" :checked="picked.includes(i + 1)" :disabled="!picked.includes(i + 1) && full" :data-pick="i + 1" @change="toggle(i + 1)">
          在這段之後畫一張<small v-if="has(i + 1)" class="img-note" data-has-image>（已經有一張）</small>
        </label>
        <label v-if="picked.includes(i + 1)" class="img-fld ssd-note">
          <span>方向（選填）</span>
          <input v-model="notes[i + 1]" class="img-inp" type="text" :maxlength="SCENE_NOTE_MAX" :data-note="i + 1" :placeholder="has(i + 1) ? '寫了就重畫成新的一版' : '想怎麼畫'">
        </label>
      </li>
    </ol>
    <p v-if="full" class="img-note" data-full>最多 {{ MANUAL_SCENES_MAX }} 個位置；要換位置先取消一個。</p>
    <p v-if="dropped > 0" class="img-note" data-dropped>沒勾的 {{ dropped }} 張舊圖會刪掉。</p>
    <div class="img-row">
      <label class="ssd-chk"><input v-model="first" type="checkbox" data-pov>第一人稱鏡頭（主角不入鏡）</label>
    </div>
    <div class="img-row">
      <ReasonButton free sm pri :reason="why" data-split-go @go="go">畫（{{ picked.length }} 張）</ReasonButton>
      <button type="button" class="btn sm" data-split-cancel @click="ui.close(entryId)">先不畫</button>
    </div>
    <p v-if="why && picked.length > 0" class="img-note" data-why>{{ why }}</p>
  </section>
</Dialog>
</template>

<style scoped>
.ssd { display: grid; gap: var(--space-3); min-width: 0; }
.ssd-list { list-style: none; margin: 0; padding: 0; display: grid; gap: var(--space-2); }
.ssd-row { display: grid; gap: var(--space-2); padding: var(--space-3); background: var(--bg-2); min-width: 0; }
.ssd-row.on { box-shadow: inset 3px 0 0 var(--a); }
.ssd-text { margin: 0; font-size: var(--fs-sm); color: var(--ink-2); overflow-wrap: anywhere; }
.ssd-pick { display: inline-flex; gap: var(--space-2); align-items: center; font-size: var(--fs-sm); font-weight: 800; }
.ssd-pick.off { opacity: .55; }
.ssd-chk { display: inline-flex; gap: var(--space-2); align-items: center; font-size: var(--fs-sm); }
</style>
