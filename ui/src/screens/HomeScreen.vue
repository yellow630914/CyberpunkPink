<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import StatusBar from '../components/StatusBar.vue'
import GridMap, { type CellView, type MapObject, type MapToken, type MapArea } from '../components/GridMap.vue'
import HereOptions from '../components/HereOptions.vue'
import Hint from '../components/Hint.vue'
import Tabs from '../components/Tabs.vue'
import ReasonButton from '../components/ReasonButton.vue'
import HomeHead from '../components/home/HomeHead.vue'
import HomeStats from '../components/home/HomeStats.vue'
import RoomsPanel from '../components/home/RoomsPanel.vue'
import FurniturePanel from '../components/home/FurniturePanel.vue'
import PeoplePanel from '../components/home/PeoplePanel.vue'
import BasesPanel from '../components/home/BasesPanel.vue'
import StashPanel from '../components/home/StashPanel.vue'
import ShopPanel from '../components/home/ShopPanel.vue'
import { pressE, type HereOption } from '../lib/here'
import { failText, lifeDialogOf } from '../lib/lifeView'
import { footOf, furnIcon, furnitureSet, homeCellOf, pointKey, roomTint, spotIn, stepToward, useOptions, walkableKind } from '../lib/homeView'
import { lastReport, useEngine } from '../stores/engine'
import { useUi } from '../stores/ui'
import type { Point } from '../data/types'

/**
 * 家園地圖（UI 第 12 節、規則 3）：和地下城、子網同一個格子地圖元件。畫面只編排：格子、位置、放不放得下、用途、舒適度、儲物、住戶、機率、能不能做與原因
 * 全是引擎 features/home 的（stores/engine 的 `home` 轉接）。走路時點地板或方向鍵走、E 做這一格；擺設時點家具選取、轉向（R）、移動、收起，從側欄擺新的；
 * 拿著家具時游標下的預覽每移一格問一次引擎的 placeCheck：綠的放得下，紅的直接寫出原因。人的標記站哪一格是畫面的動畫（引擎只說這個時段他在哪一間）。
 */
const e = useEngine()
const ui = useUi()
const router = useRouter()

type Placing =
  | { kind: 'new'; item: string; stack?: string; name: string; w: number; h: number; rot: 0 | 90 | 180 | 270 }
  | { kind: 'pending'; uid: string; item: string; name: string; w: number; h: number; rot: 0 | 90 | 180 | 270 }
  | { kind: 'move'; uid: string; item: string; name: string; w: number; h: number; rot: 0 | 90 | 180 | 270 }
const mode = ref<'walk' | 'build'>(e.home.inside() ? 'walk' : 'build')
const sideTab = ref('rooms')
const selected = ref<string | null>(null)
const placing = ref<Placing | null>(null)
const hover = ref<Point | null>(null)
const lastReason = ref<string | null>(null)
const stashOpen = ref(false)

// ---- 引擎給的 ----
const inside = computed(() => e.home.inside())
const grid = computed(() => e.home.grid())
const bases = computed(() => e.home.bases())
const baseId = computed(() => inside.value?.base ?? e.home.baseId())
const cur = computed(() => bases.value.find((b) => b.id === baseId.value) ?? null)
const layout = computed(() => (baseId.value ? e.home.layout(baseId.value) : null))
/** 店面的分頁（三級的住處）：一樓店面那張圖的 id（引擎的 shopSheetOf）；不是三級是 null */
const shopSheet = computed(() => (baseId.value ? e.shop.sheet(baseId.value) : null))
/** 地圖畫哪一張：人在家裡面就是他站的那一張；不在家裡、開著店面的分頁時畫一樓店面那一張（前場與後場）；其餘是第一張 */
const sheet = computed(() => layout.value?.sheets.find((s) => s.id === (inside.value ? grid.value?.sheet : sideTab.value === 'shop' ? shopSheet.value : null)) ?? layout.value?.sheets[0] ?? null)
const order = computed(() => Object.keys(layout.value?.rooms ?? {}))
const furn = computed(() => (baseId.value ? e.home.furniture(baseId.value) : []).filter((f) => f.sheet === sheet.value?.id))
const mePos = computed<Point | null>(() => (inside.value && grid.value ? { x: grid.value.at[0], y: grid.value.at[1] } : null))
const sizeText = computed(() => (sheet.value ? `${sheet.value.w} × ${sheet.value.h}` : null))
/** 家在引擎裡的格子：站在家的地圖裡用引擎的 gridView（看過的、站的位置），不在家裡就畫版面的原樣 */
const kindAt = (x: number, y: number): string | null => (inside.value && grid.value && grid.value.sheet === sheet.value?.id ? grid.value.cells[y]?.[x] ?? null : sheet.value?.kinds[y]?.[x] ?? null)

function cellView(x: number, y: number): CellView {
  return homeCellOf(kindAt(x, y), sheet.value?.zones[y]?.[x], order.value)
}
/** 房間（引擎的 roomsView）：名字、用途、地板格（tiles）與外框（rects）都是引擎的答案，畫面只畫 */
const roomRows = computed(() => e.home.rooms(baseId.value ?? undefined))
const areas = computed<MapArea[]>(() => {
  const sh = sheet.value
  if (!sh) return []
  return roomRows.value.flatMap((r) => {
    const rect = r.rects.find((x) => x.sheet === sh.id)
    if (!rect) return []
    const tint = roomTint(order.value, r.zone)
    return [{ id: r.zone, x: rect.x, y: rect.y, w: rect.w, h: rect.h, label: r.name, sub: r.use?.name ?? '', ...(tint ? { color: tint } : {}) }]
  })
})

// ---- 家具與預覽 ----
const rotated = (p: Placing) => footOf(p.w, p.h, p.rot)
const placeReq = (p: Placing, at: Point) => ({
  ...(baseId.value ? { base: baseId.value } : {}),
  ...(p.kind === 'new' ? { item: p.item, ...(p.stack ? { stack: p.stack } : {}) } : p.kind === 'pending' ? { pending: p.uid } : { uid: p.uid }),
  ...(sheet.value ? { sheet: sheet.value.id } : {}), x: at.x, y: at.y, rot: p.rot,
})
const ghostCheck = computed(() => (placing.value && hover.value ? e.home.placeCheck(placeReq(placing.value, hover.value)) : null))
const ghost = computed<MapObject | null>(() => {
  const p = placing.value
  const at = hover.value
  if (!p || !at || !ghostCheck.value) return null
  const fp = rotated(p)
  const ok = ghostCheck.value.ok
  return { id: 'ghost', x: at.x, y: at.y, w: fp.w, h: fp.h, label: ok ? p.name : ghostCheck.value.reason, ghost: ok ? 'ok' : 'bad' }
})
const ghostReason = computed(() => (ghostCheck.value && !ghostCheck.value.ok ? ghostCheck.value.reason : null))
const objects = computed<MapObject[]>(() => {
  const out: MapObject[] = furn.value
    .filter((f) => !(placing.value?.kind === 'move' && placing.value.uid === f.uid))
    .map((f) => ({ id: f.uid, x: f.x, y: f.y, w: f.w, h: f.h, label: f.name, icon: furnIcon(f.funcs), rot: f.rot, selected: selected.value === f.uid, ...(f.fixed ? { tone: 'var(--ram)' } : {}) }))
  if (ghost.value) out.push(ghost.value)
  return out
})
const selFurn = computed(() => furn.value.find((f) => f.uid === selected.value) ?? null)
const furnAt = (p: Point) => furn.value.find((f) => p.x >= f.x && p.x < f.x + f.w && p.y >= f.y && p.y < f.y + f.h) ?? null

function startPlace(p: Omit<Placing, 'rot'>) {
  mode.value = 'build'
  selected.value = null
  lastReason.value = null
  placing.value = { ...p, rot: 0 } as Placing
  hover.value = hover.value ?? mePos.value ?? { x: 1, y: 1 }
}
function startMove() {
  const f = selFurn.value
  if (!f) return
  placing.value = { kind: 'move', uid: f.uid, item: f.item, name: f.name, w: f.w, h: f.h, rot: f.rot }
  // 方塊的寬高是已經轉過的：移動時從它現在的轉向開始，預覽的大小用原本的（沒轉）寬高
  const d = e.home.def(f.item)
  if (d) placing.value = { ...placing.value, w: d.w, h: d.h }
  hover.value = { x: f.x, y: f.y }
}
async function rotate() {
  if (placing.value) { placing.value = { ...placing.value, rot: ((placing.value.rot + 90) % 360) as 0 | 90 | 180 | 270 }; return }
  if (!selFurn.value) return
  const r = await e.home.rotate(selFurn.value.uid, baseId.value ? { base: baseId.value } : {})
  lastReason.value = r.status === 'applied' ? null : (r.reason ?? '轉不過去。')
  if (r.status !== 'applied') ui.toast(`轉不過去：${lastReason.value}`, 'warn')
}
async function putAway() {
  const f = selFurn.value
  if (!f) return
  const r = await e.home.pickUp(f.uid, baseId.value ? { base: baseId.value } : {})
  if (r.status !== 'applied') { lastReason.value = r.reason ?? '收不起來。'; ui.toast(lastReason.value, 'warn'); return }
  ui.toast(`${f.name}收進背包了。`)
  selected.value = null
}
/** 擺設時 R 轉向、Esc 取消；處理掉的鍵標成 defaultPrevented，全域快捷鍵（R 名冊、Esc 選單）就不再接。 */
function onKey(ev: KeyboardEvent) {
  if (mode.value !== 'build' || ui.stack.length) return
  const t = ev.target as HTMLElement | null
  if (t?.closest?.('input, textarea, select')) return
  if (ev.key === 'r' || ev.key === 'R') { ev.preventDefault(); void rotate() }
  if (ev.key === 'Escape' && placing.value) { ev.preventDefault(); placing.value = null; lastReason.value = null }
}
async function putDown(at: Point) {
  const p = placing.value
  if (!p) return
  const req = placeReq(p, at)
  const r = p.kind === 'move' ? await e.home.move(req as never) : await e.home.place(req)
  if (r.status !== 'applied') { lastReason.value = r.reason ?? '放不下。'; ui.toast(lastReason.value, 'warn'); return }
  ui.toast(lastReport(r)?.outcome.summary ?? `${p.name}擺好了。`)
  lastReason.value = null
  placing.value = null
}

// ---- 走路 ----
function go(to: [number, number] | 'north' | 'south' | 'east' | 'west') {
  if (!inside.value) { ui.toast('你不在家裡面，先回家。', 'warn'); return }
  const r = e.world.walk(to)
  if (!r.ok) ui.toast(r.reason ?? '現在走不了。', 'warn')
}
function onCell(p: Point) {
  if (mode.value === 'walk') { go([p.x, p.y]); return }
  if (placing.value) { void putDown(p); return }
  selected.value = furnAt(p)?.uid ?? null
}
function onObject(id: string) {
  if (mode.value === 'walk') { const f = furn.value.find((x) => x.uid === id); if (f) ui.toast(`${f.name}：切到「擺設」才能動它。`); return }
  if (placing.value) return
  selected.value = id
}
/** 鍵盤：走路時方向鍵或 WASD 走一格、E 做這一格；擺設時方向鍵移動游標、E 放下或選取。 */
function onStep(d: Point) {
  if (mode.value === 'walk') { go(d.x > 0 ? 'east' : d.x < 0 ? 'west' : d.y > 0 ? 'south' : 'north'); return }
  const cur0 = hover.value ?? mePos.value ?? { x: 1, y: 1 }
  const sh = sheet.value
  hover.value = { x: Math.max(0, Math.min((sh?.w ?? 1) - 1, cur0.x + d.x)), y: Math.max(0, Math.min((sh?.h ?? 1) - 1, cur0.y + d.y)) }
}
function onEnter() {
  if (mode.value === 'build') { if (hover.value) onCell(hover.value); return }
  const msg = pressE(hereOpts.value)
  if (msg) ui.toast(msg, 'warn')
}
const switchMode = (m: string) => { mode.value = m as 'walk' | 'build'; placing.value = null; selected.value = null; lastReason.value = null }

// ---- 這裡：大門、家具旁邊的入口 ----
async function exitHome() {
  const r = await e.home.exit()
  const why = failText(r, '現在出不去。')
  if (why) { ui.toast(why, 'warn'); return }
  void router.push('/')
}
async function enterHome() {
  const r = await e.home.enter()
  const why = failText(r, '現在進不去。')
  if (why) ui.toast(why, 'warn')
  else mode.value = 'walk'
}
async function sleepInBed() {
  const r = await e.rest.sleep('home')
  const why = failText(r, '現在睡不了。')
  if (why) ui.toast(why, 'warn')
  else ui.toast(lastReport(r)?.outcome.summary ?? '睡了一覺。')
}
async function solo() {
  const why = await e.scene.soloAtHome()
  if (why) ui.toast(why, 'warn')
}
/** 每個入口做不成的原因：問的是各功能自己的引擎函式（睡覺、組裝、動刀、潛入）；格式、能不能做、錢都不在這裡判斷 */
const useReason = (id: string): string | null => {
  switch (id) {
    case 'sleep': return e.rest.sleepBlock()
    case 'craft': return e.craft.makers().find((m) => m.id === 'self')?.block ?? null
    case 'surgery': return e.body.clinicGate()
    case 'dive': return e.dive.view().diving ? null : e.dive.options().block
    case 'shop': return e.shop.shiftBlock(e.shop.view(baseId.value ?? undefined)?.hours[0] ?? 2, baseId.value ?? undefined)
    default: return null
  }
}
function runUse(id: string) {
  switch (id) {
    case 'sleep': void sleepInBed(); break
    case 'stash': stashOpen.value = true; break
    case 'channel': ui.openRoot('channel'); break
    case 'craft': ui.openRoot('craft'); break
    case 'surgery': ui.openRoot('clinic'); break
    case 'shop': sideTab.value = 'shop'; break
    case 'dive': if (e.net.view()) void router.push('/subnet'); else ui.openRoot('dive'); break
  }
}
const hereOpts = computed<HereOption[]>(() => {
  if (mode.value !== 'walk' || !inside.value || !grid.value) return []
  const out: HereOption[] = []
  for (const u of grid.value.here.uses) {
    if (u.id === 'home.exit') out.push({ id: u.id, name: u.name, reason: u.block, exit: true, run: () => { void exitHome() } })
    else { const d = lifeDialogOf(u.id); if (d) out.push({ id: u.id, name: u.name, reason: u.block, run: () => ui.openRoot(d.name, d.props) }) }
  }
  out.push(...useOptions(e.home.uses(), { reason: useReason, run: (id) => runUse(id) }))
  // 臥室、工作間的小動作（M4 的既有畫面）：獨處一個人待一會、自己染色
  const ids = new Set(e.home.uses().map((u) => u.id))
  if (ids.has('sleep')) out.push({ id: 'solo', name: '獨處', sub: '一個人待一會（單人的成人場景）', run: () => { void solo() } })
  if (ids.has('craft')) out.push({ id: 'dye', name: '自己染色', sub: '每個顏色一份染料', run: () => ui.openRoot('dye', { where: 'home', place: '家・工作間' }) })
  return out
})
const hereName = computed(() => {
  const g = grid.value
  if (!g) return null
  if (g.here.marker?.mark === 'E') return '大門'
  return g.here.zone ? layout.value?.rooms[g.here.zone]?.name ?? null : null
})

// ---- 人的標記（動畫；引擎只說這個時段在哪一間，V47） ----
const blocked = computed(() => furnitureSet(furn.value))
const peopleRows = computed(() => (inside.value && baseId.value ? e.home.people(baseId.value)?.people ?? [] : []))
const targets = computed(() => {
  const out: Record<string, { at: Point; label: string; kind: MapToken['kind']; title: string }> = {}
  const sh = sheet.value
  if (!sh) return out
  const taken = new Set<string>(mePos.value ? [pointKey(mePos.value)] : [])
  for (const p of peopleRows.value) {
    if (!p.room) continue
    const cells = (roomRows.value.find((r) => r.zone === p.room)?.tiles ?? []).filter((t) => t.sheet === sh.id).map((t) => ({ x: t.x, y: t.y }))
    const id = `${p.kind}:${p.npc ?? p.job ?? p.name}`
    const at = spotIn(cells, blocked.value, id, taken)
    if (!at) continue
    taken.add(pointKey(at))
    out[id] = { at, label: p.name.slice(0, 1), kind: p.kind === 'visitor' ? 'visitor' : p.kind === 'staff' ? 'staff' : 'resident', title: `${p.name}・${p.room_name ?? ''}` }
  }
  return out
})
const shown = ref<Record<string, Point>>({})
watch(targets, (t) => {
  const next: Record<string, Point> = {}
  for (const id of Object.keys(t)) next[id] = shown.value[id] ?? t[id]!.at
  shown.value = next
}, { immediate: true })
let ticker: ReturnType<typeof setInterval> | null = null
const open = (p: Point): boolean => {
  const k = kindAt(p.x, p.y)
  return walkableKind(k) && !blocked.value.has(pointKey(p)) && !(mePos.value && mePos.value.x === p.x && mePos.value.y === p.y)
}
onMounted(() => {
  ticker = setInterval(() => {
    const sh = sheet.value
    if (!sh) return
    let changed = false
    const next = { ...shown.value }
    for (const [id, t] of Object.entries(targets.value)) {
      const from = next[id]
      if (!from || (from.x === t.at.x && from.y === t.at.y)) continue
      const step = stepToward(from, t.at, (p) => open(p) && !Object.entries(next).some(([o, q]) => o !== id && q.x === p.x && q.y === p.y), sh.w, sh.h)
      next[id] = step ?? t.at
      changed = true
    }
    if (changed) shown.value = next
  }, 220)
  window.addEventListener('keydown', onKey, true)
})
onBeforeUnmount(() => { if (ticker) clearInterval(ticker); window.removeEventListener('keydown', onKey, true) })
const tokens = computed<MapToken[]>(() => {
  const out: MapToken[] = Object.entries(targets.value).map(([id, t]) => ({ id, x: (shown.value[id] ?? t.at).x, y: (shown.value[id] ?? t.at).y, label: t.label, kind: t.kind, title: t.title }))
  if (mePos.value) out.push({ id: 'me', x: mePos.value.x, y: mePos.value.y, label: '你', kind: 'me' })
  return out
})
</script>

<template>
  <div class="screen">
    <StatusBar back :title="`家園${cur ? `：${cur.name}` : ''}`" />
    <div class="home">
      <section class="panel cut pad mapp">
        <div class="mh">
          <Tabs :model-value="mode" :tabs="[{ id: 'walk', label: '走路', disabled: !inside }, { id: 'build', label: '擺設' }]" @update:model-value="switchMode" @blocked="ui.toast('你不在家裡面，先回家才能走動。', 'warn')" />
          <span v-if="sizeText" class="k" data-map-size>{{ sizeText }}</span>
          <Hint title="家園地圖">走路：點地板，你會照最短的路走過去；走到大門或家具旁邊，側欄「這裡」列出能做的事（黃框、帶 E 的是預設，按 E 做它，大門是出門）。住戶與訪客自己走動。擺設：點家具選取，可以轉向（R）、移動、收起；從右欄背包裡的家具擺新的，預覽綠色是放得下、紅色是放不下並寫出原因。鍵盤：方向鍵或 WASD 走一格（擺設時移動游標），E 互動或放下；不必先點地圖。擺設不用站在家裡。</Hint>
        </div>
        <div v-if="!layout || !sheet" class="empty-note" data-no-layout>{{ cur ? `${cur.name}的這一級還沒有畫好地圖。` : '你現在沒有住處。' }}</div>
        <GridMap v-else :w="sheet.w" :h="sheet.h" :cell="cellView" :objects="objects" :tokens="tokens" :areas="areas" :max-cell="62" label="家園的格子地圖"
          @cell="onCell" @object="onObject" @hover="(p) => (hover = p)" @step="onStep" @enter="onEnter" />
        <div v-if="!inside && layout" class="outside" data-outside>
          <span>你不在家裡面，只能擺設。走到住處的設施上，「這裡」會列出「回家」。</span>
          <ReasonButton sm :reason="e.home.enterBlock()" data-enter @go="enterHome">回家</ReasonButton>
        </div>
        <div v-if="mode === 'build'" class="buildbar" data-buildbar>
          <template v-if="placing">
            <span class="tag hot">擺放：{{ placing.name }}</span>
            <button type="button" class="btn sm" data-rotate @click="rotate">轉向（R）</button>
            <button type="button" class="btn sm" @click="placing = null; lastReason = null">取消</button>
            <span v-if="ghostReason || lastReason" class="blocking" data-ghost-reason>{{ ghostReason || lastReason }}</span>
          </template>
          <template v-else-if="selFurn">
            <span class="tag hot">{{ selFurn.name }}</span>
            <button type="button" class="btn sm" data-rotate @click="rotate">轉向（R）</button>
            <button type="button" class="btn sm" data-move @click="startMove">移動</button>
            <ReasonButton sm :reason="e.home.pickUpBlock(selFurn.uid)" data-pick-up @go="putAway">收起</ReasonButton>
            <span v-if="lastReason" class="blocking">{{ lastReason }}</span>
          </template>
          <span v-else class="k">點一件家具選取，或從右欄擺一件新的。</span>
        </div>
      </section>

      <aside class="side">
        <HomeHead v-if="cur" :base="cur" :size="sizeText" @tab="(id) => (sideTab = id)" />
        <section v-if="mode === 'walk'" class="panel cut pad" data-home-here>
          <p class="h">這裡<template v-if="hereName">：{{ hereName }}</template></p>
          <HereOptions v-if="hereOpts.length" :options="hereOpts" />
          <div v-else class="empty-note">走到大門或家具旁邊（床、箱子、工作台、接入艙……），這裡會列出能做的事。</div>
        </section>
        <StashPanel v-if="stashOpen && baseId" :base="baseId" @close="stashOpen = false" />
        <HomeStats v-if="baseId" :base="baseId" />
        <section class="panel cut pad">
          <Tabs v-model="sideTab" :tabs="[{ id: 'rooms', label: '房間' }, { id: 'bag', label: '家具' }, { id: 'people', label: '人' }, ...(shopSheet ? [{ id: 'shop', label: '店面' }] : []), { id: 'place', label: '住處' }]" />
          <RoomsPanel v-if="sideTab === 'rooms' && baseId" :base="baseId" :order="order" :selected="selected" @select="(uid) => { mode = 'build'; selected = uid; placing = null }" />
          <FurniturePanel v-else-if="sideTab === 'bag' && baseId" :base="baseId" :pending="cur?.pending ?? []" @place="startPlace" />
          <PeoplePanel v-else-if="sideTab === 'people' && baseId" :base="baseId" />
          <ShopPanel v-else-if="sideTab === 'shop' && baseId && shopSheet" :base="baseId" />
          <BasesPanel v-else-if="sideTab === 'place'" />
        </section>
      </aside>
    </div>
  </div>
</template>

<style scoped>
.screen { min-height: 100vh; display: flex; flex-direction: column; }
.home { flex: 1; display: grid; grid-template-columns: minmax(0, 1fr) 360px; gap: var(--space-4); padding: var(--space-4); align-items: start; }
.mh { display: flex; align-items: center; gap: var(--space-4); margin-bottom: var(--space-4); }
.mh .k { margin-left: auto; }
.buildbar { display: flex; gap: var(--space-3); align-items: center; flex-wrap: wrap; margin-top: var(--space-4); min-height: 34px; }
.outside { display: flex; gap: var(--space-3); align-items: center; flex-wrap: wrap; margin-top: var(--space-4); font-size: var(--fs-sm); color: var(--ink-3); }
.side { display: grid; gap: var(--space-4); min-width: 0; }
@media (max-width: 1100px) { .home { grid-template-columns: 1fr; } }
@media (max-width: 720px) { .home { padding: var(--space-3); } }
</style>
