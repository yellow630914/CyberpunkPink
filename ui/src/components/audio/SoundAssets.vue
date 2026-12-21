<script setup lang="ts">
import { computed, ref } from 'vue'
import Hint from '../Hint.vue'
import { useAudio } from '../../stores/audio'
import { useUi } from '../../stores/ui'
import { overrideFits, type StoredSound } from '../../audio/overrides'
import { CHANNELS, CHANNEL_NAME, filterSlots, latestWarnings, sizeText, sourceOf } from '../../audio/view'
import type { AudioChannel, AudioSlotView } from '@engine/src'

/**
 * 「聲音素材」頁（UI.md 15.1；AUDIO 第 4 節；M7-audio-ui）：每一槽試聽、換成自己的檔或網址、還原、用了多少空間、找不到的檔。
 * 最高準則：換上的檔與網址一個字也不檢查；只有合計上限（override_cap_mb）。上限夠不夠是 overrideFits，槽與素材是引擎的清單。
 */
const a = useAudio()
const ui = useUi()
const manifest = computed(() => a.manifest())
const capMb = computed(() => manifest.value.rule.override_cap_mb)
const own = computed(() => new Map<string, StoredSound>(a.overrideRows.map((r) => [r.slot, r])))
const usedBytes = computed(() => a.overrideRows.reduce((n, r) => n + r.bytes, 0))
const usedPct = computed(() => Math.min(100, Math.round((usedBytes.value / (capMb.value * 1024 * 1024)) * 100)))

const channel = ref<AudioChannel | 'all'>('all')
const query = ref('')
const changedOnly = ref(false)
const rows = computed<AudioSlotView[]>(() => filterSlots(manifest.value.slots, { channel: channel.value, query: query.value, changedOnly: changedOnly.value }, own.value))
const missing = computed(() => latestWarnings(a.warnings))
const nameOf = (slot: string): string => manifest.value.slots.find((s) => s.id === slot)?.label ?? slot

const fileInput = ref<HTMLInputElement | null>(null)
const pickSlot = ref<string | null>(null)
const urlSlot = ref<string | null>(null)
const urlText = ref('')
const checking = ref(false)

const warn = (m: string): void => ui.toast(m, 'warn')

async function listen(slot: string): Promise<void> {
  const why = await a.preview(slot)
  if (why) warn(why)
}
function chooseFile(slot: string): void { pickSlot.value = slot; fileInput.value?.click() }
async function onFile(ev: Event): Promise<void> {
  const input = ev.target as HTMLInputElement
  const file = input.files?.[0]
  const slot = pickSlot.value
  input.value = ''
  if (!file || !slot) return
  const why = overrideFits(a.overrideRows, slot, file.size, capMb.value)
  if (why) { warn(why); return }
  try { await a.setOverride(slot, { name: file.name, type: file.type, data: file }); ui.toast(`「${nameOf(slot)}」換成了 ${file.name}。`, 'info') } catch { warn('這個瀏覽器存不了這個檔。') }
}
function openUrl(slot: string): void { urlSlot.value = urlSlot.value === slot ? null : slot; urlText.value = own.value.get(slot)?.name ?? '' }
async function applyUrl(): Promise<void> {
  const slot = urlSlot.value
  const u = urlText.value.trim()
  if (!slot || u === '') { warn('網址是空的。'); return }
  try { await a.setOverrideUrl(slot, u); urlSlot.value = null; ui.toast(`「${nameOf(slot)}」換成了這個網址。`, 'info') } catch { warn('這個瀏覽器存不了這個網址。') }
}
async function restore(slot: string): Promise<void> { try { await a.removeOverride(slot); ui.toast(`「${nameOf(slot)}」還原了。`, 'info') } catch { warn('還原不了。') } }
async function restoreAll(): Promise<void> { try { await a.removeAllOverrides(); ui.toast('全部還原了。', 'info') } catch { warn('還原不了。') } }
async function recheck(): Promise<void> { checking.value = true; try { await a.check() } finally { checking.value = false } }
</script>

<template>
  <div data-snd-assets>
    <p class="snd-grp">用了多少空間<Hint>換上的檔案存在這台機器的瀏覽器裡（不進存檔、不進匯出的世界包），總量有上限。換成網址的不佔空間。內容與網址不會被檢查；如果聽不到聲音，就是檔案壞了或網址讀不到，可以在下面的「找不到的檔」查看。</Hint></p>
    <div class="snd-row" data-snd-usage>
      <span class="snd-nm">已用 <span class="snd-val" data-snd-used>{{ sizeText(usedBytes) }}</span> / <span class="snd-val" data-snd-cap>{{ capMb }} MB</span></span>
      <meter class="snd-meter" min="0" max="100" :value="usedPct" aria-label="已用空間" />
      <button type="button" class="btn sm" :class="{ 'is-unavailable': a.overrideRows.length === 0 }" :aria-disabled="a.overrideRows.length === 0 || undefined" data-snd-restore-all @click="a.overrideRows.length === 0 ? ui.toast('沒有換過的聲音。', 'warn') : restoreAll()">全部還原</button>
    </div>

    <p class="snd-grp">找不到的檔<Hint>播的時候讀不到、解碼失敗的素材會列在這裡（每一槽最近一則）。「重新檢查」把每個群組的素材讀一遍；沒有列的就是都讀得到。</Hint></p>
    <div v-if="missing.length === 0" class="snd-note" data-snd-missing-none>目前沒有讀不到的檔。</div>
    <div v-for="w in missing" :key="w.slot" class="snd-warn" data-snd-missing><b>{{ nameOf(w.slot) }}</b>　<span class="snd-sub">{{ w.slot }}</span><br>{{ w.msg }}</div>
    <div class="snd-go"><button type="button" class="btn sm" :aria-disabled="checking ? 'true' : undefined" data-snd-check @click="!checking && recheck()">{{ checking ? '檢查中…' : '重新檢查' }}</button><button v-if="missing.length" type="button" class="btn sm" data-snd-clear-warn @click="a.clearWarnings()">清除</button></div>

    <p class="snd-grp">每一槽<Hint>每一槽是遊戲裡的一個時機（按按鈕、命中、換地方……）。世界包只改「這一槽放哪個檔」；你換上的檔優先。音樂與環境音試聽時會暫時蓋過遊戲正在放的，按停止就回來。</Hint></p>
    <div class="snd-filter">
      <span class="snd-seg"><button type="button" :class="{ on: channel === 'all' }" @click="channel = 'all'">全部</button><button v-for="c in CHANNELS" :key="c" type="button" :class="{ on: channel === c }" :data-snd-ch="c" @click="channel = c">{{ CHANNEL_NAME[c] }}</button></span>
      <input v-model="query" type="search" class="snd-inp" placeholder="搜尋槽的名字或說明" aria-label="搜尋聲音槽" data-snd-search>
      <label class="snd-chk"><input v-model="changedOnly" type="checkbox" data-snd-changed-only> 只看換過的</label>
    </div>
    <input ref="fileInput" type="file" class="snd-file" tabindex="-1" aria-hidden="true" data-snd-file @change="onFile">
    <div v-if="rows.length === 0" class="snd-note">沒有符合的槽。</div>
    <div v-for="s in rows" :key="s.id" class="snd-slot" :class="{ chg: own.has(s.id) }" :data-snd-slot="s.id">
      <div class="snd-head">
        <span class="snd-nm"><span class="pill">{{ CHANNEL_NAME[s.channel] }}</span>{{ s.asset?.name ?? s.id }}<span v-if="s.orphan" class="pill warn">對象不存在</span></span>
        <span class="snd-btns">
          <button v-if="a.previewing === s.id" type="button" class="btn sm pri" :data-snd-stop="s.id" @click="a.stopPreview()">停止</button>
          <button v-else type="button" class="btn sm" :data-snd-play="s.id" @click="listen(s.id)">試聽</button>
          <button type="button" class="btn sm" :data-snd-file-btn="s.id" @click="chooseFile(s.id)">換成檔案</button>
          <button type="button" class="btn sm" :class="{ on: urlSlot === s.id }" :data-snd-url-btn="s.id" @click="openUrl(s.id)">換成網址</button>
          <button type="button" class="btn sm" :class="{ 'is-unavailable': !own.has(s.id) }" :aria-disabled="!own.has(s.id) || undefined" :data-snd-restore="s.id" @click="own.has(s.id) ? restore(s.id) : ui.toast('這一槽沒有換過。', 'warn')">還原</button>
        </span>
      </div>
      <div class="snd-sub">{{ s.label }}<template v-if="s.asset?.name"> ・ {{ s.id }}</template></div>
      <div class="snd-src" :data-snd-source="sourceOf(s, own.get(s.id)).kind"><span class="snd-sub">現在：</span>{{ sourceOf(s, own.get(s.id)).text }}<span v-if="own.has(s.id) && s.asset" class="snd-sub">（蓋過世界包的素材）</span><span v-if="s.pack && !own.has(s.id)" class="snd-sub"> ・ 來自 {{ s.pack }}</span></div>
      <form v-if="urlSlot === s.id" class="snd-urlrow" :data-snd-url-form="s.id" @submit.prevent="applyUrl">
        <input v-model="urlText" type="text" class="snd-inp" placeholder="音檔的網址" aria-label="音檔的網址" :data-snd-url-input="s.id">
        <button type="submit" class="btn sm pri" :data-snd-url-ok="s.id">用這個網址</button>
      </form>
    </div>
  </div>
</template>

<style scoped>
.snd-meter { width: 100%; min-width: 120px; height: var(--space-4); accent-color: var(--a); }
.snd-filter { display: flex; gap: var(--space-3); flex-wrap: wrap; align-items: center; margin-bottom: var(--space-3); }
.snd-filter .snd-inp { flex: 1 1 160px; }
.snd-chk { display: inline-flex; gap: var(--space-2); align-items: center; font-size: var(--fs-sm); color: var(--ink-2); }
.snd-file { position: absolute; width: 1px; height: 1px; opacity: 0; pointer-events: none; }
.snd-slot { padding: var(--space-4); background: var(--bg-2); margin-bottom: var(--space-2); display: grid; gap: var(--space-2); }
.snd-slot.chg { box-shadow: inset 3px 0 0 var(--a); }
.snd-head { display: flex; gap: var(--space-3); justify-content: space-between; align-items: center; flex-wrap: wrap; }
.snd-btns { display: inline-flex; gap: var(--space-2); flex-wrap: wrap; }
.snd-src { font-size: var(--fs-sm); overflow-wrap: anywhere; }
.snd-urlrow { display: flex; gap: var(--space-3); flex-wrap: wrap; }
.snd-urlrow .snd-inp { flex: 1 1 200px; }
</style>
