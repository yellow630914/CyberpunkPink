<script setup lang="ts">
import { computed } from 'vue'
import type { MediaType } from '@engine/src/features/media'
import { MEDIA_TYPE_NAME } from '@engine/src/features/media'
import ReasonButton from '../ReasonButton.vue'
import Hint from '../Hint.vue'
import CountField from './CountField.vue'
import MaterialLine from './MaterialLine.vue'
import ForgeForm from './ForgeForm.vue'
import { GROUP_NAME, GROUP_ORDER, MULTI_ANGLE, cardName } from '../../lib/mediaView'
import { useCutDraft } from '../../lib/useCutDraft'
import type { CutDraft } from '../../lib/useCutDraft'
import { useEngine } from '../../stores/engine'
import { useUi } from '../../stores/ui'

/**
 * 剪片（第三個分頁）：三格放素材（放不進去的原因直接顯示）；七個角度的卡分中性、正面、爭議三組，寫傾向與「進輿論戰是哪一種牌」，選不了的灰掉並寫原因；
 * 即時預覽三個數字與片的次數（引擎的 cutPreview，含多機位的加成）；片的標題與簡介（選填）；剪一支片花一個時段。
 * 畫面不算品質、三個數字與次數，也不判斷能不能剪：地點、來源、角度的每一條都是引擎的原因。狀態在 lib/useCutDraft.ts（測試可以自己給一份）。
 */
const props = defineProps<{ draft?: CutDraft }>()
const emit = defineEmits<{ (e: 'library', ref: string | null): void }>()
const e = useEngine()
const ui = useUi()
const d = props.draft ?? useCutDraft()
/** 剛剪好那支現在的標題（AI 寫的標題回來之後換成它；還沒回來是剪好那一刻的） */
const lastTitle = computed(() => e.media.view().clips.find((c) => c.ref === d.last?.ref)?.title ?? d.last?.title ?? '')
function judgeStory(): void {
  if (d.parts.length === 0) ui.toast('先選一到三段素材。', 'warn')
  else if (d.story === '') ui.toast('先寫一句你想怎麼講。', 'warn')
  else void d.judge()
}
const lim = e.media.limits
const byGroup = computed(() => GROUP_ORDER.map((g) => ({ group: g, list: d.options.filter((o) => o.group === g) })).filter((x) => x.list.length > 0))
const factions = computed(() => e.media.factions().filter((f) => !(d.detail?.involves.factions ?? []).includes(f.id)))
const slots = computed(() => [0, 1, 2].map((i) => d.footage.find((f) => f.ref === d.parts[i]) ?? null))
const typeName = (t: string): string => MEDIA_TYPE_NAME[t as MediaType] ?? t
</script>

<template>
  <div class="stack" data-cut-tab>
    <p v-if="d.gate" class="gate" data-gate>{{ d.gate }}</p>
    <section v-if="d.last" class="panel cut pad stack done" data-cut-done>
      <p class="h">剛剛剪好：「{{ lastTitle }}」</p>
      <p v-for="(n, i) in d.last.notices" :key="i" class="notice" data-cut-notice>{{ n }}</p>
      <div class="go"><button type="button" class="btn sm" data-to-library @click="emit('library', d.last?.ref ?? null)">到素材庫發布</button></div>
    </section>
    <div class="ct">
      <section class="panel cut pad stack">
        <p class="h">素材・選一到三段<Hint title="素材">剩 1 次的素材放不進去：剪完就是 0 次，片一做出來就用完了。多機位：兩段以上素材來自同一件事、視角不同，看點多 1。</Hint></p>
        <div class="slots" data-slots>
          <span v-for="(s, i) in slots" :key="i" class="slot" :class="{ filled: !!s }" data-slot :data-slot-ref="s?.ref">
            <template v-if="s"><b>{{ s.title }}</b><small>{{ s.pov_text }}</small></template>
            <template v-else>空格</template>
          </span>
        </div>
        <p v-if="d.footage.length === 0" class="empty-note" data-no-footage>素材庫是空的。</p>
        <button v-for="f in d.footage" :key="f.ref" type="button" class="lrow" :class="{ on: d.parts.includes(f.ref), 'is-unavailable': !!d.sourceWhy(f.ref) }" :aria-disabled="d.sourceWhy(f.ref) ? 'true' : undefined" data-pick :data-pick-id="f.ref" @click="d.toggle(f.ref)">
          <MaterialLine :item="f" />
          <small v-if="d.sourceWhy(f.ref)" class="why" data-source-why>{{ d.sourceWhy(f.ref) }}</small>
        </button>
      </section>

      <section class="panel cut pad stack">
        <p class="h">角度<Hint title="角度">每個角度都寫著它的傾向（中性、正面、爭議），以及進輿論戰時是哪一種牌。素材類型對不上的角度會變灰，並寫出是哪一段對不上。</Hint></p>
        <div v-for="g in byGroup" :key="g.group" class="grp" :data-group="g.group">
          <span class="k">{{ GROUP_NAME[g.group] }}</span>
          <div class="cards">
            <button v-for="a in g.list" :key="a.id" type="button" class="acard" :class="{ on: d.angle === a.id, 'is-unavailable': !a.can }" :aria-disabled="a.can ? undefined : 'true'" data-angle-card :data-angle-id="a.id" @click="d.chooseAngle(a.id)">
              <b>{{ a.name }}</b>
              <small data-tendency>傾向：{{ GROUP_NAME[a.group] }}</small>
              <small data-card-kind>進輿論戰：{{ cardName(a.card) }}</small>
              <small v-if="a.why && d.parts.length > 0" class="why" data-angle-why>{{ a.why }}</small>
            </button>
          </div>
        </div>
        <label v-if="d.needsTarget === 'faction'" class="fg">
          <span class="k">把責任導向哪一個勢力</span>
          <select v-model="d.blame" class="inp" data-blame><option value="">選一個</option><option v-for="f in factions" :key="f.id" :value="f.id">{{ f.name }}</option></select>
        </label>
        <label v-if="d.storyOn" class="fg story" data-story>
          <span class="k">你想怎麼講這個故事（選填）</span>
          <textarea v-model="d.story" class="inp" rows="2" aria-label="你想怎麼講這個故事" placeholder="例：想讓大家看到他其實是在幫忙" data-story-input @change="d.judge()" />
          <span class="ctl"><button type="button" class="btn sm" data-story-judge :class="{ 'is-unavailable': d.parts.length === 0 || d.story === '' }" @click="judgeStory">{{ d.judging ? '判讀中……' : '照這句話挑角度' }}</button>
            <small v-if="d.judged" class="t-fine" data-story-judged>已照你的話選了角度，可以自己改。</small></span>
        </label>
        <div v-if="d.detail?.pick_can" class="fg" data-pick-row>
          <span class="k">剪輯的巧思：讓哪一項 +1</span>
          <label><input v-model="d.pick" type="radio" value="draw" data-pick-draw> 看點</label>
          <label><input v-model="d.pick" type="radio" value="trust" data-pick-trust> 可信</label>
        </div>

        <CountField v-model="d.title" field="title" label="標題" :limit="lim.title" :placeholder="d.template?.title ?? '照角度與第一段素材自動取'" />
        <CountField v-model="d.intro" field="intro" label="簡介" :limit="lim.intro" multiline :placeholder="d.template?.intro ?? '照第一段素材的說明自動寫'" />

        <div class="nums" data-preview>
          <div><span class="k">看點</span><b class="big" data-draw>{{ d.detail?.draw ?? '－' }}</b></div>
          <div><span class="k">可信</span><b class="big" data-trust>{{ d.detail?.trust ?? '－' }}</b></div>
          <div><span class="k">風險</span><b class="big" :class="{ 'warn-t': (d.detail?.risk ?? 0) >= d.riskWarn }" data-risk>{{ d.detail?.risk ?? '－' }}</b><small v-if="d.detail">d20 擲出 {{ d.detail.risk }} 以下出事</small></div>
          <div><span class="k">片的次數</span><b class="big" data-clip-uses>{{ d.detail?.uses ?? '－' }}</b><small v-if="d.detail">品質 {{ d.detail.quality }}</small></div>
        </div>
        <p v-if="d.multi" class="multi" data-multi><span class="tag hot">多機位</span> 同一件事的不同視角：看點 {{ d.multi.value > 0 ? '+' : '' }}{{ d.multi.value }}</p>
        <div v-if="d.detail" class="parts" data-parts>
          <span v-for="p in d.detail.parts.draw" :key="'d' + p.label" class="tag" :class="{ hot: p.label === MULTI_ANGLE }">看點 {{ p.label }} {{ p.value > 0 ? '+' : '' }}{{ p.value }}</span>
          <span v-for="p in d.detail.parts.trust" :key="'t' + p.label" class="tag">可信 {{ p.label }} {{ p.value > 0 ? '+' : '' }}{{ p.value }}</span>
          <span v-for="p in d.detail.parts.risk" :key="'r' + p.label" class="tag">風險 {{ p.label }} {{ p.value > 0 ? '+' : '' }}{{ p.value }}</span>
        </div>
        <p v-if="d.detail" class="src" data-sources>
          <span v-for="s in d.detail.sources" :key="s.ref">「{{ s.title }}」剪完剩 {{ s.uses_after }} 次　</span>
          <template v-if="d.detail.types.length">（{{ d.detail.types.map(typeName).join('、') }}類）</template>
        </p>
        <p v-for="(n, i) in d.detail?.notices ?? []" :key="i" class="notice" data-notice>{{ n }}</p>
        <p v-if="!d.preview.ok && d.preview.block && !d.gate" class="why" data-block>{{ d.preview.block }}</p>
        <div class="go"><ReasonButton pri :reason="d.reason" data-cut @go="d.cut">剪（花一個時段）</ReasonButton></div>
      </section>
    </div>
    <ForgeForm :gate="d.gate" />
  </div>
</template>

<style scoped>
.ct { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: var(--space-4); align-items: start; }
.h { margin: 0; font-weight: 800; }
.done { box-shadow: inset 0 0 0 2px var(--a); }
.gate { margin: 0; padding: var(--space-3) var(--space-4); background: var(--bg-2); box-shadow: inset 0 0 0 2px var(--warn); color: var(--warn); font-weight: 700; }
.slots { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: var(--space-3); }
.slot { display: grid; align-content: center; min-height: 3.2em; padding: var(--space-3); background: var(--bg-term); box-shadow: inset 0 0 0 2px var(--line); color: var(--ink-3); font-size: var(--fs-xs); text-align: center; }
.slot.filled { color: var(--ink); box-shadow: inset 0 0 0 2px var(--a); }
.slot b { overflow-wrap: anywhere; }
.slot small { color: var(--ink-3); }
.lrow { flex-wrap: wrap; }
.why { color: var(--warn); font-size: var(--fs-xs); }
.grp { display: grid; gap: var(--space-2); }
.cards { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: var(--space-3); }
.acard { display: grid; gap: var(--space-1); text-align: left; padding: var(--space-3); background: var(--bg-2); border: 0; color: var(--ink); font: inherit; cursor: pointer; }
.acard.on { box-shadow: inset 0 0 0 2px var(--a); }
.acard small { color: var(--ink-3); font-size: var(--fs-xs); }
.acard .why { color: var(--warn); }
.story { display: grid; gap: var(--space-2); align-items: stretch; }
.story .inp { width: 100%; resize: vertical; }
.story .ctl { display: flex; gap: var(--space-3); align-items: center; flex-wrap: wrap; }
.fg { display: flex; gap: var(--space-4); align-items: center; flex-wrap: wrap; font-size: var(--fs-sm); }
.inp { background: var(--bg-term); color: var(--ink); border: 0; box-shadow: inset 0 0 0 2px var(--line); padding: var(--space-3) var(--space-4); font: 600 var(--fs-sm) var(--font); min-width: 0; max-width: 100%; }
.nums { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: var(--space-3); }
.nums div { display: grid; background: var(--bg-2); padding: var(--space-3); }
.nums small { color: var(--ink-3); font-size: var(--fs-xs); }
.big { font-family: var(--mono); font-size: var(--fs-num); line-height: 1.1; }
.multi { margin: 0; color: var(--ink-2); }
.parts { display: flex; flex-wrap: wrap; gap: var(--space-2); }
.src { margin: 0; color: var(--ink-3); font-size: var(--fs-xs); }
.notice { margin: 0; color: var(--ink-3); font-size: var(--fs-fine); font-weight: 700; }
@media (max-width: 900px) { .ct { grid-template-columns: minmax(0, 1fr); } }
@media (max-width: 720px) { .nums { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
</style>
