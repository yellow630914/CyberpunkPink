<script setup lang="ts">
import { computed } from 'vue'
import Hint from '../Hint.vue'
import { useAudio } from '../../stores/audio'
import { CHANNEL_NAME } from '../../audio/view'
import type { AudioSettings } from '../../audio/player'

/**
 * 設定的「聲音」：音量與靜音（UI.md 15.1；M7-audio-ui）。只讀寫 stores/audio；預設值讀 audio_rule.defaults（引擎的清單）。
 * 這台機器的偏好，存在瀏覽器，不進存檔。
 */
const a = useAudio()
type Vol = keyof AudioSettings['volumes']
const ROWS: Array<{ k: Vol; name: string; hint: string }> = [
  { k: 'master', name: '總音量', hint: '其他四軌的音量都會乘上這一格的比例。' },
  { k: 'bgm', name: CHANNEL_NAME.bgm, hint: '背景音樂。' },
  { k: 'sfx', name: CHANNEL_NAME.sfx, hint: '戰鬥、檢定、拿到東西等等的音效。' },
  { k: 'ui', name: CHANNEL_NAME.ui, hint: '按鈕、打開視窗、跳出提醒。' },
  { k: 'amb', name: CHANNEL_NAME.amb, hint: '環境音：街上、室內、內海的底噪。' },
]
const defaults = computed(() => a.manifest().rule.defaults)
const pct = (x: number): number => Math.round(x * 100)
function setVol(k: Vol, ev: Event): void {
  const n = Number((ev.target as HTMLInputElement).value)
  if (!Number.isFinite(n)) return
  a.setSettings({ volumes: { ...a.settings.volumes, [k]: Math.min(1, Math.max(0, n / 100)) }, muted: a.settings.muted })
}
const toggleMute = (): void => a.setSettings({ volumes: { ...a.settings.volumes }, muted: !a.settings.muted })
const resetVolumes = (): void => a.setSettings({ volumes: { ...defaults.value }, muted: a.settings.muted })
</script>

<template>
  <div data-snd-volumes>
    <p class="snd-grp">音量<Hint>這一頁是這台機器的偏好，存在瀏覽器裡，所有存檔共用。放開滑桿會播一聲範例。</Hint></p>
    <div v-for="r in ROWS" :key="r.k" class="snd-row" :class="{ chg: a.settings.volumes[r.k] !== defaults[r.k] }" :data-snd-vol="r.k">
      <span class="snd-nm">{{ r.name }}<Hint :text="r.hint" /></span>
      <span class="snd-val" :data-snd-vol-val="r.k">{{ pct(a.settings.volumes[r.k]) }}%</span>
      <span class="snd-df">預設 <b>{{ pct(defaults[r.k]) }}%</b></span>
      <input type="range" class="snd-range snd-wide" min="0" max="100" step="1" :value="pct(a.settings.volumes[r.k])" :aria-label="r.name" :data-snd-vol-input="r.k" @input="setVol(r.k, $event)" @change="a.sample(r.k)">
    </div>
    <div class="snd-go"><button type="button" class="btn sm" data-snd-reset @click="resetVolumes">音量恢復預設</button></div>

    <p class="snd-grp">靜音</p>
    <div class="snd-row" :class="{ chg: a.settings.muted }" data-snd-mute>
      <span class="snd-nm">全部靜音<Hint>狀態列也有一顆靜音鍵。靜音時音量設定不變，關掉就回到原本的大小。</Hint></span>
      <button type="button" class="snd-sw" role="switch" :aria-checked="a.settings.muted" aria-label="全部靜音" :class="{ on: a.settings.muted }" data-snd-mute-switch @click="toggleMute" />
      <span class="snd-df">預設 <b>關</b></span>
    </div>
    <div class="snd-row" :class="{ chg: !a.muteInBackground }" data-snd-bg>
      <span class="snd-nm">切到背景時靜音<Hint>切到別的分頁或視窗時暫停所有聲音，回來再繼續。關掉的話，音樂與環境音在背景照樣放。第一次點擊或按鍵之前遊戲不出聲，這一項不能關（瀏覽器的規定）。</Hint></span>
      <button type="button" class="snd-sw" role="switch" :aria-checked="a.muteInBackground" aria-label="切到背景時靜音" :class="{ on: a.muteInBackground }" data-snd-bg-switch @click="a.setMuteInBackground(!a.muteInBackground)" />
      <span class="snd-df">預設 <b>開</b></span>
    </div>
  </div>
</template>
