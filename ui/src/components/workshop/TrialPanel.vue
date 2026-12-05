<script setup lang="ts">
import { computed, watch } from 'vue'
import { taskIdOf } from '@engine/src'
import type { TrialSource } from '@engine/src'
import { useWorkshop } from '../../stores/workshop'
import { useEngine } from '../../stores/engine'
import { fmtMs, fmtNum, kindText, showValue, TRIAL_STATUS } from '../../lib/workshopFormat'
import ReasonButton from '../ReasonButton.vue'
import Hint from '../Hint.vue'

/**
 * 試跑（PROMPTS 2.8）：選最近五樓的輸入或樣本，用「編輯中」的提示詞組跑一次；看請求、回答、檢查、和原本那次的差別。可以取消。
 * 試跑怎麼跑、檢查、差別都是引擎 studio/prompts 的；這裡只選輸入、按鈕、列結果。不改遊戲狀態、不存檔、不進任務鏈。
 */
const props = defineProps<{ tkey: string }>()
const ws = useWorkshop()
const eng = useEngine()
const task = computed(() => taskIdOf(props.tkey))
const sources = computed<TrialSource[]>(() => ws.trialSourceList(task.value))
const picked = computed(() => sources.value.find((s) => s.key === ws.trialPick) ?? sources.value[0] ?? null)
const st = computed(() => ws.trialState)
const result = computed(() => (st.value.task === task.value ? st.value.result : null))
const running = computed(() => st.value.running)
watch(() => props.tkey, () => ws.clearTrial())
const noAi = computed(() => !eng.ai.enabled())
const why = computed(() => (picked.value ? (running.value ? '試跑正在進行。' : null) : '沒有可以重跑的輸入：做一次有這個任務的行動，或這個任務沒有樣本。'))
const tone = computed(() => TRIAL_STATUS[result.value?.status ?? 'done']!)
async function go(): Promise<void> { if (picked.value) await ws.runTrialNow(picked.value) }
</script>

<template>
  <div data-trial-panel>
    <p class="setgrp">試跑<Hint title="試跑">用現在編輯中的提示詞組（不必先存下來）重跑這個任務一次。結果照樣經過驗證與夾值，但不套用、不進存檔、不進任務鏈；用量另外標「試跑」。{{ noAi ? '' : '' }}</Hint></p>
    <p v-if="noAi" class="note" data-trial-noai>AI 現在是關著的：試跑會直接走程式的退路，不會送請求。到設定的 AI 分頁打開。</p>
    <p v-if="sources.length === 0" class="empty-note" data-trial-empty>最近五樓還沒有這個任務跑過的紀錄。這個任務還沒有樣本情境。</p>
    <div v-else class="trial-pick">
      <label class="fld"><span>輸入</span>
        <select class="inp" :value="picked?.key" aria-label="試跑的輸入" data-trial-source @change="ws.trialPick = ($event.target as HTMLSelectElement).value">
          <option v-for="s in sources" :key="s.key" :value="s.key">{{ s.label }}{{ s.adult ? '（成人）' : '' }}</option>
        </select>
      </label>
      <div class="go left">
        <ReasonButton free sm pri :reason="why" @go="go"><span data-trial-run>{{ running ? '試跑中…' : '試跑' }}</span></ReasonButton>
        <button v-if="running" type="button" class="btn sm" data-trial-cancel @click="ws.cancelTrial()">取消</button>
      </div>
    </div>

    <div v-if="result" class="trial-res" data-trial-result :data-status="result.status">
      <div class="chips">
        <span class="tag" :class="{ warn: tone.tone === 'warn' || tone.tone === 'bad', hot: tone.tone === 'ok' }" data-trial-status>{{ tone.name }}</span>
        <span class="tag">{{ result.source.label }}</span>
        <span v-if="result.check.ms" class="tag">{{ fmtMs(result.check.ms) }}</span>
        <span v-if="result.check.attempts.length" class="tag">嘗試 {{ result.check.attempts.length }} 次</span>
        <span v-if="result.check.usedFallback" class="tag warn">用了退路</span>
      </div>
      <p v-if="result.status === 'invalid' || result.status === 'cancelled'" class="note" data-trial-note>{{ result.check.error?.message }}</p>

      <details v-if="result.request" class="blk" open data-trial-request>
        <summary>這一次送的請求<small>{{ result.request.target }}・{{ result.request.adult ? '成人路由・' : '' }}共 {{ fmtNum(result.request.chars.total) }} 字（system {{ fmtNum(result.request.chars.system) }}、user {{ fmtNum(result.request.chars.user) }}）</small></summary>
        <details class="sub"><summary>user</summary><pre class="ptext" data-trial-user>{{ result.request.user }}</pre></details>
        <details class="sub"><summary>system・{{ result.request.rows.filter((r) => r.where === 'system').length }} 塊</summary>
          <div v-for="r in result.request.rows.filter((x) => x.where === 'system')" :key="r.index" class="rrow"><b class="mono">{{ r.id }}</b><small>{{ r.sourceLabel }}・{{ fmtNum(r.chars) }} 字{{ r.cache ? `・快取斷點 ${r.cacheNo}` : '' }}</small></div>
        </details>
      </details>

      <details v-if="result.status !== 'invalid'" class="blk" open data-trial-answer>
        <summary>回答<small>{{ result.answer.served ?? result.answer.model ?? '' }}</small></summary>
        <p v-if="result.answer.raw === ''" class="empty-note">沒有回應。</p>
        <pre v-else class="ptext" data-trial-raw>{{ result.answer.raw }}</pre>
        <template v-if="result.answer.value !== undefined">
          <p class="lab">驗證、夾值之後的結果</p>
          <pre class="ptext" data-trial-value>{{ showValue(result.answer.value) }}</pre>
        </template>
      </details>

      <details v-if="result.status !== 'invalid'" class="blk" open data-trial-check>
        <summary>檢查<small>{{ result.check.ok ? '驗證通過' : '沒有通過' }}</small></summary>
        <p v-if="result.check.error" class="bad" data-trial-error>{{ kindText(result.check.error.kind) }}：{{ result.check.error.message }}</p>
        <p v-if="result.check.clamps.length" class="lab">夾過的值（{{ result.check.clamps.length }}）</p>
        <div v-for="(c, i) in result.check.clamps" :key="i" class="rrow" data-trial-clamp><b class="mono">{{ c.path }}</b><small>{{ showValue(c.from) }} → {{ showValue(c.to) }}</small></div>
        <p v-if="result.check.marks.length" class="lab">記號：{{ result.check.marks.join('、') }}</p>
        <div v-for="a in result.check.attempts" :key="a.n" class="rrow" data-trial-attempt>
          <b>第 {{ a.n }} 次</b>
          <small>{{ a.served ?? a.model }}{{ a.fallbackModel ? '（備用）' : '' }}・{{ fmtMs(a.ms) }}{{ a.usage ? `・輸入 ${fmtNum(a.usage.input ?? 0)}／輸出 ${fmtNum(a.usage.output ?? 0)}` : '' }}{{ a.error ? `・${kindText(a.error.kind)}` : '' }}</small>
        </div>
      </details>

      <details v-if="result.diff" class="blk" open data-trial-diff>
        <summary>和原本那次的差別<small>{{ result.diff.identical ? '一樣' : '不一樣' }}</small></summary>
        <p v-if="result.diff.statusChanged" class="note">狀態：{{ result.diff.statusChanged.from }} → {{ result.diff.statusChanged.to }}</p>
        <p v-if="result.diff.promptChanged" class="note" data-trial-prompt-changed>送出的 user 那一則不一樣：提示詞或世界書改過了。</p>
        <p v-if="result.diff.clampsChanged" class="note">夾值的記號不一樣。</p>
        <div v-if="result.diff.text.length" class="difftext" data-trial-difftext><div v-for="(l, i) in result.diff.text" :key="i" class="dl" :class="l.op"><i>{{ l.op === 'add' ? '+' : l.op === 'del' ? '−' : ' ' }}</i><span>{{ l.text }}</span></div></div>
        <template v-else>
          <div v-for="c in result.diff.value" :key="c.path" class="rrow" data-trial-field><b class="mono">{{ c.path || '（整筆）' }}</b><small>{{ c.op === 'added' ? '新增' : c.op === 'removed' ? '拿掉' : '改了' }}：{{ showValue(c.before) }} → {{ showValue(c.after) }}</small></div>
        </template>
        <p v-if="result.diff.identical" class="empty-note">結果、狀態與夾值都和原本那次一樣。</p>
      </details>
      <p v-else-if="result.status !== 'invalid' && result.status !== 'cancelled'" class="empty-note" data-trial-nodiff>沒有原本那次可以比（樣本，或那一次已經清掉了）。</p>
    </div>
  </div>
</template>

<style scoped>
.trial-pick { display: grid; gap: var(--space-3); }
.trial-res { display: grid; gap: var(--space-3); margin-top: var(--space-4); }
.blk { background: var(--bg-1); padding: var(--space-3); min-width: 0; }
.blk > summary { cursor: pointer; font-weight: 800; font-size: var(--fs-ui); display: flex; gap: var(--space-3); align-items: baseline; flex-wrap: wrap; }
.blk > summary small { color: var(--ink-3); font-size: var(--fs-fine); font-weight: 500; overflow-wrap: anywhere; }
.sub { margin-top: var(--space-2); }
.sub > summary { cursor: pointer; font-size: var(--fs-sm); color: var(--ink-2); font-weight: 800; }
.lab { margin: var(--space-3) 0 var(--space-2); font-size: var(--fs-fine); font-weight: 800; color: var(--ink-3); }
.rrow { display: flex; gap: var(--space-4); align-items: baseline; flex-wrap: wrap; padding: var(--space-2) var(--space-3); background: var(--bg-2); margin-top: var(--space-2); font-size: var(--fs-sm); min-width: 0; }
.rrow small { color: var(--ink-3); font-size: var(--fs-fine); overflow-wrap: anywhere; min-width: 0; }
.mono { font-family: var(--mono); }
.bad { color: var(--warn); font-size: var(--fs-sm); margin: var(--space-2) 0; }
.difftext { background: var(--bg-term); padding: var(--space-3); font: 500 var(--fs-fine)/1.55 var(--mono); max-height: 320px; overflow: auto; }
.dl { display: grid; grid-template-columns: 1.4em minmax(0, 1fr); white-space: pre-wrap; overflow-wrap: anywhere; }
.dl.add { background: color-mix(in srgb, var(--ok) 18%, transparent); }
.dl.del { background: color-mix(in srgb, var(--danger) 18%, transparent); }
.dl i { font-style: normal; color: var(--ink-3); }
</style>
