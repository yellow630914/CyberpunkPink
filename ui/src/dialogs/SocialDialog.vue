<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import Dialog from '../components/Dialog.vue'
import Hint from '../components/Hint.vue'
import Tabs from '../components/Tabs.vue'
import ReasonButton from '../components/ReasonButton.vue'
import { useEngine } from '../stores/engine'
import { heOf } from '../lib/peopleView'
import { useUi } from '../stores/ui'
import { FEED_EMPTY, FEED_NOTE, FEED_SOURCE_COLOR, FEED_SOURCE_NAME, POSTS_EMPTY, agoText, idx, num, signedPart } from '../lib/socialView'
import { dayOf, FRESH_NAME, SELF_TEXT } from '../lib/mediaView'
import { SOCIAL_FEED_SLOT } from '@engine/src/features/social'

/**
 * 社群（UI.md 1.1 節的對話框規則；社交媒體沒有 UI 的一節，照 dev/adr/0020 V29 先做）：兩個分頁——我的貼文、動態牆。
 * 寬的畫面左右兩欄（.grid2），窄的是分頁，手機上是全螢幕頁。
 * 這個畫面只編排：讀 stores/engine.ts 的 social、呼叫它的動作；觸及、愛心、留言、新追蹤、豔名、能不能發全是引擎的答案。
 * 動態牆是唯讀的：沒有任何會改狀態的操作（不能按愛心、不能留言），也不算「得知」。
 * 從素材對話框的「發一篇文」過來時，帶 source（那一件來源的 ref）與 tab，直接停在發文。
 */
const props = defineProps<{ entryId: number; stacked?: boolean; tab?: string; source?: string | null }>()
const e = useEngine()
const ui = useUi()
const mtab = ref(props.tab === 'feed' ? 'feed' : 'mine')
const view = computed(() => e.social.view())
const feed = computed(() => e.social.feed())
const rules = computed(() => e.social.rules())
const now = computed(() => e.social.now())

/** 發文的來源：素材庫與片裡還有次數的（0 次的不列）；能不能發、原因是引擎的 postBlock */
const sources = computed(() => {
  const v = e.media.view()
  return [...v.footage, ...v.clips].filter((m) => !m.spent).map((m) => ({ item: m, block: e.social.block(m.ref) }))
})
const picked = ref<string | null>(props.source ?? null)
// 帶進來的那一件若不在清單裡（用完了）就不選
watch(sources, (list) => { if (picked.value && !list.some((s) => s.item.ref === picked.value)) picked.value = null }, { immediate: true })
/** 打碼：玩家只選這一個（不選語氣、不寫字）；數字、閒話、擅自發布與原諒全是引擎的答案 */
const blur = ref(false)
/** AI 判讀的結果（{ 欄: [id] }）；null 是照素材種類的固定表 */
const take = ref<Record<string, string[]> | null>(null)
const reading = ref(false)
let askSeq = 0
/** 換來源或打碼時重問：舊的回答不會蓋掉新的 */
async function askTake(): Promise<void> {
  take.value = null
  const ref0 = picked.value
  if (!ref0) { reading.value = false; return }
  const mine = ++askSeq
  reading.value = true
  const r = await e.social.take(ref0, blur.value)
  if (mine !== askSeq) return
  take.value = r
  reading.value = false
}
watch([picked, blur], askTake, { immediate: true })
const preview = computed(() => (picked.value ? e.social.preview(picked.value, { blur: blur.value, take: take.value }) : null))
const reason = computed(() => (picked.value ? (reading.value ? 'AI 正在判讀這一篇的後果。' : e.social.block(picked.value)) : '先從素材庫挑一件來源。'))
const pcBuzz = computed(() => e.buzz.view({ pc: true, here: true }))
const hasSource = computed(() => sources.value.length > 0)
const fameLeft = computed(() => Math.max(0, view.value.week.fame_cap - view.value.week.fame))

async function doPost(): Promise<void> {
  if (!picked.value) return
  const r = await e.social.post(picked.value, { blur: blur.value, take: take.value })
  if (r.status === 'applied') { ui.toast('發出去了。'); picked.value = null; blur.value = false; take.value = null } else ui.toast(r.reason ?? '現在發不了文。', 'warn')
}
// 動態牆的字：打開、換到動態牆、牆上的貼文換了的時候，請引擎替還沒有字的幾則補一次（背景；沒回來之前顯示原本的字，不擋操作；補不成就算了）
const wallIds = computed(() => feed.value.map((f) => f.id).join(','))
function fillFeed(): void { void e.ai.fill(SOCIAL_FEED_SLOT, e.social.feedRefs()) }
onMounted(fillFeed)
watch([wallIds, mtab], fillFeed)
defineExpose({ blur, take, reading, askTake, preview, doPost })
const tabs = [{ id: 'mine', label: '發文' }, { id: 'feed', label: '動態牆' }]
</script>

<template>
  <Dialog :entry-id="entryId" :stacked="stacked" title="社群" :sub="`追蹤 ${num(view.followers)}`" size="xl">
    <template #header><Tabs v-model="mtab" class="mtabs" :tabs="tabs" /></template>
    <section class="head panel pad" data-social-head>
      <span><small class="k">追蹤</small> <b class="mono" data-followers>{{ num(view.followers) }}</b> <small class="t-fine" data-followers-note>和頻道的訂閱分開記</small></span>
      <span><small class="k">這一週發了</small> <b class="mono" data-week-posts>{{ view.week.posts }}</b> <small class="k">篇</small></span>
      <Hint title="每週的規則">每週一早上結算：追蹤人數的 {{ rules.subs_pct }}% 會轉成頻道的訂閱（追蹤人數不減少）；這一週一篇都沒發的話，追蹤人數流失 {{ rules.churn_pct }}%。發一篇要花 {{ rules.minutes }} 分鐘，並用掉那件素材 1 次。</Hint>
    </section>
    <section v-if="pcBuzz.length" class="panel pad stack buzzpc" data-buzz-pc-block>
      <h3 class="h">風聲</h3>
      <ul class="parts"><li v-for="b in pcBuzz" :key="b.key" :data-adult="b.adult || undefined" data-buzz-pc>{{ b.text }}</li></ul>
    </section>
    <div class="soc grid2" :data-m="mtab">
      <section class="stack col mine" data-pane="mine">
        <h3 class="h">發文</h3>
        <p v-if="!hasSource" class="empty-note" data-no-source>素材庫裡沒有還能用的素材或片。到「素材」把錄到的畫面做成素材。</p>
        <div v-else class="stack">
          <button v-for="s in sources" :key="s.item.ref" type="button" class="lrow src" :class="{ on: picked === s.item.ref, off: !!s.block }" :aria-pressed="picked === s.item.ref" :title="s.block || undefined" data-source :data-source-ref="s.item.ref" :data-blocked="s.block || undefined" @click="picked = s.item.ref">
            <span class="grow"><b data-title>{{ s.item.title }}</b>
              <small>{{ s.item.kind === 'clip' ? '片' : '素材' }}・品質 {{ s.item.quality }}・{{ FRESH_NAME[s.item.fresh] }}・還能用 {{ s.item.uses }} 次<template v-if="s.item.self">・{{ SELF_TEXT }}</template></small>
              <small v-if="s.block" class="why" data-why>{{ s.block }}</small>
            </span>
          </button>
        </div>
        <div v-if="preview" class="panel pad stack prev" data-preview>
          <p class="t-fine" data-post-text>{{ preview.text }}</p>
          <div class="nums">
            <span><small class="k">觸及</small> <b class="mono" data-reach>{{ num(preview.reach) }}</b></span>
            <span><small class="k">愛心</small> <b class="mono" data-likes>{{ num(preview.likes) }}</b></span>
            <span><small class="k">留言</small> <b class="mono" data-comments>{{ num(preview.comments) }}</b></span>
            <span><small class="k">新追蹤</small> <b class="mono" data-gained>{{ num(preview.gained) }}</b></span>
          </div>
          <Hint title="這個預估怎麼來的">
            <p>互動分 {{ preview.e.value }}（加起來 {{ preview.e.raw }}，夾在 0 到上限之間）</p>
            <ul class="parts" data-e-parts><li v-for="p in preview.e.parts" :key="p.label">{{ p.label }} {{ signedPart(p.value) }}</li></ul>
            <p>名聲指數 {{ idx(preview.fame_index.value) }}</p>
            <ul class="parts" data-fame-parts><li v-for="p in preview.fame_index.parts" :key="p.label">{{ p.label }} {{ idx(p.value) }}</li></ul>
            <p>頻道指數 {{ idx(preview.channel_index.value) }}</p>
            <ul class="parts" data-channel-parts><li v-for="p in preview.channel_index.parts" :key="p.label">{{ p.label }} {{ idx(p.value) }}</li></ul>
          </Hint>
          <div class="take stack" data-take>
            <h4 class="h2">後果</h4>
            <div class="blurrow">
              <button type="button" class="btn sm" :aria-pressed="blur" data-blur @click="blur = !blur">打碼</button>
              <small class="t-fine">打碼：不會動任何人的數字，也不會放閒話；互動分 −1。</small>
            </div>
            <p class="t-fine" data-take-source-row>數字的來源：<b data-take-source>{{ preview.take.source === 'ai' ? 'AI 判讀' : '照素材種類' }}</b></p>
            <p v-if="reading" class="t-fine why" data-take-wait>判讀中……先顯示照素材種類的數字</p>
            <ul v-if="preview.take.lines.length" class="parts"><li v-for="(l, i) in preview.take.lines" :key="i" data-take-line>{{ l.text }}</li></ul>
            <p v-else class="t-fine" data-take-none>這一篇不會動任何人的數字。</p>
            <ul v-if="preview.take.consent.forgiven.length || preview.take.consent.done.length" class="parts">
              <li v-for="c in preview.take.consent.forgiven" :key="'f' + c.who" data-consent-forgiven>{{ c.why === 'affinity' ? `${c.name}：沒有同意入鏡，但你們夠熟，不算擅自發布` : `${c.name}：願意上鏡，不算擅自發布` }}</li>
              <li v-for="c in preview.take.consent.done" :key="'d' + c.who" data-consent-done>{{ c.name }}：這件料已經對{{ heOf(e.people.npc(c.who)) }}算過擅自發布了</li>
            </ul>
            <p v-if="preview.take.buzz" class="t-fine" data-buzz-preview>{{ preview.take.buzz.line }}</p>
          </div>
          <p v-if="preview.fame" class="t-fine" data-fame>這一區（{{ e.social.districtName(preview.fame) }}）的豔名 +{{ preview.fame_pts }}（這週發文最多還能加 {{ fameLeft }} 點）</p>
          <p class="t-fine" data-cost>會扣 1 次、花 {{ preview.minutes }} 分鐘</p>
        </div>
        <ReasonButton data-sfx="confirm" pri :reason="reason" data-post @go="doPost">發文</ReasonButton>

        <h3 class="h">最近的貼文</h3>
        <p v-if="view.posts.length === 0" class="empty-note" data-no-posts>{{ POSTS_EMPTY }}</p>
        <article v-for="p in view.posts" :key="p.id" class="panel pad post" data-post-row :data-post-id="p.id">
          <b data-post-title>{{ p.title }}</b>
          <small class="t-fine">第 {{ dayOf(p.at) }} 天</small>
          <p class="t-fine" data-post-body>{{ p.text }}</p>
          <ul v-if="p.remarks?.length" class="remarks" data-post-remarks><li v-for="(r, i) in p.remarks" :key="i" data-remark>{{ r }}</li></ul>
          <div class="nums">
            <span><small class="k">觸及</small> <b class="mono">{{ num(p.reach) }}</b></span>
            <span><small class="k">愛心</small> <b class="mono">{{ num(p.likes) }}</b></span>
            <span><small class="k">留言</small> <b class="mono">{{ num(p.comments) }}</b></span>
            <span><small class="k">新追蹤</small> <b class="mono">{{ num(p.gained) }}</b></span>
          </div>
        </article>
      </section>

      <section class="stack col wall" data-pane="feed">
        <h3 class="h">動態牆</h3>
        <p class="t-fine" data-feed-note>{{ FEED_NOTE }}</p>
        <p v-if="feed.length === 0" class="empty-note" data-no-feed>{{ FEED_EMPTY }}</p>
        <article v-for="f in feed" :key="f.id" class="panel pad fpost" data-feed-row :data-feed-id="f.id" :data-adult="f.adult || undefined">
          <header>
            <i class="tc" :style="{ '--c': FEED_SOURCE_COLOR[f.source] }" data-source-tag>{{ FEED_SOURCE_NAME[f.source] }}</i>
            <b v-if="f.who && !f.adult" data-who>{{ e.social.nameOf(f.who) }}</b>
            <small class="t-fine" data-ago>{{ agoText(now, f.at) }}</small>
          </header>
          <p data-text>{{ f.text }}</p>
          <footer class="t-fine"><span>愛心 <b class="mono" data-feed-likes>{{ num(f.likes) }}</b></span> <span>留言 <b class="mono" data-feed-comments>{{ num(f.comments) }}</b></span></footer>
        </article>
      </section>
    </div>
  </Dialog>
</template>

<style scoped>
.mtabs { display: none; }
.head { display: flex; gap: var(--space-5); align-items: center; flex-wrap: wrap; margin-bottom: var(--space-4); }
.k { color: var(--ink-3); font-size: var(--fs-xs); font-weight: 800; }
.h { margin: 0; font-size: var(--fs-md); }
.col { min-width: 0; align-content: start; }
.src { text-align: left; }
.src.on { box-shadow: inset 0 0 0 2px var(--a); }
.src.off { opacity: .6; }
.grow { flex: 1; min-width: 0; display: grid; gap: var(--space-1); }
.grow b { overflow-wrap: anywhere; }
.grow small { color: var(--ink-3); font-size: var(--fs-xs); overflow-wrap: anywhere; }
.why { color: var(--warn); }
.prev, .post, .fpost { display: grid; gap: var(--space-3); }
.nums { display: flex; gap: var(--space-5); flex-wrap: wrap; }
.nums .mono { font-size: var(--fs-lg); }
.remarks { margin: 0; padding: 0 0 0 var(--space-4); display: grid; gap: var(--space-1); list-style: none; font-size: var(--fs-xs); color: var(--ink-2); border-left: 2px solid var(--line); }
.parts { margin: 0 0 var(--space-3); padding-left: 1.2em; font-size: var(--fs-sm); }
.post p, .fpost p, .prev p { margin: 0; overflow-wrap: anywhere; }
.fpost header { display: flex; gap: var(--space-3); align-items: center; flex-wrap: wrap; }
.fpost footer { display: flex; gap: var(--space-4); }
.tc { font-style: normal; font-size: var(--fs-xs); font-weight: 800; padding: var(--space-1) var(--space-3); background: var(--c); color: var(--on-chip); white-space: nowrap; }
.h2 { margin: 0; font-size: var(--fs-sm); color: var(--ink-3); font-weight: 800; }
.take { padding-top: var(--space-3); border-top: 1px solid var(--line); min-width: 0; }
.take p, .take li { overflow-wrap: anywhere; }
.blurrow { display: flex; gap: var(--space-3); align-items: center; flex-wrap: wrap; }
.blurrow .btn[aria-pressed="true"] { box-shadow: inset 0 0 0 2px var(--a); }
.buzzpc { margin-bottom: var(--space-4); }
.soc { --col-min: 360px; }
@media (max-width: 720px) {
  .mtabs { display: flex; }
  .soc[data-m="mine"] .wall, .soc[data-m="feed"] .mine { display: none; }
}
</style>
