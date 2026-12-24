<script setup lang="ts">
import { computed, ref } from 'vue'
import type { ActionOption, ChoiceOption, Preview, SceneInput, SceneOptions } from '@engine/src/features/scene'
import { previewLines, reasonText } from '../../lib/scene/sceneView'
import Hint from '../Hint.vue'
import { nameWithAlias, toyUses } from '../../lib/toyView'
import { useEngine } from '../../stores/engine'
import { useUi } from '../../stores/ui'

/**
 * 成人場景的行動列（UI.md 第 10 節）：行動點、九種行動、結束回合。做不到的灰掉，原因是引擎的（title 與點下去的提示）。
 * 技能、道具、切換體位點開是清單，每一項各自的花費、原因與預覽也是引擎的；說話開文字框。
 * 多人：這一圈有兩個以上的人時多一排「對象」（自動＝引擎挑；點一個名字就指定他）；換圈、叫人過來也是這裡的行動，選項照引擎列的圈與人。
 * 單人：行動是引擎給的那一組（加快、放慢、克制、技能、說話、道具、換姿勢、停下），沒有主導與迎合。
 * 判定中（M7-live-text-ui-2）整排灰掉，點了說引擎的那一句（store 的 judgeWhy）。
 * 觸控長按一招只看它的預估（和點了之後那一格同一個），放開不執行；做不到的長按照舊是原因，「停下」照舊一點就停。
 * 這裡不判斷能不能做、不算數字：選好了就把輸入交給畫面（畫面決定要不要先選部位）。
 */
const props = defineProps<{
  opts: SceneOptions; playing: boolean; theirName: string; selected: string
  /** 指定的行動對象（角色的 id）；null 是讓引擎挑 */
  target?: string | null
  /** 指定對象之後，選中的行動的預覽（引擎的 sceneView(selected)）；沒給就用 opts 裡的 */
  focus?: { preview: Preview; blocks: string[] } | null
  /** 一開始就展開的清單（測試與深連結用；平常是點了才開） */
  initial?: 'skill' | 'item' | 'switch' | 'talk'
}>()
const emit = defineEmits<{ (e: 'choose', input: SceneInput): void; (e: 'react', input: SceneInput): void; (e: 'select', id: string): void; (e: 'end-turn'): void; (e: 'stop'): void; (e: 'target', id: string | null): void }>()
const ui = useUi()
const eng = useEngine()
/** 在播一步的動畫，或判定中 */
const locked = computed(() => props.playing || !!eng.judgeWhy)
/** 這一下要不要擋：判定中說原因，動畫中靜靜地擋 */
function guard(): boolean { if (eng.judgeWhy) { ui.toast(eng.judgeWhy, 'warn'); return true } return props.playing }
const open = ref<'' | 'skill' | 'item' | 'switch' | 'talk' | 'move_circle' | 'call' | 'once' | 'unstate'>(props.initial ?? '')
const talkText = ref('')

const GROUPS = ['skill', 'item', 'switch', 'move_circle', 'call', 'once', 'unstate'] as const
const isGroup = (id: string): id is (typeof GROUPS)[number] => (GROUPS as readonly string[]).includes(id)
/** 換檔在畫面上方的「同步」按鈕，行動列不重複放 */
const shown = computed(() => props.opts.actions.filter((a) => a.id !== 'gear'))
const yours = computed(() => props.opts.turn === 'pc')

function why(blocks: readonly string[]): void { ui.toast(reasonText(blocks), 'warn') }

function press(a: ActionOption): void {
  // 「停下」永遠可按（0bj）：等 AI 時也能按，按下去丟掉還在等的那一步、照規則收尾；平常的原因照引擎的
  if (a.id === 'stop') {
    emit('select', a.id)
    if (!locked.value && a.blocks.length > 0) { open.value = ''; why(a.blocks); return }
    open.value = ''
    emit('stop')
    return
  }
  if (guard()) return
  emit('select', a.id)
  if (a.blocks.length > 0) { open.value = ''; why(a.blocks); return }
  if (isGroup(a.id) || a.id === 'talk') { open.value = open.value === a.id ? '' : (a.id as typeof open.value); return }
  open.value = ''
  emit('choose', { kind: a.id } as SceneInput)
}
function pickChoice(_a: ActionOption, c: ChoiceOption): void {
  if (guard()) return
  if (c.blocks.length > 0) { why(c.blocks); return }
  open.value = ''
  emit('choose', c.input)
}
/** 反應技能的開關（引擎的 SceneOptions.reactions）：不花行動點、不算行動，點一下就切換；留著選單開著，方便一次調整幾個 */
function flip(r: NonNullable<SceneOptions['reactions']>[number]): void {
  if (guard()) return
  if (r.blocks.length > 0) { why(r.blocks); return }
  emit('react', r.input)
}
const reactions = computed(() => props.opts.reactions ?? [])
function pressInserted(o: SceneOptions['inserted'][number]): void {
  if (guard()) return
  if (o.blocks.length > 0) { why(o.blocks); return }
  open.value = ''
  emit('choose', o.input)
}
function say(): void {
  if (guard()) return
  const talk = props.opts.actions.find((a) => a.id === 'talk')
  if (talk && talk.blocks.length > 0) { why(talk.blocks); return }
  const text = talkText.value.trim()
  open.value = ''
  talkText.value = ''
  emit('choose', text ? { kind: 'talk', text } : { kind: 'talk' })
}
/** 基本接觸（SC-contact）：照引擎的順序；做不到的灰掉並說原因，做得到就直接送出（完整版由畫面接手選部位） */
function pressBasic(c: ChoiceOption): void {
  if (guard()) return
  emit('select', c.id)
  if (c.blocks.length > 0) { open.value = ''; why(c.blocks); return }
  open.value = ''
  emit('choose', c.input)
}
const group = computed(() => props.opts.actions.find((a) => a.id === open.value && isGroup(a.id)) ?? null)
const current = computed<{ name: string; blocks: string[]; preview: Preview | null } | null>(() => props.opts.actions.find((a) => a.id === props.selected) ?? props.opts.basics.find((b) => b.id === props.selected) ?? null)
const lines = computed(() => previewLines(props.focus?.preview ?? current.value?.preview, props.theirName))
const endWhy = computed(() => props.opts.end_turn.blocks)
function endTurn(): void { if (guard()) return; if (endWhy.value.length > 0) why(endWhy.value); else emit('end-turn') }
/** 鍵盤的 1～9 與空白鍵 */
function pressId(id: string): void { const a = shown.value.find((x) => x.id === id); if (a) press(a) }
defineExpose({ press: pressId, endTurn })
/** 道具清單上的名字：晚安（眼罩）——名字很詩意，旁邊寫出它是什麼（0ik ⑥） */
const itemLabel = (c: ChoiceOption): string => nameWithAlias(c.name, eng.gear.look.item(c.id))
/** 一份可以用幾次的道具：還剩幾次（引擎記的用過次數）；一次就沒的、不是消耗品的不寫 */
function usesOf(c: ChoiceOption): string {
  const u = toyUses(eng.gear.look.item(c.id), eng.state.counters)
  return u && u.total > 1 ? `剩 ${u.left}／${u.total} 次` : ''
}
/** 清單是空的時說原因：引擎給了原因就照寫；判定中是在等寫完；其他是這一步沒有東西可選（0ik ⑥：用了晚安之後清單空掉卻沒有說明） */
function emptyWhy(g: ActionOption): string {
  if (g.blocks.length > 0) return reasonText(g.blocks)
  if (locked.value) return '這一步還在寫，寫完才能再選。'
  return g.id === 'item' ? '現在沒有可以用的道具。用掉的消耗品會從背包拿掉，一份能用幾次的要用完才會消失。' : '沒有可以用的。'
}
/** 預估在手機上只露兩行，點一下整段展開 */
const pvOpen = ref(false)
const choiceLines = (c: ChoiceOption): string => previewLines(c.preview, props.theirName).join('・')
</script>

<template>
  <section class="panel cut pad acts" data-actions>
    <slot name="wait" />
    <div class="aph">
      <span class="k">行動點</span>
      <span class="ap" :aria-label="`行動點 ${opts.ap.now}／${opts.ap.max}`" data-ap><i v-for="n in opts.ap.max" :key="n" :class="{ on: n <= opts.ap.now }" /></span>
      <span class="k">{{ yours && !locked ? '輪到你' : `輪到${theirName}` }}</span>
      <span class="grow" />
      <button type="button" class="btn sm" :class="{ 'is-unavailable': endWhy.length > 0 || locked }" :aria-disabled="eng.judgeWhy ? 'true' : undefined" :title="eng.judgeWhy ?? (endWhy.length ? reasonText(endWhy) : undefined)" data-end-turn @click="endTurn">結束回合</button>
    </div>
    <div v-if="opts.targets.length > 1 && shown.some((a) => a.targeted)" class="tg" role="group" aria-label="行動的對象" data-targets>
      <span class="k">對象<Hint>選擇主導、迎合、挑逗、技能、道具、說話要作用在誰身上。選「自動」就由遊戲挑選（契合最低、而且接得上的那一個）。</Hint></span>
      <button type="button" class="btn sm" :class="{ pri: !target }" data-target="auto" @click="emit('target', null)">自動</button>
      <button v-for="x in opts.targets" :key="x.id" type="button" class="btn sm" :class="{ pri: target === x.id }" :data-target="x.id" @click="emit('target', x.id)">{{ x.name }}</button>
    </div>
    <div v-if="opts.basics.length" class="abtns basics" role="group" aria-label="基本接觸" data-basics>
      <span class="k">基本<Hint>每個人都會的接觸，不用學。還沒有碰到彼此時，先用這些動作碰到對方，之後才用得出主導與迎合。</Hint></span>
      <button
        v-for="b in opts.basics" :key="b.id" type="button" class="ab"
        :class="{ on: selected === b.id, 'is-unavailable': b.blocks.length > 0 || locked }"
        :aria-disabled="eng.judgeWhy ? 'true' : undefined" :title="eng.judgeWhy ?? (b.blocks.length ? reasonText(b.blocks) : undefined)" :data-basic="b.id" :data-press-hold="eng.judgeWhy || b.blocks.length ? undefined : ''" @presshold="emit('select', b.id)" @click="pressBasic(b)"
      >{{ b.name }}<small>{{ b.ap }} 點</small></button>
    </div>
    <div class="abtns">
      <button
        v-for="(a, i) in shown" :key="a.id" type="button" class="ab"
        :class="{ on: selected === a.id, 'is-unavailable': a.id === 'stop' ? (a.blocks.length > 0 && !locked) : (a.blocks.length > 0 || locked), stop: a.id === 'stop' }"
        :aria-disabled="eng.judgeWhy && a.id !== 'stop' ? 'true' : undefined" :title="a.id === 'stop' ? (locked ? '等 AI 的時候也可以停下：丟掉還在等的那一步，照規則結束。' : a.blocks.length ? reasonText(a.blocks) : undefined) : (eng.judgeWhy ?? (a.blocks.length ? reasonText(a.blocks) : undefined))" :data-act="a.id" :data-press-hold="a.id === 'stop' || eng.judgeWhy || a.blocks.length ? undefined : ''" @presshold="emit('select', a.id)" @click="press(a)"
      ><span class="kn mono by-key">{{ i + 1 }}</span>{{ a.name }}<small>{{ a.id === 'stop' ? '' : a.ap > 0 || !isGroup(a.id) ? `${a.ap} 點` : '▾' }}</small></button>
    </div>
<div v-if="opts.inserted.length" class="ins" data-inserted>
      <span class="k">這一步多出來的選項<Hint>其他功能（例如妖精的吻）在這個時機插進來的選項。每一項所需的行動點，以及做不到的原因，都會顯示在選項上。</Hint></span>
      <button
        v-for="o in opts.inserted" :key="o.id" type="button" class="opt" :class="{ 'is-unavailable': o.blocks.length > 0 || locked }"
        :title="o.blocks.length ? reasonText(o.blocks) : undefined" :data-inserted-id="o.id" @click="pressInserted(o)"
      ><b>{{ o.name }}</b><small>{{ o.ap }} 點<template v-if="o.blocks.length">・{{ reasonText(o.blocks) }}</template></small></button>
    </div>
    <div v-if="group" class="pop" :data-pop="group.id">
      <button
        v-for="c in group.choices" :key="c.id" type="button" class="opt" :class="{ 'is-unavailable': c.blocks.length > 0 }"
        :title="c.blocks.length ? reasonText(c.blocks) : undefined" :data-choice="c.id" @click="pickChoice(group, c)"
      ><b>{{ group.id === 'item' ? itemLabel(c) : c.name }}</b><small>{{ c.ap }} 點{{ choiceLines(c) ? `・${choiceLines(c)}` : '' }}<template v-if="group.id === 'item' && usesOf(c)">・{{ usesOf(c) }}</template></small></button>
      <span v-if="!group.choices?.length && !(group.id === 'skill' && reactions.length)" class="t-fine" data-pop-empty>{{ emptyWhy(group) }}</span>
      <template v-if="group.id === 'skill' && reactions.length">
        <span class="k rk">反應（時機到了自動用上）<Hint>反應技能不用主動施展：時機一到就會自動使用，會花行動點，也有次數限制。關掉的反應，時機到了也不會自動使用。切換開關不花行動點。</Hint></span>
        <button
          v-for="r in reactions" :key="r.id" type="button" class="opt rx" :class="{ off: !r.on, 'is-unavailable': r.blocks.length > 0 }" role="switch" :aria-checked="r.on"
          :title="r.blocks.length ? reasonText(r.blocks) : undefined" :data-reaction="r.id" @click="flip(r)"
        ><b>{{ r.name }}</b><small>{{ r.at_name }}・{{ r.on ? '自動用：開' : '自動用：關' }}</small></button>
      </template>
    </div>
    <form v-else-if="open === 'talk'" class="pop talk" data-pop="talk" @submit.prevent="say">
      <input v-model="talkText" class="inp" placeholder="想說的話（AI 關著時用骰子判定）" data-talk-input>
      <button class="btn sm pri" type="submit" data-talk-go>說</button>
    </form>
    <div class="pv" :class="{ all: pvOpen }" data-preview @click="pvOpen = !pvOpen">
      <b>{{ current?.name ?? '' }}</b><template v-if="lines.length">：{{ lines.join('・') }}</template><template v-else-if="current && (focus?.blocks ?? current.blocks).length">：{{ reasonText(focus?.blocks ?? current.blocks) }}</template>
    </div>
  </section>
</template>

<style scoped>
.acts { display: grid; gap: var(--space-3); min-width: 0; }
.aph { display: flex; align-items: center; gap: var(--space-3); flex-wrap: wrap; }
.grow { flex: 1; }
.ap { display: flex; gap: var(--space-2); }
.ap i { width: 16px; height: 16px; clip-path: polygon(50% 0, 100% 50%, 50% 100%, 0 50%); background: var(--bg-3); }
.ap i.on { background: var(--ap); }
.abtns { display: grid; grid-template-columns: repeat(auto-fill, minmax(112px, 1fr)); gap: var(--space-3); }
.basics { display: flex; flex-wrap: wrap; align-items: stretch; }
.basics .k { align-self: center; }
.basics .ab { flex: 1 1 96px; min-width: 0; }
.ab { position: relative; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: var(--space-1); min-height: 58px; padding: var(--space-3); background: var(--bg-2); border: 0; font-weight: 900; font-size: var(--fs-md); cursor: pointer; color: var(--ink); }
.ab small { font: 700 var(--fs-fine) var(--mono); color: var(--ink-3); min-height: 1em; }
.ab.on { box-shadow: inset 0 0 0 2px var(--ink-2); }
.ab .kn { position: absolute; left: 6px; top: 4px; font-size: var(--fs-tiny); color: var(--ink-3); }
.ins { display: flex; flex-wrap: wrap; gap: var(--space-3); align-items: center; }
.tg { display: flex; gap: var(--space-2); align-items: center; flex-wrap: wrap; }
.pop { display: flex; flex-wrap: wrap; gap: var(--space-3); }
.rk { flex-basis: 100%; }
.rx { box-shadow: inset 3px 0 0 var(--ram); }
.rx.off { box-shadow: inset 3px 0 0 var(--ink-3); opacity: .7; }
.opt { display: grid; text-align: left; padding: var(--space-3) var(--space-4); background: var(--bg-2); border: 0; cursor: pointer; color: var(--ink); max-width: 100%; }
.opt small { color: var(--ink-3); font-size: var(--fs-fine); overflow-wrap: anywhere; }
.talk .inp { flex: 1; min-width: 0; background: var(--bg-term); color: var(--ink); border: 0; box-shadow: inset 0 0 0 2px var(--line); padding: var(--space-3) var(--space-4); font: 600 var(--fs-md) var(--font); }
.pv { padding: var(--space-3) var(--space-4); background: var(--bg-term); font-size: var(--fs-sm); color: var(--ink-2); min-height: 2.4em; overflow-wrap: anywhere; }
/* 單欄的畫面：「停下」靠在一排的最右邊，左邊至少空一格，不和「切換體位」相鄰 */
@media (--bp-battle-phone) { .ab.stop { grid-column: -3 / -1; justify-self: end; width: calc(50% - var(--space-2)); } }
/* 手機：行動列收矮，讓得出雙方的感載 */
@media (--bp-phone) {
  .acts { padding: var(--space-3); gap: var(--space-2); }
  .aph .btn { min-height: 40px; }
  .abtns { grid-template-columns: repeat(5, minmax(0, 1fr)); gap: var(--space-2); }
  .basics { flex-wrap: nowrap; }
  .basics .k { flex: none; }
  .basics .ab { flex: 1 1 0; }
  .ab { min-height: 42px; padding: var(--space-1); gap: 0; font-size: var(--fs-sm); line-height: 1.25; }
  .ab .kn { display: none; }
  .pv { padding: var(--space-1) var(--space-3); font-size: var(--fs-xs); line-height: 1.4; min-height: 0; display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; overflow: hidden; }
  .pv.all { display: block; }
}
/* 橫放：預估排在行動點右邊，全部的招排成一排 */
@media (--bp-phone-low) {
  .acts { grid-template-columns: max-content minmax(0, 1fr); align-items: center; }
  .acts > * { grid-column: 1 / -1; }
  .acts > .aph { grid-column: 1; order: -2; flex-wrap: nowrap; }
  .acts > .pv { grid-column: 2; order: -1; }
  .acts > .basics { grid-column: 1; }
  .acts > .basics + .abtns { grid-column: 2; }
  .abtns { grid-template-columns: repeat(10, minmax(0, 1fr)); }
  .basics .ab { min-width: 52px; }
}
</style>
