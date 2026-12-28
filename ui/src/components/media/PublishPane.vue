<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import Hint from '../Hint.vue'
import ReasonButton from '../ReasonButton.vue'
import { pct } from '../../lib/mediaView'
import { failText } from '../../lib/lifeView'
import { ownReport, useEngine } from '../../stores/engine'
import { useUi } from '../../stores/ui'
import { useRouter } from 'vue-router'

/**
 * 發布（選了一件素材或片之後的右欄）：直接上架（可以匿名；預覽訂閱、公信力、風險）、唱出來（只有片，而且隊上有人會；引擎的 idol.singers）、賣斷（價錢）、拿去談判（選對象）、留著；
 * 另外三個入口（開一集、帶進輿論戰、發一篇文）只是連過去（帶進輿論戰連到輿論戰的準備、發一篇文連到社群）。每一種寫清楚扣幾次。
 * 價錢、風險、成功率、出事會怎樣全是引擎的（uploadPreview、sellPrice、dealTargets）；這裡只排版與轉接。
 */
const props = defineProps<{ refId: string; /** 一打開就勾著匿名（預設不勾） */ initialAnon?: boolean }>()
const emit = defineEmits<{ (e: 'close'): void }>()
const e = useEngine()
const ui = useUi()
const router = useRouter()
/** 帶進輿論戰：連到輿論戰的準備（自己發起；這件料先勾進牌庫）。能不能是引擎的答案 */
const opinionWhy = computed(() => e.opinion.scoopBlock(props.refId))
/** 發一篇文：連到社群對話框，直接帶著這一件、停在發文。能不能發是引擎的答案（postBlock） */
const postWhy = computed(() => e.social.block(props.refId))
const toPost = (): void => { ui.openRoot('social', { tab: 'mine', source: props.refId }) }
const toOpinion = (): void => { void router.push({ path: '/opinion', query: { bring: props.refId, from: '/' } }) }

const item = computed(() => {
  const v = e.media.view()
  return v.footage.find((f) => f.ref === props.refId) ?? v.clips.find((c) => c.ref === props.refId) ?? null
})
const anon = ref(props.initialAnon === true)
/** 館方授權的料：上架先選地方（只上內場／過限幅上萬華鏡）；兩種的預覽都是引擎的 uploadPreview（帶 via） */
const house = computed(() => (item.value ? e.media.houseOf(item.value) : null))
const via = ref<'house' | 'public' | ''>('')
const viaOpts = computed(() => (via.value ? { via: via.value } : {}))
const up = computed(() => e.media.uploadPreview({ ref: props.refId, anon: anon.value, ...viaOpts.value }))
const upHouse = computed(() => (house.value ? e.media.uploadPreview({ ref: props.refId, anon: anon.value, via: 'house' }) : null))
const upPublic = computed(() => (house.value ? e.media.uploadPreview({ ref: props.refId, anon: anon.value, via: 'public' }) : null))
const price = computed(() => e.media.sellPrice(props.refId))
const targets = computed(() => e.media.dealTargets(props.refId))
const target = ref('')
const take = ref<'cash' | 'favor'>('cash')
watch(() => props.refId, () => { target.value = ''; anon.value = false; via.value = '' })
const chosen = computed(() => targets.value.find((t) => t.id === target.value) ?? null)
const uploadReason = computed(() => up.value?.block ?? null)
const sellReason = computed(() => e.media.sellBlock(props.refId))
const dealOpts = computed(() => ({ ref: props.refId, target: target.value, take: take.value }))
/** 談判成功後拿現金：這件料不能換現金（例：偽造的料）時引擎的 dealBlock 在 take: 'cash' 會說原因；選人情那一邊沒有擋就預設改選人情 */
const cashWhy = computed(() => {
  if (!chosen.value) return null
  const why = e.media.dealBlock({ ref: props.refId, target: target.value, take: 'cash' })
  return why !== null && e.media.dealBlock({ ref: props.refId, target: target.value, take: 'favor' }) === null ? why : null
})
watch(cashWhy, (why) => { if (why !== null && take.value === 'cash') take.value = 'favor' })
const dealReason = computed(() => (target.value === '' ? '先選一個談判的對象。' : e.media.dealBlock(dealOpts.value)))
/** 用掉幾次：上架扣 1、賣斷與談判把剩下的全部用掉（引擎寫的規則；剩幾次是引擎給的） */
const left = computed(() => item.value?.uses ?? 0)

/** 唱出來（偶像的日常技能）：選的是片、隊上有人會才畫；會的不只一個時選誰唱 */
const singers = computed(() => (e.media.view().clips.some((c) => c.ref === props.refId) ? e.idol.singers() : []))
const picked = ref('')
const singer = computed(() => singers.value.find((s) => s.id === picked.value) ?? singers.value[0] ?? null)
const singOpts = computed(() => ({ ref: props.refId, ...(singer.value ? { who: singer.value.id } : {}) }))
async function doSing(): Promise<void> {
  const r = await e.idol.sing(singOpts.value)
  const why = failText(r, '現在唱不了。')
  if (why) ui.toast(why, 'warn')
  else ui.toast(ownReport(r)?.outcome.summary ?? '唱出來了。')
}

async function run(f: () => Promise<{ status: string; reason?: string }>, ok: string): Promise<void> {
  const r = await f()
  if (r.status === 'applied') ui.toast(ok)
  else ui.toast(r.reason ?? '現在做不了。', 'warn')
}
const doUpload = (): Promise<void> => run(() => e.media.upload({ ref: props.refId, anon: anon.value, ...viaOpts.value }), '上架了。')
const doSell = (): Promise<void> => run(() => e.media.sell(props.refId), '賣斷了。')
const doDeal = (): Promise<void> => run(() => e.media.deal(dealOpts.value), '談過了。')
</script>

<template>
  <aside v-if="item" class="panel cut pad stack pub" data-publish :data-publish-ref="refId">
    <header class="hd"><b data-publish-title>{{ item.title }}</b><button type="button" class="btn sm ghost" aria-label="不選了" data-publish-close @click="emit('close')">✕</button></header>
    <p class="t-fine" data-publish-uses>還能用 {{ item.uses }} 次</p>

    <section class="way" data-way="upload">
      <b>直接上架<Hint title="直接上架">依看點與可信度算一次：訂閱、公信力，以及被拍到的勢力的聲望與敵對值。擲 d20，結果在風險值以下就會出事。匿名上架：訂閱與公信力打折、不增加敵對值、風險少一點，但假料照樣會被拆穿。</Hint></b>
      <label class="fg"><input v-model="anon" type="checkbox" data-anon> 匿名</label>
      <div v-if="house" class="vias" data-via-pick>
        <p class="t-fine" data-via-note><span class="tag hot">館方授權</span> 這段帶子是館方的，先選上架的地方。</p>
        <label class="via" :class="{ on: via === 'house' }" data-via="house">
          <input v-model="via" type="radio" value="house" name="via"> <span class="tx"><b>只上內場</b><small>不給訂閱與公信力，只有打賞<template v-if="upHouse"> <span class="mono" data-via-tips="house">+{{ upHouse.tips }}</span></template>。</small></span>
        </label>
        <label class="via" :class="{ on: via === 'public' }" data-via="public">
          <input v-model="via" type="radio" value="public" name="via"> <span class="tx"><b>過限幅上萬華鏡</b><small>照一般的上架算，館拿 <span data-via-cut>{{ pct(upPublic?.house_cut ?? 0) }}</span><template v-if="upPublic"> ・打賞 <span class="mono" data-via-tips="public">+{{ upPublic.tips }}</span></template>。</small></span>
        </label>
      </div>
      <template v-if="up && (!house || via)">
        <p class="risk" data-upload-risk>風險 <b :class="{ 'warn-t': up.risk >= up.risk_warn }" data-risk-num>{{ up.risk }}</b>（d20 擲出 {{ up.risk }} 以下出事，機率 {{ pct(up.chance) }}）</p>
        <p v-if="up.trouble.length" class="risk" data-upload-trouble>出事會惹到：<span v-for="t in up.trouble" :key="t.id" class="tag warn" :data-trouble="t.id" :data-kind="t.kind">{{ t.name }}</span></p>
        <ul class="lines" data-upload-lines><li v-for="(l, i) in up.lines" :key="i">{{ l }}</li></ul>
        <ul v-if="up.hit_lines.length" class="lines hit" data-upload-hit><li v-for="(l, i) in up.hit_lines" :key="i">出事的話：{{ l }}</li></ul>
      </template>
      <ReasonButton data-sfx="confirm" pri :reason="uploadReason" data-upload @go="doUpload">上架（用掉 1 次）</ReasonButton>
    </section>

    <section v-if="singer" class="way" data-way="sing">
      <b>唱出來</b>
      <select v-if="singers.length > 1" :value="singer.id" class="inp" aria-label="誰唱" data-singer @change="picked = ($event.target as HTMLSelectElement).value">
        <option v-for="s in singers" :key="s.id" :value="s.id" :selected="s.id === singer.id">{{ s.name }}</option>
      </select>
      <ul v-if="e.idol.singLines(singOpts).length" class="lines" data-sing-lines><li v-for="(l, i) in e.idol.singLines(singOpts)" :key="i">{{ l }}</li></ul>
      <ReasonButton :reason="e.idol.singBlock(singOpts)" data-sing @go="doSing">唱出來（{{ e.idol.singSlots() }} 個時段・用掉 1 次）</ReasonButton>
    </section>

    <section class="way" data-way="sell">
      <b>賣斷<Hint title="賣斷">一筆錢進你的帳戶，剩下的使用次數全部用掉，沒有其他收益。</Hint></b>
      <p class="risk" data-sell-price>{{ price === null ? '不收。' : `價錢 ${price} C$` }}</p>
      <ReasonButton :reason="sellReason" data-sell @go="doSell">賣斷（用掉剩下的 {{ left }} 次）</ReasonButton>
    </section>

    <section class="way" data-way="deal">
      <b>拿去談判<Hint title="談判">拿給片裡拍到的勢力或人看，換一筆現金或一個人情。成功率看你的交涉或威嚇；失敗時，那個勢力的敵對值會上升。剩下的使用次數全部用掉。</Hint></b>
      <p v-if="targets.length === 0" class="empty-note" data-no-target>這件料裡沒有拍到任何勢力或人，沒有人可以談。</p>
      <template v-else>
        <select v-model="target" class="inp" aria-label="談判的對象" data-deal-target>
          <option value="">選對象</option>
          <option v-for="t in targets" :key="t.id" :value="t.id">{{ t.name }}（{{ t.kind === 'faction' ? '勢力' : '人' }}・DC {{ t.dc }}・成功率 {{ pct(t.chance) }}）</option>
        </select>
        <div class="fg"><label :class="{ 'is-unavailable': !!cashWhy }" :title="cashWhy ?? undefined" data-take-cash><input v-model="take" type="radio" value="cash" :disabled="!!cashWhy"> 拿現金</label><label><input v-model="take" type="radio" value="favor"> 拿人情</label></div>
        <p v-if="cashWhy" class="t-fine warn-t" data-cash-why>{{ cashWhy }}</p>
        <p v-if="chosen" class="risk" data-deal-chance>對 {{ chosen.name }}：DC {{ chosen.dc }}，成功率 {{ pct(chosen.chance) }}</p>
      </template>
      <ReasonButton :reason="dealReason" data-deal @go="doDeal">談判（用掉剩下的 {{ left }} 次）</ReasonButton>
    </section>

    <section class="way" data-way="keep">
      <b data-keep>留著<Hint>不用掉任何一次，先放在素材庫：之後被勢力抓到的時候，手上有對得上的罪證，可能多一個「拿出來」的選項，當保命符。</Hint></b>
    </section>

    <section class="way" data-way="links">
      <b>其他去處</b>
      <div class="links">
        <button type="button" class="btn sm" data-link="episode" @click="ui.open('channel')">開一集（頻道）</button>
        <ReasonButton sm :reason="opinionWhy" data-link="opinion" @go="toOpinion">帶進輿論戰</ReasonButton>
        <ReasonButton sm :reason="postWhy" data-link="post" @go="toPost">發一篇文（用掉 1 次）</ReasonButton>
      </div>
    </section>
  </aside>
</template>

<style scoped>
.hd { display: flex; gap: var(--space-3); align-items: start; }
.hd b { overflow-wrap: anywhere; }
.way { display: grid; gap: var(--space-3); padding-top: var(--space-3); border-top: 2px solid var(--line); }
.fg { display: flex; gap: var(--space-4); align-items: center; font-size: var(--fs-sm); flex-wrap: wrap; }
.risk { margin: 0; font-size: var(--fs-sm); }
.risk b { font-family: var(--mono); font-size: var(--fs-lg); }
.lines { margin: 0; padding-left: 1.2em; font-size: var(--fs-sm); color: var(--ink-2); }
.lines.hit { color: var(--warn); }
.inp { background: var(--bg-term); color: var(--ink); border: 0; box-shadow: inset 0 0 0 2px var(--line); padding: var(--space-3) var(--space-4); font: 600 var(--fs-sm) var(--font); min-width: 0; max-width: 100%; }
.vias { display: grid; gap: var(--space-2); }
.via { display: flex; gap: var(--space-3); align-items: flex-start; padding: var(--space-2) var(--space-3); background: var(--bg-2); cursor: pointer; }
.via.on { box-shadow: inset 3px 0 0 var(--ap); }
.via .tx { display: grid; gap: var(--space-1); min-width: 0; }
.via small { color: var(--ink-3); font-size: var(--fs-fine); line-height: 1.5; }
.links { display: flex; gap: var(--space-3); flex-wrap: wrap; }
</style>
