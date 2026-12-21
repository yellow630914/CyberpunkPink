<script setup lang="ts">
import { computed, ref } from 'vue'
import Hint from './Hint.vue'
import Icon from './Icon.vue'
import ReasonButton from './ReasonButton.vue'
import MoneyTag from './MoneyTag.vue'
import { useEngine } from '../stores/engine'
import { useUi } from '../stores/ui'
import { useMapApi } from '../lib/mapApi'
import { LINE_KIND_ICON } from '../lib/facilityIcon'
import { legText, lineColors, lineFacts, stationLabel, stopLabel } from '../lib/mapView'

/**
 * 城市地圖的「城市」頁（0dt；UI.md 3.13 節）：不畫地理，把交通一次講清楚。
 * 一、查路線：選起點與終點，引擎（routeBetween）給最快的走法：搭哪條線、幾站、幾分、車資、在哪裡換車、哪一段要走路（灰色虛線）。
 * 二、線別卡：每條線一張（顏色、每站分鐘、車資、收款、掃橋、深夜停駛、環線），站排成直條；轉乘站標出可轉的線，沒去過的站虛線，
 *    和別條線的站隔壁、要走過去的畫灰色虛線。點一個站就是設成路線的起點（再點設成終點）。
 * 三、怎麼去：浮空計程車（每一站的車資與原因，引擎的 transitView.taxi）、自己開車、走路。
 * 路網、路線、車資、分鐘都是引擎的；這裡只排字。
 */
const emit = defineEmits<{ (e: 'done'): void }>()
const e = useEngine()
const ui = useUi()
const api = useMapApi()
const net = computed(() => api.network?.() ?? null)
/** 全程車資用哪種錢的圖示：每一段搭的線收什麼（線的 pay 是引擎的）；全都只收現金寫現金，全都收帳戶寫帳戶，混著的不畫圖示、寫 C$（0in） */
const planPay = computed<'acc' | 'cash' | null>(() => {
  const plan = answer.value?.plan
  if (!plan || !net.value) return null
  const pays = plan.legs.filter(l => l.kind === 'ride').map(l => net.value!.lines.find(x => x.id === (l as { line: string }).line)?.pay ?? [])
  if (!pays.length) return null
  if (pays.every(p => p.length > 0 && !p.includes('cred'))) return 'cash'
  if (pays.every(p => p.includes('cred'))) return 'acc'
  return null
})
const colors = computed(() => lineColors(net.value?.lines ?? []))
const taxi = computed(() => e.transit.view().taxi)
const from = ref<string>('')
const to = ref<string>('')
const answer = computed(() => (from.value && to.value && api.route ? api.route(from.value, to.value) : null))
/** 站的 key → 在哪些線上（轉乘標示與步行用）；同一塊街區同名的站視為同一站（引擎的 transfers 已經算好） */
const walkAt = computed(() => {
  const m = new Map<string, Array<{ key: string; name: string; minutes: number; blocks: number }>>()
  const names = new Map((net.value?.stations ?? []).map(s => [s.key, s.name]))
  for (const w of net.value?.walks ?? []) {
    const a = m.get(w.a) ?? []; a.push({ key: w.b, name: names.get(w.b) ?? w.b, minutes: w.minutes, blocks: w.blocks }); m.set(w.a, a)
    const b = m.get(w.b) ?? []; b.push({ key: w.a, name: names.get(w.a) ?? w.a, minutes: w.minutes, blocks: w.blocks }); m.set(w.b, b)
  }
  return m
})
/** 同一塊街區同名的站是同一個站（正式包的轉乘站是同一塊街區的兩個標記）：這種不再標成步行 */
const sameStop = (a: { block: string; name: string }, b: { block: string; name: string }) => a.block === b.block && a.name === b.name
function walksFor(stop: { key: string; block: string; name: string }) {
  const list = walkAt.value.get(stop.key) ?? []
  const info = new Map((net.value?.stations ?? []).map(s => [s.key, s]))
  const seen = new Set<string>()
  return list.filter(w => {
    const o = info.get(w.key)
    if (!o || sameStop(stop, o) || seen.has(`${o.block}:${o.name}`)) return false
    seen.add(`${o.block}:${o.name}`)
    return true
  })
}
/** 同一個站的兩個月台（同街區同名）在選單裡是一筆（0ih）：線卡上點到哪一個標記都換成那一筆的 key */
const canon = (key: string): string => net.value?.stations.find(s => s.keys.includes(key))?.key ?? key
function pickStop(raw: string) {
  const key = canon(raw)
  if (!from.value || (from.value && to.value)) { from.value = key; to.value = ''; return }
  if (key === from.value) return
  to.value = key
}
const stationName = (key: string) => net.value?.stations.find(s => s.key === key)?.name ?? ''
const hot = (key: string) => canon(key) === from.value || canon(key) === to.value
const kindIcon = (kind: string) => LINE_KIND_ICON[kind] ?? 'ic-fac_stop'

async function callTaxi(key: string) {
  const r = await e.transit.taxi(key)
  if (r.status !== 'applied') { ui.toast(r.reason ?? '叫不到車。', 'warn'); return }
  emit('done')
}
const taxiOpen = ref(false)
</script>

<template>
  <div class="ct" data-city-transit>
    <p v-if="!net" class="empty-note" data-net-missing>路網還沒有接上引擎，這一頁暫時沒有內容。</p>
    <template v-else>
      <section class="panel cut pad route" data-route>
        <p class="h">查路線<Hint title="查路線">選起點與終點，或直接點下面各線卡片上的站（第一下是起點，第二下是終點）。遊戲會算出最快的走法，包括搭哪幾條線、換車、走路、幾分鐘與車資；停駛的線不搭。</Hint></p>
        <div class="pick">
          <label>從<select v-model="from" data-route-from><option value="">選起點</option><option v-for="s in net.stations" :key="s.key" :value="s.key">{{ stationLabel(s) }}</option></select></label>
          <label>到<select v-model="to" data-route-to><option value="">選終點</option><option v-for="s in net.stations" :key="s.key" :value="s.key">{{ stationLabel(s) }}</option></select></label>
        </div>
        <div v-if="answer && answer.plan" class="plan" data-route-plan>
          <p class="sum"><b>約 {{ answer.plan.minutes }} 分</b><span>車資 <MoneyTag v-if="planPay" :kind="planPay" :amount="answer.plan.fare" :size="13" /><template v-else>C${{ answer.plan.fare }}（各段收的錢不同）</template></span><span>換車 {{ answer.plan.transfers }} 次</span></p>
          <ol class="legs">
            <li v-for="(l, i) in answer.plan.legs" :key="i" class="leg" :class="l.kind" :style="l.kind === 'ride' ? { '--lc': colors[l.line] } : undefined" data-leg>
              <i class="bar" />{{ legText(l) }}
            </li>
          </ol>
        </div>
        <p v-else-if="answer" class="why" data-route-why>{{ answer.reason }}</p>
        <p v-else-if="from" class="t-fine">起點：{{ stationName(from) }}。再選終點。</p>
      </section>

      <div class="cards" data-lines>
        <section v-for="l in net.lines" :key="l.id" class="panel cut line" :class="{ shut: !l.open }" :style="{ '--lc': colors[l.id] }" data-line :data-id="l.id">
          <header class="lh">
            <Icon :id="kindIcon(l.kind)" :size="26" fit />
            <div class="ln"><b>{{ l.name }}</b><small class="t-fine">{{ l.kindName }}・{{ l.stops.length }} 站</small></div>
            <span v-if="!l.open" class="tag shut" :title="l.reason ?? undefined">停駛中</span>
          </header>
          <p class="facts"><span v-for="f in lineFacts(l)" :key="f" class="chip">{{ f }}</span></p>
          <p v-if="l.reason" class="why">{{ l.reason }}</p>
          <ol class="stops">
            <li v-for="s in l.stops" :key="s.key + s.id" class="stop" :class="{ seen: s.visited, hot: hot(s.key), xfer: s.transfers.length > 0 }" data-stop>
              <button type="button" class="sb" :aria-pressed="hot(s.key)" @click="pickStop(s.key)">
                <i class="pt" />
                <span class="nm">{{ stopLabel(s) }}</span>
                <small class="t-fine">{{ s.districtName ?? '' }}<template v-if="!s.visited">・沒去過</template></small>
                <small class="mn t-fine">{{ s.minutes }} 分</small>
              </button>
              <p v-if="s.transfers.length" class="xf t-fine" data-transfer>可轉 <b v-for="t in s.transfers" :key="t.line" :style="{ color: colors[t.line] }">{{ t.name }}</b></p>
              <p v-for="w in walksFor(s)" :key="w.key" class="walk t-fine" data-walk>走路 約 {{ w.minutes }} 分 → {{ w.name }}</p>
            </li>
          </ol>
        </section>
      </div>

      <section class="panel cut pad how" data-how>
        <p class="h">怎麼去</p>
        <div class="modes">
          <div class="mode" data-mode="taxi">
            <p class="mh"><Icon id="ic-fac_stop" :size="22" fit /><b>浮空計程車</b></p>
            <p class="t-fine">只去搭車上過或下過的車站，車資只收帳戶（<MoneyTag kind="acc" :amount="e.money.cred" :size="12" />），照距離與目的地物價算，約 {{ taxi.minutes }} 分鐘，出發與抵達各擲一次事件。</p>
            <p v-if="taxi.reason" class="why">{{ taxi.reason }}</p>
            <button type="button" class="btn sm" data-taxi-toggle :aria-expanded="taxiOpen" @click="taxiOpen = !taxiOpen">{{ taxiOpen ? '收起' : `看每一站的車資（${taxi.destinations.length} 站）` }}</button>
            <div v-if="taxiOpen" class="taxis">
              <div v-for="d in taxi.destinations" :key="d.key" class="trow" data-taxi>
                <span class="tn"><b>{{ d.name }}</b><small class="t-fine">{{ d.districtName ?? '' }}{{ d.kinds.length ? `・${d.kinds.join('、')}` : '' }}・{{ d.km }} 公里</small></span>
                <ReasonButton sm :reason="d.reason" @go="callTaxi(d.key)">叫車 <MoneyTag kind="acc" :amount="d.fare" :size="12" /></ReasonButton>
              </div>
            </div>
          </div>
          <div class="mode" data-mode="drive">
            <p class="mh"><Icon id="ic-fac_garage" :size="22" fit /><b>自己開車</b></p>
            <p class="t-fine">不付錢，時間看車。到「區域」頁選一塊街區，右欄有「自己開車」。</p>
          </div>
          <div class="mode" data-mode="walk">
            <p class="mh"><i class="wk" /><b>走路</b></p>
            <p class="t-fine">關掉地圖，在街區圖上走到出口那一格就是隔壁的街區。線別卡上灰色虛線是兩個站之間要走過去的路。</p>
          </div>
          <div class="mode" data-mode="train">
            <p class="mh"><Icon id="ic-fac_metro" :size="22" fit /><b>地鐵、輕軌、巴士、渡輪</b></p>
            <p class="t-fine">走到街區圖上的車站，按 E 選這條線的一站。</p>
          </div>
        </div>
      </section>
    </template>
  </div>
</template>

<style scoped>
.ct { display: grid; gap: var(--space-4); min-width: 0; }
.route .pick { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: var(--space-3); margin-top: var(--space-3); }
.route label { display: grid; gap: var(--space-2); font-size: var(--fs-label); font-weight: 800; color: var(--ink-2); min-width: 0; }
.route select { width: 100%; min-width: 0; padding: var(--space-3); background: var(--bg-2); color: var(--ink); border: 1px solid var(--line-2); border-radius: 4px; font: inherit; min-height: 40px; }
.plan { margin-top: var(--space-4); }
.sum { display: flex; flex-wrap: wrap; gap: var(--space-2) var(--space-5); align-items: center; margin: 0 0 var(--space-3); }
.legs { list-style: none; margin: 0; padding: 0; display: grid; gap: var(--space-3); }
.leg { position: relative; padding-left: var(--space-5); font-size: var(--fs-sm); overflow-wrap: anywhere; }
.leg .bar { position: absolute; left: 0; top: 2px; bottom: 2px; width: 5px; border-radius: 3px; background: var(--lc, var(--ln-walk)); }
.leg.walk .bar { background: repeating-linear-gradient(to bottom, var(--ln-walk) 0 5px, transparent 5px 9px); }
.why { color: var(--warn); font-size: var(--fs-sm); font-weight: 700; margin: var(--space-2) 0 0; }
.cards { display: grid; grid-template-columns: repeat(auto-fill, minmax(260px, 1fr)); gap: var(--space-4); align-items: start; }
.line { padding: var(--space-4); border-top: 6px solid var(--lc); min-width: 0; }
.line.shut { opacity: .75; }
.lh { display: flex; align-items: center; gap: var(--space-3); }
.ln { display: grid; min-width: 0; flex: 1; }
.ln b { font-size: var(--fs-card); color: var(--lc); }
.facts { display: flex; flex-wrap: wrap; gap: var(--space-2); margin: var(--space-3) 0; }
.chip { font-size: var(--fs-fine); padding: var(--space-1) var(--space-3); border-radius: 999px; background: var(--bg-2); color: var(--ink-2); }
.stops { list-style: none; margin: var(--space-3) 0 0; padding: 0 0 0 var(--space-2); position: relative; }
.stops::before { content: ""; position: absolute; left: 11px; top: 14px; bottom: 14px; width: 4px; background: var(--lc); border-radius: 2px; }
.stop { position: relative; }
.sb { display: grid; grid-template-columns: 22px minmax(0, 1fr) auto; grid-template-areas: "pt nm mn" ". sub ."; align-items: center; column-gap: var(--space-3); width: 100%; text-align: left; background: none; border: 0; color: var(--ink); font: inherit; padding: var(--space-2) var(--space-2) var(--space-2) 0; cursor: pointer; min-height: 40px; border-radius: 4px; }
.sb:hover { background: var(--bg-2); }
.pt { grid-area: pt; width: 14px; height: 14px; margin-left: var(--space-2); border-radius: 50%; border: 3px dashed var(--lc); background: var(--bg-term); position: relative; z-index: 1; box-sizing: border-box; }
.stop.seen .pt { background: var(--lc); border-style: solid; }
.stop.xfer .pt { width: 20px; height: 20px; margin-left: 0; border: 4px solid var(--ink); background: var(--bg-term); }
.nm { grid-area: nm; font-weight: 800; font-size: var(--fs-sm); overflow-wrap: anywhere; }
.sb small:nth-of-type(1) { grid-area: sub; }
.mn { grid-area: mn; color: var(--ink-3); }
.stop.hot .sb { background: color-mix(in srgb, var(--lc) 22%, var(--bg-2)); box-shadow: inset 0 0 0 2px var(--lc); }
.xf { margin: 0 0 var(--space-2) calc(var(--space-7) - var(--space-1)); color: var(--ink-2); }
.xf b { margin-right: var(--space-3); }
.walk { margin: 0 0 var(--space-2) calc(var(--space-7) - var(--space-1)); color: var(--ln-walk); border-left: 3px dashed var(--ln-walk); padding-left: var(--space-3); }
.how .modes { display: grid; grid-template-columns: repeat(auto-fill, minmax(240px, 1fr)); gap: var(--space-4); margin-top: var(--space-3); }
.mode { background: var(--bg-2); padding: var(--space-4); border-radius: 6px; min-width: 0; }
.mh { display: flex; align-items: center; gap: var(--space-3); margin: 0 0 var(--space-2); }
.wk { width: 22px; height: 0; border-top: 4px dashed var(--ln-walk); }
.taxis { display: grid; gap: var(--space-2); margin-top: var(--space-3); }
.trow { display: flex; justify-content: space-between; align-items: center; gap: var(--space-3); }
.tn { display: grid; min-width: 0; }
.tag.shut { color: var(--warn); }
@media (max-width: 520px) { .route .pick { grid-template-columns: minmax(0, 1fr); } }
</style>
