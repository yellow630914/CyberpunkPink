<script setup lang="ts">
import { computed } from 'vue'
import { chainLabel } from '@engine/src'
import { useEngine } from '../../stores/engine'
import { useSettings, type Settings } from '../../stores/settings'
import { useWorkshop } from '../../stores/workshop'
import { stepsOf, type ChainStep } from '../../lib/chainView'
import ChainFlow from '../ChainFlow.vue'
import Hint from '../Hint.vue'

/**
 * 任務鏈分頁（PROMPTS 2.4）：引擎登記的每一條鏈顯示成流程圖，每一步用到哪個任務；點 AI 步驟跳到那個任務的頁。
 * 選用步驟的開關是設定的同一組值（和設定共用），這一頁照舊列出。
 */
const eng = useEngine()
const ws = useWorkshop()
const st = useSettings()
const s = st.s
const templates = computed(() => eng.prompts.chains())
const current = computed(() => templates.value.find((t) => t.chain === ws.chainId) ?? templates.value[0])
const steps = computed(() => (current.value ? stepsOf(current.value, (task) => ws.label(task).name) : []))
const uses = computed(() => (current.value ? eng.prompts.chainUses(current.value.chain) : { actions: [], kinds: [], any: false, takes: null }))
const TAKES = { draft: '功能算好的結果', action: '玩家的行動', none: '引擎自己叫的' } as const
function pick(x: ChainStep): void {
  if (x.task) ws.selectTask(x.task)
}
const KIND = { code: '程式', ai: 'AI', wait: '等玩家', apply: '套用' } as const

type BoolKey = { [K in keyof Settings]: Settings[K] extends boolean ? K : never }[keyof Settings]
const CHAIN_TOGGLES: Array<{ k: BoolKey; name: string; inSettings: boolean; soon?: boolean }> = [
  { k: 'useAi', name: '使用 AI（總開關）', inSettings: true }, { k: 'judgeFree', name: '判定：自由行動', inSettings: true }, { k: 'judgeShift', name: '判定：打工的一班', inSettings: true, soon: true },
  { k: 'judgeEvent', name: '判定：事件的「我要做別的」', inSettings: true }, { k: 'narrate', name: '敘事', inSettings: true }, { k: 'tradeProse', name: '交易要不要寫正文', inSettings: false },
  { k: 'polish', name: '潤色（一次開關全部）', inSettings: true }, { k: 'clampRequested', name: '玩家要求的結果也夾值', inSettings: true }, { k: 'agentMode', name: 'Agent 模式', inSettings: true }, { k: 'onlyQuery', name: '只開查詢', inSettings: false },
]
const RECORD_NAMES: Record<string, string> = { sexRecord: '記下性經歷', todayGoods: '今天的貨', newPeople: '新的人的細節', npcNews: 'NPC 的近況', streamGoal: '直播目標的說法', danmaku: '彈幕', footageTitle: '素材的標題' }
const HOOK_NAMES: Record<string, string> = { agent_hook: '寫完正文之後', agent_event: '走進一個街區', agent_night: '長休醒來', agent_commission: '接委託時', agent_flavor: '進店與見到新的人' }
function stepLimit(k: 'event' | 'hook' | 'other', d: number): void {
  const v = s.hookLimits[k] + d
  if (v < 0 || v > 20) return
  s.hookLimits[k] = v
}
</script>

<template>
  <div data-chains>
    <h3>任務鏈・總覽<Hint>鏈的清單與每一步都是引擎登記的：步驟照依賴排，程式、AI、套用三種顏色。調整只能錦上添花（開關選用的步驟）；主幹不能拿掉。</Hint></h3>
    <p class="setgrp">引擎登記的鏈（{{ templates.length }} 條）<Hint>這一頁只列引擎已經登記的鏈；其餘還沒做的鏈（AI_TASKS 第 3 節）做好之後自動出現在這裡。</Hint></p>
    <div class="chips"><button v-for="t in templates" :key="t.chain" type="button" class="tag chainbtn" :class="{ hot: current?.chain === t.chain }" :data-chain="t.chain" @click="ws.chainId = t.chain">{{ chainLabel(t) }}</button></div>
    <template v-if="current">
      <p class="note mt">{{ chainLabel(current) }} <span class="mono">{{ current.chain }}</span>・{{ current.steps.length }} 步{{ current.hooks?.length ? `・Agent 掛點：${current.hooks.join('、')}` : '' }}</p>
      <p class="note" data-uses>
        <template v-if="uses.any">用在哪：{{ current.chain === 'free_action' ? '沒有寫鏈的行動' : '沒有登記路由的報告' }}，沒有指定的都走這一條。</template>
        <template v-else-if="uses.actions.length || uses.kinds.length">
          用在哪：<span v-if="uses.actions.length" data-uses-actions>報告 <span class="mono">{{ uses.actions.join('、') }}</span></span><span v-if="uses.actions.length && uses.kinds.length">；</span><span v-if="uses.kinds.length" data-uses-kinds>行動 {{ uses.kinds.map((k) => k.name).join('、') }}</span>
        </template>
        <template v-else>用在哪：現在沒有功能用它。</template>
        <span data-takes>・輸入：{{ TAKES[uses.takes ?? 'none'] }}</span>
      </p>
      <div class="cflow"><ChainFlow :steps="steps" @pick="pick" /></div>
      <ol class="clist" data-steps>
        <li v-for="(x, i) in steps" :key="i" :class="x.kind"><b>{{ x.n }}</b>
          <small>{{ KIND[x.kind] }}{{ x.task ? `・${x.task}` : '' }}{{ x.deps.length ? `・接在 ${x.deps.join('、')} 之後` : '' }}{{ x.note ? `・${x.note}` : '' }}</small>
          <button v-if="x.task" type="button" class="btn sm" :data-to-task="x.task" @click="pick(x)">到「{{ ws.label(x.task).name }}」的頁</button></li>
      </ol>
    </template>
    <p v-else class="empty-note">引擎還沒有登記任務鏈。</p>

    <p class="setgrp">開關<Hint>和設定共用同一組值：這裡改的就是設定裡的那一格。「關掉」的意思是那一步改由程式照規則結算。</Hint></p>
    <div class="grid2" style="--col-min: 300px">
      <div v-for="r in CHAIN_TOGGLES" :key="r.k" class="setrow" :class="{ chg: !st.isDefault(r.k), off: r.k !== 'useAi' && !s.useAi }">
        <span class="nm">{{ r.name }}</span>
        <span v-if="r.soon" class="df" data-soon>尚未提供</span>
        <button v-else type="button" class="switch" role="switch" :aria-label="r.name" :aria-checked="s[r.k]" :class="{ on: s[r.k] }" @click="s[r.k] = !s[r.k]" />
        <span class="df">{{ r.inSettings ? '設定裡也有' : '只在工坊' }}</span>
      </div>
      <div class="setrow"><span class="nm">戰鬥正文</span><span class="segs"><button v-for="v in ['結束時整場寫一次', '每回合一小段'] as const" :key="v" type="button" :class="{ on: s.combatProse === v }" @click="s.combatProse = v">{{ v }}</button></span><span class="df">只在工坊</span></div>
    </div>
    <p class="setgrp">用 AI 還是照規則</p>
    <div class="grid2" style="--col-min: 300px"><div v-for="(v, k) in s.aiRecord" :key="k" class="setrow"><span class="nm">{{ RECORD_NAMES[k] ?? k }}</span><button type="button" class="switch" role="switch" :aria-label="RECORD_NAMES[k] ?? k" :aria-checked="v" :class="{ on: v }" @click="s.aiRecord[k] = !v" /><span class="df">{{ v ? '用 AI' : '照規則' }}</span></div></div>
    <p class="setgrp">Agent 掛點<Hint>五種掛點各自的開關與每天的件數上限。設定裡的三格（提出事件、鉤子、其他）是同一組值。</Hint></p>
    <div v-for="(v, k) in s.hooks" :key="k" class="setrow" :class="{ off: !s.agentMode }"><span class="nm">{{ HOOK_NAMES[k] ?? k }}</span><button type="button" class="switch" role="switch" :aria-label="HOOK_NAMES[k] ?? k" :aria-checked="v" :class="{ on: v }" @click="s.hooks[k] = !v" /><span class="df mono">{{ k }}</span></div>
    <div v-for="[k, n] in ([['event', '提出事件'], ['hook', '鉤子'], ['other', '其他']] as const)" :key="k" class="setrow"><span class="nm">每天的上限・{{ n }}</span><span class="stepper"><button type="button" :aria-label="`${n}減一`" @click="stepLimit(k, -1)">−</button><b>{{ s.hookLimits[k] }}</b><button type="button" :aria-label="`${n}加一`" @click="stepLimit(k, 1)">＋</button></span></div>
  </div>
</template>
