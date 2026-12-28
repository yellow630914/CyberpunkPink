<script setup lang="ts">
import { withoutGradeMark } from '../../lib/gearView'
import { computed, ref, watch } from 'vue'
import ItemSlot from '../../components/ItemSlot.vue'
import GradeBadge from '../../components/GradeBadge.vue'
import SplitView from '../../components/SplitView.vue'
import Hint from '../../components/Hint.vue'
import ReasonButton from '../../components/ReasonButton.vue'
import AvatarEditor from '../../components/scene/AvatarEditor.vue'
import ItemInfo from '../../components/ItemInfo.vue'
import { ownReport, useEngine } from '../../stores/engine'
import { useUi } from '../../stores/ui'
import { dyeOfColors } from '../../lib/craftView'
import { hasMarks } from '../../lib/outsideView'
import { LEGAL_NAME, grade, brokenText, bumpScript, candidateLine, constructLines, deckSlot, pieceSlot, skinSlot, slotRows, slotsText, withWornSkin } from '../../lib/deckView'

/**
 * 角色的「內海」分頁（UI 8.2 節，ITEMS 11.9 節、CYBERSPACE 4.2、4.3 節）：甲板、構裝槽、帶著的腳本、SKIN；右欄是網內的數字。
 * 這裡只編排：讀 store 的 deck（引擎 features/deck 的 deckView 與衍生數值）、呼叫它的動作。槽數、能不能裝、為什麼不能、
 * RAM 與防護都是引擎的答案，原因直接顯示引擎寫的那一句；裝與卸各花時間（引擎的 deck_rule），戰鬥中與網內的行程進行中整頁唯讀。
 */
const eng = useEngine()
const ui = useUi()

const lock = computed(() => eng.deck.lock())
/** 潛入中（0hv C9）：甲板、構裝與腳本唯讀，SKIN 可以換、顏色可以染（使用者 2026-12-10 裁決；DIVE_ALLOW 放行 gear.dye） */
const diving = computed(() => eng.dive.view().diving)
const view = computed(() => eng.deck.view())
const nums = computed(() => eng.deck.numbers())
const sync = computed(() => eng.deck.sync())
const deck = computed(() => view.value?.deck ?? null)
/** 上一場留下的內海重創（ext.net_broken）：哪幾件構裝破損、傷害骰少幾顆（v0.1.6 S4） */
const broken = computed(() => brokenText(eng.deck.actor ? eng.state.actors[eng.deck.actor]?.ext.net_broken : undefined, (id) => eng.contentName('construct', id) ?? id))
const rows = computed(() => (view.value ? slotRows(view.value) : []))
/** 軟珊瑚留下的外觀變化（M6-deep-seas）：有記號才列重設；能不能做（要在 SKIN 店、不在深海）是引擎的 resetShapeBlock */
const shaped = computed(() => hasMarks(eng.deep.view()))
async function resetShape() {
  const r = await eng.deep.resetShape()
  if (r.status !== 'applied' && r.reason) ui.toast(r.reason, 'warn')
  else if (ownReport(r)?.outcome.summary) ui.toast(ownReport(r)!.outcome.summary)
}

// ---- 帶潛（把裝著的構裝借給沒有甲板的隊友；能不能借、原因、一次借幾槽都是引擎的） ----
const borrowed = computed(() => (eng.deck.actor ? eng.deck.lend.borrowedOf(eng.deck.actor) : null))
const lentNow = computed(() => eng.deck.lend.now())
const mates = computed(() => eng.deck.lend.mates())
const lendOn = computed(() => !!deck.value?.has && deck.value.source !== 'borrowed')
const toPick = ref<string | null>(null)
const idsPick = ref<string[] | null>(null)
const target = computed(() => toPick.value ?? lentNow.value?.to ?? mates.value[0]?.id ?? null)
const chosen = computed(() => idsPick.value ?? lentNow.value?.ids ?? [])
/** 借得出去的候選：甲板上現在生效的構裝（快駭程式也列，引擎會說它不能借）加上已經借出去的那幾件（整份換掉時可以再選） */
const lendRows = computed(() => {
  const own = (view.value?.equipped ?? []).map((x) => ({ id: x.piece.id, name: x.piece.name, size: x.piece.size as number | null }))
  const out = lentNow.value ? lentNow.value.ids.map((id, i) => ({ id, name: lentNow.value!.names[i]!, size: null as number | null })) : []
  return [...own, ...out].map((r) => ({ ...r, why: target.value ? eng.deck.lend.block(target.value, [r.id]) : null }))
})
const lendWhy = computed(() => (!target.value ? '隊伍裡沒有可以帶的人。' : !chosen.value.length ? '先點要借出去的構裝。' : eng.deck.lend.block(target.value, chosen.value)))
const recallWhy = computed(() => (lentNow.value ? eng.deck.lend.block(lentNow.value.to, []) : '現在沒有借出去的構裝。'))
const toggle = (id: string) => { const now = chosen.value; idsPick.value = now.includes(id) ? now.filter((x) => x !== id) : [...now, id] }
const matePick = (id: string) => { toPick.value = id; idsPick.value = null }
function lend() { if (target.value) say(eng.deck.lend.set(target.value, chosen.value), '借出去了。'); idsPick.value = null }
function recall() { if (lentNow.value) say(eng.deck.lend.set(lentNow.value.to, []), '收回來了。'); idsPick.value = null }

/** 選到的槽（格的編號）；新甲板或裝卸之後，選到的格不見了就回到沒選 */
const sel = ref<number | null>(null)
watch(() => view.value?.cells.length, () => { if (sel.value !== null && sel.value >= (view.value?.cells.length ?? 0)) sel.value = null })
const selCell = computed(() => (sel.value === null ? null : view.value?.cells[sel.value] ?? null))
const selPiece = computed(() => (selCell.value?.piece ? view.value!.equipped.find((e) => e.piece.id === selCell.value!.piece!.id) ?? null : null))
const selEntry = computed(() => (selPiece.value ? eng.deck.construct(selPiece.value.piece.id) : undefined))
const pick = (i: number, c: { reserved?: boolean }) => { if (c.reserved) { ui.toast('這一槽被專屬構裝佔掉了。', 'warn'); return } sel.value = i }

const say = (why: string | null, ok?: string) => { if (why) ui.toast(why, 'warn'); else if (ok) ui.toast(ok) }
const swapNote = '（裝與卸都要花一點時間）'
const reasonOf = (own: string | null) => lock.value ?? own
/** 卸下的原因：引擎的 removeBlock（借來的槽也在裡面：和裝上同一句「借來的槽不能自己換，要請某人收回去」）；進行中的活動擋住時先說那一句 */
const removeWhy = (own: string | null) => reasonOf(own)
const install = (item: string) => say(eng.deck.install(item), '裝上了。')
const remove = (item: string) => { say(eng.deck.remove(item), '卸下了。'); sel.value = null }

// ---- 腳本 ----
const scriptRows = computed(() => {
  const v = view.value
  if (!v) return []
  const list = eng.deck.scriptList()
  return v.scripts.available.map((a) => {
    const now = list.find((s) => s.item === a.item)?.qty ?? 0
    return { ...a, now, plusWhy: now >= a.have ? '背包裡沒有更多了。' : eng.deck.scriptsBlock(bumpScript(list, a.item, 1)), minusWhy: now <= 0 ? '沒有帶這一種。' : null }
  })
})
const bump = (item: string, by: 1 | -1) => say(eng.deck.scripts(bumpScript(eng.deck.scriptList(), item, by)))

// ---- SKIN ----
// 沒有甲板時引擎的 skins[].worn 全是 false，穿著以引擎 wornSkin（ext.deck.skin）為準（0ac）
const skins = computed(() => withWornSkin(view.value?.skins ?? [], eng.deck.wornSkin()))
const worn = computed(() => skins.value.find((s) => s.worn) ?? null)

// ---- 掃橋看得到 ----
const legal = computed(() => (view.value?.equipped ?? []).map((e) => ({ name: e.piece.name, legal: eng.deck.construct(e.piece.id)?.legal ?? 'free' })).filter((x) => x.legal !== 'free'))
</script>

<template>
  <SplitView class="net" nested bare-main>
    <div class="netcol">
    <div class="panel cut pad">
      <p v-if="lock" class="blocking" data-testid="deck-lock">{{ lock }}甲板、構裝與腳本唯讀。<template v-if="diving">SKIN 可以換，顏色也可以染。</template></p>
      <p class="h">甲板<Hint>有甲板才有 RAM。甲板決定構裝槽有幾格與防火牆強度；構裝體佔兩格。換甲板時，裝不下的構裝會退回背包。</Hint></p>
      <div v-if="deck?.has" class="dh">
        <ItemSlot :item="deckSlot({ item: deck.deck!, name: deck.name!, grade: deck.grade })" size="md" inert />
        <div>
          <div class="k" data-deck-source :data-source="deck.source">{{ deck.source === 'rental' ? '租來的甲板' : deck.source === 'borrowed' ? '借來的甲板' : '腦的甲板' }}</div>
          <h3 :style="{ color: `var(--g${deck.grade})` }">{{ deck.name }}</h3>
          <div class="chips"><GradeBadge :grade="grade(deck.grade)" /><span class="tag">構裝槽 {{ deck.slotsTotal }}</span><span class="tag">防火牆 {{ deck.firewall }}</span></div>
          <ItemInfo :id="deck.deck!" fold data-deck-info />
          <p v-if="borrowed" class="t-fine warn-t" data-borrowed>{{ borrowed.fromName }}帶你潛，這幾槽是借來的：不能自己換，也不能帶腳本與快駭程式。要請{{ borrowed.fromName }}收回去。</p>
        </div>
      </div>
      <div v-else class="nodeck" data-testid="no-deck">沒有甲板：沒有 RAM、不能在網內戰鬥</div>
      <div v-if="view?.decks.some((d) => !d.current)" class="swap">
        <p class="h">背包裡的甲板<Hint>換上新甲板之後，原本那一副會留在背包。</Hint></p>
        <div class="list">
          <div v-for="d in view.decks.filter((x) => !x.current)" :key="d.uid" class="row">
            <span class="ic"><ItemSlot :item="deckSlot(d)" size="sm" inert /></span>
            <span class="nm">{{ d.name }}<small>{{ d.grade }} 級・槽 {{ d.slots }}・防火牆 {{ d.firewall }}</small><ItemInfo :id="d.item" fold data-bagdeck-info /></span>
            <ReasonButton sm :pri="!reasonOf(d.block)" :reason="reasonOf(d.block)" @go="say(eng.deck.equip(d.uid), '換好甲板了。')">裝上</ReasonButton>
          </div>
        </div>
      </div>

      <p v-if="broken" class="warn-t" data-net-broken>{{ broken }}</p>
      <p class="h mt">構裝槽 {{ view ? slotsText(view) : '0' }}<Hint>構裝與快駭程式共用同一排槽。{{ swapNote }}</Hint></p>
      <div v-if="!deck?.has" class="cgrid" data-testid="slots-empty">
        <ItemSlot v-for="i in 4" :key="i" :item="null" slot-icon="ic-net_weapon" label="空" inert />
      </div>
      <div v-else class="cgrid" data-testid="slots">
        <ItemSlot v-for="r in rows" :key="r.cell.index" :item="r.item" slot-icon="ic-net_weapon" :label="r.label" show-name :selected="sel === r.cell.index" :class="{ reserved: r.cell.reserved, cont: r.cell.continued }" :data-cell="r.cell.index" :data-reveal="r.cell.reserved ? undefined : ''" :data-reserved="r.cell.reserved ? 1 : undefined" @select="pick(r.cell.index, r.cell)" />
      </div>

      <div v-if="deck?.has && selCell" class="swap" data-testid="slot-detail">
        <template v-if="selPiece">
          <div class="kv"><span>{{ withoutGradeMark(selPiece.piece.name, selPiece.piece.grade) }}</span><b><GradeBadge :grade="grade(selPiece.piece.grade)" /></b></div>
          <p v-if="selEntry?.desc" class="desc" data-construct-desc>{{ selEntry.desc }}</p>
          <div v-for="l in constructLines(selEntry, (id) => eng.contentName('weapon_class', id))" :key="l[0]" class="kv"><span>{{ l[0] }}</span><b>{{ l[1] }}</b></div>
          <ItemInfo :id="selPiece.piece.id" fold data-construct-info />
          <p v-if="selPiece.note" class="warn-t note" data-testid="over-note">{{ selPiece.note }}</p>
          <div class="go"><ReasonButton sm :reason="removeWhy(selPiece.removeBlock)" data-remove @go="remove(selPiece.piece.id)">卸下</ReasonButton></div>
        </template>
        <template v-else>
          <p class="h">背包裡裝得上的<Hint>變灰的裝不上，點了會說明原因。{{ swapNote }}</Hint></p>
          <div v-if="!view?.candidates.length" class="empty-note">背包裡沒有構裝或快駭程式。</div>
          <div class="list">
            <div v-for="c in view?.candidates" :key="c.item" class="row" :class="{ 'is-unavailable': !!reasonOf(c.block) }" :data-cand="c.item">
              <span class="ic"><ItemSlot :item="pieceSlot(c.piece)" size="sm" inert /></span>
              <span class="nm">{{ c.piece.name }}<small>{{ candidateLine(c) }}</small><small v-if="c.block" class="why">{{ c.block }}</small><small v-if="c.note" class="why" data-cand-note>{{ c.note }}</small><ItemInfo :id="c.item" fold data-cand-info /></span>
              <ReasonButton sm :pri="!reasonOf(c.block)" :reason="reasonOf(c.block)" @go="install(c.item)">裝上</ReasonButton>
            </div>
          </div>
        </template>
      </div>

      <template v-if="lendOn">
        <p class="h mt" data-lend-head>帶潛<Hint>把甲板上裝著的構裝借給沒有甲板的隊友，對方就能跟你進內海。對方會使用你這副甲板的等級與防火牆，槽數就是你借出的槽數。借出去的那幾件你自己不能用；快駭程式不能借。收回來之後，才能再借給別人。</Hint></p>
        <p v-if="lentNow" class="t-fine" data-lent-now>借給{{ lentNow.toName }}：{{ lentNow.names.join('、') }}，{{ lentNow.slots }} 槽。</p>
        <p v-if="!mates.length" class="empty-note" data-lend-nomate>隊伍裡沒有別人。</p>
        <div v-else class="mates" data-lend-mates>
          <button v-for="m in mates" :key="m.id" type="button" class="mate" :class="{ on: target === m.id }" :aria-pressed="target === m.id" :data-mate="m.id" @click="matePick(m.id)">
            {{ m.name }}<small>{{ m.deck === 'borrowed' ? `借來的${m.fromName ? `（${m.fromName}帶）` : ''}` : m.deck === 'own' ? '自己有甲板' : '沒有甲板' }}</small>
          </button>
        </div>
        <div class="list" data-lend-rows>
          <div v-for="r in lendRows" :key="r.id" class="row two" :class="{ 'is-unavailable': !!r.why }" :data-lend-row="r.id">
            <span class="nm">{{ r.name }}<small v-if="r.size">佔 {{ r.size }} 槽</small><small v-if="r.why" class="why">{{ r.why }}</small></span>
            <button type="button" class="btn sm" :class="{ pri: chosen.includes(r.id) }" :aria-pressed="chosen.includes(r.id)" :aria-disabled="r.why ? 'true' : undefined" :data-lend-pick="r.id" @click="r.why ? ui.toast(r.why, 'warn') : toggle(r.id)">{{ chosen.includes(r.id) ? '借' : '不借' }}</button>
          </div>
          <p v-if="!lendRows.length" class="empty-note">甲板上沒有裝著的構裝。</p>
        </div>
        <div class="go left">
          <ReasonButton sm pri :reason="lendWhy" data-lend @go="lend">借出去</ReasonButton>
          <ReasonButton v-if="lentNow" sm :reason="recallWhy" data-recall @go="recall">收回來</ReasonButton>
        </div>
      </template>

      <p class="h mt">腳本・帶 {{ view?.scripts.carried.reduce((n, s) => n + s.qty, 0) ?? 0 }}／{{ view?.scripts.limit ?? 0 }}<Hint>快駭程式是一次性的，不佔構裝槽；能帶幾支有上限（標題寫的是已帶幾支／上限）。戰鬥中用掉的，會從背包扣除。沒有甲板就不能帶。</Hint></p>
      <div v-if="!scriptRows.length" class="empty-note">背包裡沒有腳本。</div>
      <div class="list" data-testid="scripts">
        <div v-for="s in scriptRows" :key="s.item" class="row two">
          <span class="nm">{{ s.name }}<small>背包 {{ s.have }}・帶著 {{ s.now }}</small><ItemInfo :id="s.item" fold data-script-info /></span>
          <span class="step">
            <ReasonButton sm :reason="reasonOf(s.minusWhy)" @go="bump(s.item, -1)">−</ReasonButton>
            <ReasonButton sm :reason="reasonOf(s.plusWhy)" @go="bump(s.item, 1)">＋</ReasonButton>
          </span>
        </div>
      </div>

      <p class="h mt">SKIN・{{ view?.skins.length ?? 0 }} 套<Hint>這是化身的穿著，只影響外觀；背包裡有那件衣物才穿得上。戰鬥中不能換。</Hint></p>
      <div v-if="!view?.skins.length" class="empty-note">背包裡沒有 SKIN。</div>
      <div class="cgrid" data-testid="skins">
        <ItemSlot v-for="s in skins" :key="s.item" :item="skinSlot(s)" slot-icon="ic-skin" show-name :selected="s.worn" :label="s.worn ? '穿著' : undefined" :dye="dyeOfColors(eng.dye.colorsOf(s.item))" :unavailable="s.worn ? null : s.block" @select="s.worn ? null : say(eng.deck.skin(s.item), '換好 SKIN 了。')" />
      </div>
      <ItemInfo v-for="s in skins" :id="s.item" :key="`si-${s.item}`" fold :label="`${s.name}・詳細`" data-skin-info />
      <div class="go left"><ReasonButton sm :reason="worn ? null : '沒有穿著的 SKIN。'" data-open-dye @go="ui.open('dye', { uid: worn!.item, where: 'net', place: '化身編輯' })">染 SKIN 的顏色</ReasonButton></div>
    </div>
    <AvatarEditor />
    <div v-if="shaped" class="go left" data-reset-shape-row><ReasonButton sm :reason="eng.deep.resetShapeBlock()" data-reset-shape @go="resetShape">重設塑形（SKIN 店）</ReasonButton></div>
    </div>

    <template #detail>
      <p class="h">網內的數字<Hint>這裡的數值全部是遊戲算出來的衍生數值（甲板、技能、義體加進去之後的結果）。外觀不會改變數值。</Hint></p>
      <div class="kv"><span>RAM 上限</span><b data-stat="ram_max">{{ nums.ramMax }}</b></div>
      <div class="kv"><span>RAM 回復</span><b data-stat="ram_regen">每回合 {{ nums.ramRegen }}</b></div>
      <div class="kv"><span>防護<Hint>裝著的防護構裝中，數值最高的那一件。</Hint></span><b data-stat="net_guard">{{ nums.guard }}</b></div>
      <div class="kv"><span>防火牆</span><b data-stat="deck_firewall">{{ nums.firewall }}</b></div>
      <div class="kv"><span>感載上限</span><b data-stat="load_cap">{{ nums.loadCap }}</b></div>
      <div class="kv"><span>承受層數</span><b data-stat="afterglow_cap">{{ nums.layers }}</b></div>
      <p v-if="!nums.hasDeck" class="empty-note">沒有甲板：沒有 RAM。</p>
      <p class="h mt">同步檔位<Hint>顯示你能開到的最高一檔，以及更高的幾檔為什麼開不了。</Hint></p>
      <div v-if="sync" data-testid="sync">
        <div v-for="x in sync.gears" :key="x.id" class="kv" :class="{ 'is-unavailable': !x.ok }"><span>{{ x.name }}</span><b>{{ x.ok ? (x.id === sync.cap ? '開得到（最高）' : '開得到') : x.why.join('') }}</b></div>
      </div>
      <p class="h mt">掃橋看得到<Hint>掃橋時，可以讀到甲板裡存了什麼。</Hint></p>
      <div v-if="!legal.length" class="empty-note">甲板裡都是自由的東西。</div>
      <div v-for="d in legal" :key="d.name" class="kv"><span>{{ d.name }}</span><b class="warn-t">{{ LEGAL_NAME[d.legal] ?? d.legal }}</b></div>
    </template>
  </SplitView>
</template>

<style scoped>
.netcol { display: grid; gap: var(--space-4); min-width: 0; }
.dh { display: grid; grid-template-columns: 64px 1fr; gap: var(--space-4); align-items: center; }
.dh h3 { margin: var(--space-1) 0 var(--space-2); font-size: var(--fs-section); }
.nodeck { padding: var(--space-5) var(--space-4); border: 1px dashed var(--line-2); color: var(--ink-3); font-size: var(--fs-sm); font-weight: 700; }
.mt { margin-top: var(--space-5); }
.cgrid { display: grid; grid-template-columns: repeat(auto-fill, minmax(84px, 1fr)); gap: var(--space-4); }
.swap { margin-top: var(--space-4); padding: var(--space-4); background: var(--bg-2); }
.list { display: grid; gap: var(--space-3); }
.row { display: grid; grid-template-columns: auto minmax(0, 1fr) auto; gap: var(--space-4); align-items: center; }
.row .ic { width: 56px; }
.row .nm { display: grid; gap: var(--space-1); font-size: var(--fs-sm); font-weight: 800; min-width: 0; }
.row .nm small { color: var(--ink-3); font-weight: 600; font-size: var(--fs-xs); }
.row .nm small.why { color: var(--warn); }
.row.two { grid-template-columns: minmax(0, 1fr) auto; }
.step { display: inline-flex; gap: var(--space-3); }
.note { font-size: var(--fs-sm); margin: var(--space-3) 0; }
.desc { margin: 0 0 var(--space-3); color: var(--ink-2); font-size: var(--fs-sm); line-height: 1.6; }
.reserved { opacity: .6; }
.mates { display: flex; flex-wrap: wrap; gap: var(--space-2); margin-bottom: var(--space-3); }
.mate { display: grid; text-align: left; padding: var(--space-2) var(--space-4); background: var(--bg-2); border: 0; color: var(--ink); font: 800 var(--fs-sm) var(--font); cursor: pointer; box-shadow: inset 0 0 0 2px var(--g3); }
.mate.on { box-shadow: inset 0 0 0 3px var(--a); }
.mate small { color: var(--ink-3); font-size: var(--fs-tiny); font-weight: 600; }
.row.is-unavailable { opacity: .75; }
.cont { opacity: .7; }
.blocking { margin: 0 0 var(--space-4); }
@media (max-width: 480px) { .cgrid { grid-template-columns: repeat(3, minmax(0, 1fr)); } }
</style>
