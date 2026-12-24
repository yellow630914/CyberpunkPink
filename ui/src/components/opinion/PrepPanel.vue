<script setup lang="ts">
import { computed } from 'vue'
import Hint from '../Hint.vue'
import { useUi } from '../../stores/ui'
import { useEngine } from '../../stores/engine'
import { spanText } from '../../lib/bodyView'
import { CELLS, CELL_NAME, KIND_NAME, ROW_LABEL, signed, faceTotalLines } from '../../lib/opinionView'
import type { Cell, FaceSetup, FaceStartPreview } from '@engine/src/features/opinion'

/**
 * 開戰前的準備（UI 6.1；三種入口共用）：議題（名字、類型、九格的分數）、對手、誰坐編輯台（隊伍裡選一到兩個）、帶哪些料、
 * 開場會是什麼（副本：每一個拿到的連動換成了什麼）、副本的外包。畫面只選：選了什麼放在 pick 裡，由呼叫的那一頁在「開戰」時交給引擎；
 * 每一件料會變成哪一種牌、和議題的關係、不能進的原因、外包的機率、開場表都是引擎的答案（bringOptions、outsourceChance、faceStartPreview）。
 */
export interface Pick { desk: string[]; bring: string[]; outsource: string | null }
type Prep = ReturnType<ReturnType<typeof useEngine>['opinion']['prep']>
const props = defineProps<{ prep: Prep; pick: Pick; face?: { setup: FaceSetup | null; preview: FaceStartPreview | null } | null }>()
const e = useEngine()
const ui = useUi()

const kindName = (k: string): string => KIND_NAME[k as keyof typeof KIND_NAME] ?? k
const deskList = computed(() => e.opinion.desk())
/** 一場最多帶幾件料：引擎的 bringOptions 每一列都帶（規則表 bring_max）；沒有素材時退回規則表的值 */
const maxBring = computed(() => bringList.value[0]?.max ?? e.opinion.bringMax())
const bringList = computed(() => (props.prep.topic ? e.opinion.bring(props.prep.topic, props.pick.desk.length > 0 ? props.pick.desk : undefined) : []))
const outsourceList = computed(() => (props.face?.setup ? e.opinion.outsourceList(props.face.setup) : []))
/** 開場預覽的對手那邊合計（引擎 faceStartPreview 的 total；沒有加減的不列） */
const totalLines = computed(() => (props.face?.preview ? faceTotalLines(props.face.preview.total, e.opinion.actionName) : []))
/** 整場打完要多久：每回合的分鐘照規則表；委託副本裡時間不走（引擎的 roundMinutes），不寫 */
const wholeTime = computed(() => { const m = props.prep.rounds * e.opinion.rules().round_minutes; return props.face || m <= 0 ? '' : `打完約 ${spanText(m)}` })
const REL: Record<string, string> = { full: '全額', half: '減半', none: '只能當燃料' }

const emit = defineEmits<{ (e: 'update:pick', v: Pick): void }>()
/** 不直接改傳進來的 pick：算出新的交給上一層 */
const set = (patch: Partial<Pick>): void => emit('update:pick', { desk: [...props.pick.desk], bring: [...props.pick.bring], outsource: props.pick.outsource, ...patch })
function toggleDesk(id: string): void {
  if (props.pick.desk.includes(id)) { set({ desk: props.pick.desk.filter((x) => x !== id) }); return }
  const why = e.opinion.seatsBlock([...props.pick.desk, id])
  if (why) { ui.toast(why, 'warn'); return }
  set({ desk: [...props.pick.desk, id] })
}
function toggleBring(ref: string, can: boolean, why: string | null): void {
  if (props.pick.bring.includes(ref)) { set({ bring: props.pick.bring.filter((x) => x !== ref) }); return }
  if (!can) { ui.toast(why ?? '這件料進不了牌庫。', 'warn'); return }
  if (props.pick.bring.length >= maxBring.value) { ui.toast(`一場最多帶 ${maxBring.value} 件料進牌庫。`, 'warn'); return }
  set({ bring: [...props.pick.bring, ref] })
}
const cellScore = (c: Cell): number => props.prep.topic?.scores[c] ?? 0
const cardText = (o: ReturnType<typeof e.opinion.bring>[number]): string => {
  const c = o.card
  if (!c) return ''
  const n = c.kind === 'fuel' ? `聲量 +${c.voice}` : c.kind === 'line' ? `風向 +${c.wind}` : `轉移焦點：丟掉它，雙方聲量各 ${signed(-e.opinion.rules().shift)}`
  return `${kindName(c.kind)}・${c.name}（花 ${c.cost} 點）${n}${c.fake ? '・假料' : ''}`
}
</script>

<template>
  <section class="prep" data-prep>
    <p v-if="prep.block" class="warn-box" data-prep-block>{{ prep.block }}</p>
    <template v-else-if="prep.topic && prep.foe">
      <div class="two">
        <div class="panel cut pad" data-prep-topic>
          <p class="h">議題<Hint title="議題">九格的分數是這一場每一格值多少；結算時，把你佔的格子的分數加起來，與對手的比較。類型決定開場站在哪裡、風向從哪裡開始。</Hint></p>
          <div><b data-topic-name>{{ prep.topic.name }}</b> <span class="tag">{{ prep.topic.kind_name }}</span> <span class="tag">{{ prep.topic.side === 'defend' ? '守' : '攻' }}</span> <span class="tag" data-rounds>{{ prep.rounds }} 回合</span> <span v-if="wholeTime" class="tag" data-whole-time>{{ wholeTime }}</span></div>
          <p v-if="prep.topic.preset" class="t-fine" data-preset>這一場的分數開戰時從預設的幾列裡抽一列。</p>
          <div v-else class="mini" data-prep-scores>
            <span v-for="c in CELLS" :key="c" class="mc" :data-cell-score="c" :class="{ target: prep.topic.target_cell === c }"><small>{{ CELL_NAME[c] }}</small><b>{{ cellScore(c) }}</b></span>
          </div>
          <p class="t-fine">三列：{{ ROW_LABEL.join('、') }}。</p>
        </div>
        <div class="panel cut pad" data-prep-foe>
          <p class="h">對手</p>
          <div><b data-foe-name>{{ prep.foe.name }}</b> <span class="tag warn" data-foe-strength>強度 {{ prep.foe.strength }}</span></div>
          <p v-if="prep.foe.desc" class="t-fine" data-foe-desc>{{ prep.foe.desc }}</p>
          <p v-if="prep.foe.signature" class="t-fine" data-foe-sig>招牌：{{ prep.foe.signature }}</p>
        </div>
      </div>

      <div class="panel cut pad" data-prep-desk>
        <p class="h">編輯台<Hint title="編輯台">從隊伍裡選幾個人坐上去（人數上限寫在標題旁，由規則表決定）。每個人每回合有自己的編輯點（基礎值、路數，加上義體與藥給的加成）；一招、一張牌由一個人付，不能合付。</Hint><span v-if="deskList[0]" class="t-fine">（最多 {{ deskList[0].max }} 個）</span></p>
        <div class="row-list">
          <button v-for="d in deskList" :key="d.actor" type="button" class="lrow" :class="{ on: pick.desk.includes(d.actor) }" :data-desk="d.actor" :aria-pressed="pick.desk.includes(d.actor)" @click="toggleDesk(d.actor)">
            <span class="grow"><b>{{ d.name }}</b><small>每回合編輯點 {{ d.ep }}</small></span>
            <Hint title="編輯點的來源"><span v-for="p in d.parts" :key="p.label" class="part">{{ p.label }} {{ signed(p.value) }}　</span></Hint>
          </button>
        </div>
        <p v-if="pick.desk.length === 0" class="t-fine" data-desk-default>沒有選就是你自己一個人坐。</p>
      </div>

      <div v-if="face?.preview" class="panel cut pad" data-prep-open>
        <p class="h">開場<Hint title="開場">底子、前面階段拿到的連動、這條路的加成，各自換成這一場開場的聲量、風向、佔著的格子或多放的牌。沒拿到的連動沒有效果。</Hint></p>
        <p v-for="(it, i) in face.preview.items" :key="i" class="open-line" :class="{ off: !it.got }" data-open-item :data-got="it.got ? '1' : '0'">{{ it.line }}</p>
        <div v-if="totalLines.length" class="open-total" data-open-total><b>對手那邊合計</b><p v-for="(l, i) in totalLines" :key="i" class="open-line" data-open-total-line>{{ l }}</p></div>
        <p v-if="face.preview.decisive" class="t-fine" data-decisive>這是決定性的一步：沒贏要三選一（重來、回到這個階段開始、接受結果）。</p>
      </div>

      <div class="panel cut pad" data-prep-bring>
        <p class="h">帶料<Hint title="素材進牌庫">素材庫裡的每一件，都可以變成牌庫裡的一張牌：和議題全額相關的是全額、只有類型相同的減半、無關的只能當轉移焦點的燃料；假料要有本事才帶得進去。<b>每件帶進去，扣 1 次使用次數</b>。</Hint><span class="t-fine" data-bring-count>已選 {{ pick.bring.length }}／{{ maxBring }}</span></p>
        <div v-if="!bringList.length" class="empty-note" data-bring-empty>素材庫裡沒有可以帶的料。</div>
        <div class="row-list">
          <button v-for="o in bringList" :key="o.ref" type="button" class="lrow" :class="{ on: pick.bring.includes(o.ref), 'is-unavailable': !o.can }" :aria-disabled="!o.can || undefined" :data-bring="o.ref" @click="toggleBring(o.ref, o.can, o.why)">
            <span class="grow">
              <b>{{ o.title }}</b>
              <small v-if="o.can" data-bring-card>{{ cardText(o) }}</small>
              <small v-else class="warn-t" data-bring-why>{{ o.why }}</small>
            </span>
            <span class="tag">{{ o.kind === 'clip' ? '片' : '素材' }}</span><span class="tag" data-bring-rel>{{ REL[o.relation] }}</span><span class="tag warn" data-bring-uses>會扣 1 次（剩 {{ o.uses }}）</span>
          </button>
        </div>
      </div>

      <div v-if="face?.setup" class="panel cut pad" data-prep-outsource>
        <p class="h">外包<Hint title="外包">把這一場交給名冊上不在隊伍裡的人：不開棋盤，擲一次直接出結果。勝算取決於對方的基本功與路數的分量。</Hint></p>
        <div v-if="!outsourceList.length" class="empty-note">名冊上沒有可以請的人。</div>
        <div class="row-list">
          <button v-for="o in outsourceList" :key="o.actor" type="button" class="lrow" :class="{ on: pick.outsource === o.actor, 'is-unavailable': !!o.block }" :aria-disabled="!!o.block || undefined" :data-outsource="o.actor" @click="o.block ? undefined : set({ outsource: pick.outsource === o.actor ? null : o.actor })">
            <span class="grow"><b>{{ o.name }}</b>
              <small v-if="o.block" class="warn-t" data-outsource-why>{{ o.block }}</small>
              <small v-else-if="o.odds" data-outsource-odds>DC {{ o.odds.dc }}・加值 {{ o.odds.bonus }}・大勝 {{ o.odds.chance.major }}%・小勝 {{ o.odds.chance.minor }}%・平手 {{ o.odds.chance.draw }}%・敗 {{ o.odds.chance.lost }}%</small></span>
          </button>
        </div>
        <p v-if="pick.outsource" class="t-fine" data-outsource-note>外包時不坐編輯台、不帶料。</p>
      </div>
    </template>
    <slot />
  </section>
</template>

<style scoped>
.prep { display: grid; gap: var(--space-4); }
.two { display: grid; grid-template-columns: repeat(auto-fit, minmax(300px, 1fr)); gap: var(--space-4); }
.warn-box { margin: 0; padding: var(--space-3) var(--space-4); background: var(--bg-2); box-shadow: inset 3px 0 0 var(--warn); }
.mini { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: var(--space-2); max-width: 360px; margin-top: var(--space-2); }
.mc { background: var(--bg-term); padding: var(--space-2) var(--space-3); display: flex; justify-content: space-between; align-items: baseline; gap: var(--space-2); box-shadow: inset 0 0 0 1px var(--line-2); }
.mc small { color: var(--ink-3); font-size: var(--fs-tiny); }
.mc b { font: 900 var(--fs-md) var(--mono); color: var(--ap); }
.mc.target { box-shadow: inset 0 0 0 2px var(--warn); }
.row-list { display: grid; gap: var(--space-2); }
.lrow { display: flex; align-items: center; gap: var(--space-3); text-align: left; font: inherit; color: var(--ink); background: var(--bg-2); border: 0; padding: var(--space-3) var(--space-4); cursor: pointer; flex-wrap: wrap; }
.lrow.on { box-shadow: inset 0 0 0 3px var(--a); }
.lrow .grow { flex: 1; min-width: 160px; display: grid; gap: var(--space-1); }
.lrow small { color: var(--ink-2); font-size: var(--fs-fine); }
.warn-t { color: var(--warn) !important; }
.part { white-space: nowrap; }
.open-line { margin: 0 0 var(--space-2); font-size: var(--fs-sm); line-height: 1.6; }
.open-line.off { color: var(--ink-3); }
.open-total { margin-top: var(--space-3); padding-top: var(--space-3); border-top: 2px solid var(--line); }
</style>
