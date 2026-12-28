<script setup lang="ts">
import { computed, ref } from 'vue'
import type { SceneView, StartSummary } from '@engine/src/features/scene'
import DirectionField from './DirectionField.vue'
import Dialog from '../Dialog.vue'
import LiveGo from '../live/LiveGo.vue'
import ThinkSections from '../ThinkSections.vue'
import type { BeforeScene } from '../../lib/scene/sceneBefore'

/**
 * 成人場景開始前的確認框（scene_gate，LEWD_SYSTEM 3.1 節；UI 第 10 節）：誰、性質、身分、目的、會碰到的標籤、是不是單人、在哪一層、不展開的別的圈——
 * 全是引擎 startProblems 給的摘要（summary），這裡不判斷第幾步、不推論任何事。進入或略過；略過旁邊一格選填的「想怎麼發生」，原樣交給略過的那一步。
 * 所有參與者都是成年人。略過的結果（契合與體悟）是引擎直接算的，這裡只說明。
 * 任務點開的這一場可以「先不做」（canCancel；v0.1.7 Q6）：那一步回到還沒做的樣子，Esc 與左上的返回也是它；別的地方開的沒有這顆，照舊鎖住。
 * summary 問不出來（引擎擋下）時退回場景畫面資料裡有的名字。
 */
const props = defineProps<{ view: SceneView; summary: StartSummary | null; title: string; busy: boolean; aiLive: boolean; before?: BeforeScene | null; canCancel?: boolean }>()
const emit = defineEmits<{ (e: 'enter'): void; (e: 'skip', direction: string): void; (e: 'cancel'): void }>()
const direction = ref('')
const withNames = (): string => (props.summary ? props.summary.with.map((x) => x.name).join('、') : props.view.seats.slice(1).map((x) => x.name).join('、'))
/** 一眼看出：每個人看得出來的那幾樣（最高的軸、標籤、最敏感的部位、身上的部位）；什麼都看不出來的人不列，都沒有就整欄不列（v0.1.7 F26） */
const revealed = computed(() => (props.summary?.reveal ?? []).flatMap((r) => {
  const seen = [r.axis ? `${r.axis.name} ${r.axis.level} 級` : '', r.tag?.name ?? '', r.sensitive ? `最敏感的是${r.sensitive.name}` : '', r.parts?.length ? r.parts.map((x) => x.name).join('、') : ''].filter(Boolean)
  return seen.length > 0 ? [`${r.name}：${seen.join('，')}`] : []
}))
const circleText = (c: Array<{ name: string }>): string => c.map((x) => x.name).join('、')
</script>

<template>
  <Dialog :entry-id="0" :title="title" label="成人場景的確認" size="md" :locked="!canCancel || busy" no-backdrop-close silent data-gate @close="emit('cancel')">
    <div class="box">
      <div v-if="before" class="before" data-gate-before>
        <p class="b-sum" data-gate-before-summary>{{ before.summary }}</p>
        <p class="b-roll mono" data-gate-before-roll>{{ before.roll }}　<b :class="{ fail: before.fail }">{{ before.grade }}</b><small>（{{ before.margin }}）</small><span v-if="before.rerolls" class="rr" data-gate-before-rerolls>　重擲 ×{{ before.rerolls }}</span></p>
        <details v-if="before.thinking" class="b-think" data-gate-before-thinking>
          <summary>判定的思考</summary>
          <ThinkSections :text="before.thinking" />
        </details>
      </div>
      <p>接下來可能是一場成人場景。你可以自己操作，或略過，讓這一段寫成敘事並自動結算。所有參與者都是成年人。</p>
      <div v-if="summary?.kind === 'solo' || view.kind === 'solo'" class="kv"><span>這一場</span><b data-gate-who>獨自一人<template v-if="summary?.audience !== undefined">（{{ summary.audience ? '有人在看' : '沒有人在看' }}）</template></b></div>
      <div v-else class="kv"><span>和誰</span><b data-gate-who>{{ withNames() }}</b></div>
      <div v-if="summary?.circles?.length" class="kv" data-gate-circles><span>旁邊的圈</span><b>{{ summary.circles.map(circleText).join('；') }}</b></div>
      <div v-if="summary?.layer === 'net' || view.layer === 'net'" class="kv" data-gate-layer><span>在哪一層</span><b>內海<template v-if="summary?.dream">（夢）</template></b></div>
      <div v-if="view.place" class="kv"><span>在哪裡</span><b>{{ view.place }}</b></div>
      <div class="kv"><span>性質</span><b data-gate-nature>{{ summary?.nature_name ?? view.nature_name }}<template v-if="(summary?.role ?? view.role) !== 'none'">（{{ summary?.role_name ?? view.role_name }}）</template></b></div>
      <div class="kv"><span>目的</span><b data-gate-goal>{{ (summary?.goal ?? view.goal)?.name ?? '沒有' }}</b></div>
      <div v-if="summary?.goal_source" class="kv" data-gate-goal-source><span>目的的來源</span><b>{{ summary.goal_source }}</b></div>
      <div v-if="summary?.tags.length" class="kv" data-gate-tags><span>會碰到</span><b class="chips"><span v-for="t in summary.tags" :key="t.id" class="tag">{{ t.name }}</span></b></div>
      <div v-if="summary?.filters.length" class="kv" data-gate-filters><span>內容篩選</span><b class="chips"><span v-for="f in summary.filters" :key="f.tag" class="tag">{{ f.name }}</span></b></div>
      <div v-if="revealed.length" class="kv" data-gate-reveal><span>一眼看出</span><b>{{ revealed.join('；') }}</b></div>
      <div class="kv"><span>略過時</span><b>不操作：照雙方的數值直接算出契合，體悟打折，這一段寫成敘事</b></div>
      <DirectionField v-model="direction" :live="aiLive" />
    </div>
    <template #footer>
      <LiveGo />
      <button v-if="canCancel" type="button" class="btn sm" data-sfx="cancel" data-cancel :class="{ 'is-unavailable': busy }" @click="!busy && emit('cancel')">先不做</button>
      <button type="button" class="btn sm" data-skip :class="{ 'is-unavailable': busy }" @click="emit('skip', direction)">略過</button>
      <button data-sfx="confirm" type="button" class="btn sm pri" data-enter @click="emit('enter')">進入場景</button>
    </template>
  </Dialog>
</template>

<style scoped>
.box { display: grid; gap: var(--space-2); }
.before { border-left: 3px solid var(--a); padding-left: var(--space-3); display: grid; gap: var(--space-1); }
.before p { margin: 0; color: var(--ink); }
.b-think summary { cursor: pointer; font-size: var(--fs-sm); font-weight: 800; color: var(--ink-3); }
.b-roll { font-size: var(--fs-sm); overflow-wrap: anywhere; }
.b-roll .fail { color: var(--danger); }
.b-roll small { color: var(--ink-3); }
p { margin: var(--space-2) 0; color: var(--ink-2); line-height: 1.7; }
.chips { display: inline-flex; gap: var(--space-3); flex-wrap: wrap; }
</style>
