<script setup lang="ts">
import { computed } from 'vue'
import { BILL_MULT_RANGE, XP_MULT_RANGE } from '@engine/src'
import Hint from './Hint.vue'
import { useEngine } from '../stores/engine'
import { useSettings } from '../stores/settings'
import { useUi } from '../stores/ui'
import { BILL_PRESETS, PRESET_MULT, presetOf } from '../lib/bills'
import type { UiRules } from '../lib/engineView'

/**
 * 存檔規則（UI 15.1 節）：難度與各項倍率、戰敗的設定。設定的「遊戲」分頁與建角的第 10 步共用這一個元件（建角的起始數字不在這裡：各步驟就地調，見 components/creation/KnobRow.vue）。
 * - 沒有給 run（標題、建角）：讀寫設定 store，是開新局的預設值。
 * - run（一局進行中打開設定）：畫的是這個存檔現在的規則，改了送引擎的 rules 變更、馬上生效；不能改的時候（引擎給原因：戰鬥中、戰敗還在等選擇……）整組灰掉。不動預設值。
 * 難度只調敵人與 DC；其餘各自獨立（BALANCE 7.4 節）。
 */
const props = withDefaults(defineProps<{ compact?: boolean; run?: boolean }>(), { compact: false, run: false })
const st = useSettings()
const s = st.s
const eng = useEngine()
const ui = useUi()
const DIFFS = ['故事', '簡單', '普通', '困難', '傳奇', '自訂'] as const
const r = computed<UiRules>(() => (props.run ? eng.saveRules.view() : null) ?? s)
const lock = computed<string | null>(() => (props.run ? eng.saveRules.lock() : null))
const chg = (k: keyof UiRules): boolean => r.value[k] !== st.defaults[k]
function set(patch: Partial<UiRules>) {
  if (!props.run) { Object.assign(s, patch); return }
  const why = eng.saveRules.set(patch)
  if (why) ui.toast(why, 'warn')
}
/** 自訂：一局進行中先開表、按「用這張表」才整張套用；開新局的預設值照舊邊改邊存 */
const editTable = () => ui.open('difficulty', { run: props.run })
function pickDifficulty(d: UiRules['difficulty']) {
  if (d !== '自訂') { set({ difficulty: d }); return }
  if (!props.run) set({ difficulty: d })
  editTable()
}
function step(k: 'xpMult' | 'billMult', d: number, [lo, hi]: readonly [number, number]) {
  const v = Math.round((r.value[k] + d) * 100) / 100
  if (v < lo || v > hi) { ui.toast(`範圍是 ×${lo}～${hi}。`, 'warn'); return }
  set({ [k]: v })
}
const sign = (n: number) => `${n >= 0 ? '+' : ''}${n}`
</script>

<template>
  <div class="rules" :class="{ compact }" :data-rules-run="run">
    <p v-if="lock" class="blocking" data-rules-lock>現在不能改：{{ lock }}</p>
    <fieldset class="lockable" :disabled="!!lock">
    <p class="setgrp">難度<Hint>難度只調兩件事：敵人的生命、傷害與感載上限，以及寫成檔位的檢定 DC。下面的設定和難度分開，換難度不會動到它們。</Hint></p>
    <div class="diffs">
      <button v-for="d in DIFFS" :key="d" type="button" class="dcard" :class="{ on: r.difficulty === d }" :aria-pressed="r.difficulty === d" :data-diff="d" @click="pickDifficulty(d)">{{ d }}</button>
    </div>
    <div v-if="r.difficulty === '自訂'" class="go left"><button type="button" class="btn sm" @click="editTable">編輯自訂的係數表</button><span class="t-fine" data-custom-sum>首領 生命 ×{{ r.customDiff.boss.hp }}・DC {{ sign(r.customDiff.dc) }}・公關點 {{ sign(r.customDiff.pr) }}</span></div>
    <p class="setgrp">倍率</p>
    <div class="setrow" :class="{ chg: chg('xpMult') }" data-rule="xpMult">
      <span class="nm">歷練倍率<Hint text="你得到的所有歷練點都會乘上這個倍率，和難度無關。" /></span>
      <span class="stepper"><button type="button" aria-label="歷練倍率減少" @click="step('xpMult', -0.1, XP_MULT_RANGE)">−</button><b>×{{ r.xpMult }}</b><button type="button" aria-label="歷練倍率增加" @click="step('xpMult', 0.1, XP_MULT_RANGE)">＋</button></span>
      <span class="df">預設 <b>×1</b></span>
    </div>
    <div class="setrow bill" :class="{ chg: chg('billMult') }" data-bill-row data-rule="billMult">
      <span class="nm">每週帳單<Hint>每週帳單的金額乘上這個倍率，和難度無關。四個檔位是快捷：關閉就不用付（×0）、寬鬆 ×0.5、標準 ×1、嚴苛 ×1.5；倍率還可以細調（×0～2）。</Hint></span>
      <span class="segs"><button v-for="p in BILL_PRESETS" :key="p" type="button" :class="{ on: presetOf(r.billMult) === p }" :aria-pressed="presetOf(r.billMult) === p" :data-bill-preset="p" @click="set({ billMult: PRESET_MULT[p] })">{{ p }}</button></span>
      <span class="stepper"><button type="button" aria-label="帳單倍率減少" @click="step('billMult', -0.1, BILL_MULT_RANGE)">−</button><b>×{{ r.billMult }}</b><button type="button" aria-label="帳單倍率增加" @click="step('billMult', 0.1, BILL_MULT_RANGE)">＋</button></span>
    </div>
    <p class="setgrp">戰敗<Hint>重來與回退一律可以：任何難度下，戰敗之後都可以重來這場戰鬥，或回到這個階段開始時。這一條不是設定，所以這裡不放開關。</Hint></p>
    <div class="grid2">
    <div class="setrow" :class="{ chg: chg('defeatView') }" data-rule="defeatView">
      <span class="nm">戰敗事件要不要看</span>
      <span class="segs"><button v-for="v in ['一律看', '可以跳過', '不看'] as const" :key="v" type="button" :class="{ on: r.defeatView === v }" :aria-pressed="r.defeatView === v" @click="set({ defeatView: v })">{{ v }}</button></span>
      <span class="df">預設 <b>一律看</b></span>
    </div>
    <div class="setrow" :class="{ chg: chg('defeatTakeGear') }">
      <span class="nm">戰敗拿走義體與裝備</span>
      <button type="button" class="switch" role="switch" aria-label="戰敗拿走義體與裝備" :aria-checked="r.defeatTakeGear" :class="{ on: r.defeatTakeGear }" @click="set({ defeatTakeGear: !r.defeatTakeGear })" />
      <span class="df">預設 <b>開</b></span>
    </div>
    <div class="setrow" :class="{ chg: chg('rosterDeath') }">
      <span class="nm">名冊 NPC 會死（硬派）<Hint>只有打開時，名冊上生成的行者才會死在戰鬥裡。主角與固定的人在任何設定下都不會。</Hint></span>
      <button type="button" class="switch" role="switch" aria-label="名冊 NPC 會死" :aria-checked="r.rosterDeath" :class="{ on: r.rosterDeath }" @click="set({ rosterDeath: !r.rosterDeath })" />
      <span class="df">預設 <b>關</b></span>
    </div>
    </div>
    </fieldset>
    <template v-if="!compact">
      <p class="setgrp">其他</p>
      <div class="grid2">
      <div class="setrow" :class="{ chg: chg('fastTravel'), off: !!lock }">
        <span class="nm">快速移動<Hint>城市地圖上叫計程車或開自己的車直接過去。關掉時一律用走的或在車站搭車。</Hint></span>
        <button type="button" class="switch" role="switch" aria-label="快速移動" :aria-checked="r.fastTravel" :class="{ on: r.fastTravel }" :disabled="!!lock" @click="set({ fastTravel: !r.fastTravel })" />
        <span class="df">預設 <b>開</b></span>
      </div>
      <div class="setrow" :class="{ chg: !st.isDefault('sceneMode') }" data-scene-mode>
        <span class="nm">成人場景的操作<Hint>精簡版：用技能與道具時由系統挑部位、換體位後自動接回，畫面只顯示持續效果的條數與大概數值。完整版：自己選每一條連接的部位。兩種的規則與數值完全一樣；下一場開始時生效。</Hint></span>
        <span class="segs"><button v-for="[v, n] in ([['simple', '精簡'], ['full', '完整']] as const)" :key="v" type="button" :class="{ on: s.sceneMode === v }" :data-scene-mode-set="v" @click="s.sceneMode = v">{{ n }}</button></span>
        <span class="df">預設 <b>精簡</b></span>
      </div>
      </div>
    </template>
  </div>
</template>

<style scoped>
/* 不能改的時候整組灰掉（fieldset 的 disabled 讓裡面的按鈕都不能按） */
.lockable { border: 0; margin: 0; padding: 0; min-width: 0; }
.lockable:disabled .setrow, .lockable:disabled .diffs, .lockable:disabled .go { opacity: .5; }
.lockable:disabled button { cursor: not-allowed; }
/* 每週帳單這一列：名字、四個檔位、倍率加減鈕放不下一行時換行，不能超出卡片（0ap U10） */
.setrow.bill { display: flex; flex-wrap: wrap; align-items: center; gap: var(--space-3) var(--space-4); overflow: hidden; }
.setrow.bill > .nm { flex: 1 1 140px; }
.setrow.bill > .segs { flex: 0 1 auto; flex-wrap: wrap; min-width: 0; }
.setrow.bill > .stepper { flex: none; }
.diffs { display: grid; grid-template-columns: repeat(6, minmax(0, 1fr)); gap: var(--space-3); }
.dcard { padding: var(--space-4) var(--space-3); background: var(--bg-2); border: 0; color: var(--ink); font-weight: 800; cursor: pointer; }
.dcard.on { background: var(--bg-3); box-shadow: inset 0 0 0 2px var(--a); }
@media (max-width: 720px) { .diffs { grid-template-columns: repeat(3, minmax(0, 1fr)); } }
</style>
