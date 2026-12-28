import { computed, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import type { CellView, MapObject, MapToken, MapArea } from '../components/GridMap.vue'
import { pressE, type HereOption } from './here'
import { failText, lifeDialogOf, restReportOf, sleepChoices } from './lifeView'
import { footOf, furnIcon, homeCellOf, roomTint, useOptions } from './homeView'
import { gridTokens } from './peopleView'
import { ownReport, useEngine } from '../stores/engine'
import { useUi } from '../stores/ui'
import type { Point } from '../data/types'
import { isTouch } from './breakpoints'

/**
 * 家園在主畫面裡的狀態與動作（0az；UI.md 12 節）：家園不再是另開的全頁，和設施小地圖一樣放在主畫面的地圖區；
 * 這裡是原本 HomeScreen 的全部編排，拆給 `HomeMapPane`（左欄地圖區）與 `HomeSidePane`（右欄「這裡」）兩塊共用。
 * 畫面只編排：格子、位置、放不放得下、用途、舒適度、儲物、住戶、機率、能不能做與原因全是引擎 features/home 的（stores/engine 的 `home` 轉接）。
 * 走路時點地板或方向鍵走、E 做這一格；擺設時點家具選取、轉向（R）、移動、收起，從側欄擺新的；
 * 拿著家具時游標下的預覽每移一格問一次引擎的 placeCheck：綠的放得下，紅的直接寫出原因。人站哪一格是引擎給的（gridView().people，推導的）；畫面不挑格子、不用亂數。
 * 用手指點沒有滑鼠停留：第一下只把預覽移到那一格，再點同一格才放（方向鈕移過去的，按中間那顆就放）。
 * `shown`：人在家裡面，或是從工具列「家園」（H）打開擺設（不在家裡也能擺設）；`ui.homeOpen` 是後者的旗標，出門或回街上時關掉。
 */
export function useHomeBoard() {
const e = useEngine()
const ui = useUi()
const router = useRouter()
const shown = computed(() => e.home.inside() !== null || ui.homeOpen)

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
/** 點家具走到它旁邊、有事可做的次數（手機主畫面看它換到「這裡」） */
const arrived = ref(0)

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
  // 帶 Ctrl、Cmd、Alt 的組合是瀏覽器的（lib/keys 同一個規矩）
  if (!shown.value || mode.value !== 'build' || ui.stack.length || ev.ctrlKey || ev.metaKey || ev.altKey) return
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
  ui.toast(ownReport(r)?.outcome.summary ?? `${p.name}擺好了。`)
  lastReason.value = null
  placing.value = null
}

// ---- 走路 ----
function go(to: [number, number] | 'north' | 'south' | 'east' | 'west') {
  if (!inside.value) { ui.toast('你不在家裡面，先回家。', 'warn'); return }
  const r = e.world.walk(to)
  if (!r.ok) ui.toast(r.reason ?? '現在走不了。', 'warn')
}
/** 滑鼠移到哪一格；用手指點時瀏覽器會在點擊之前補一次，不能當成看過預覽 */
function onHover(p: Point | null) { if (!isTouch()) hover.value = p }
function onCell(p: Point) {
  if (mode.value === 'walk') { go([p.x, p.y]); return }
  const again = hover.value?.x === p.x && hover.value.y === p.y
  if (isTouch()) hover.value = p
  if (placing.value) { if (again || !isTouch()) void putDown(p); return }
  selected.value = furnAt(p)?.uid ?? null
}
/**
 * 走路模式點家具（0hs W10）：走到它旁邊（四個邊上最近、走得到的那一格；用法只在家具的四鄰格列，引擎的 hereUses），
 * 到了就說「這裡」能做什麼；不替玩家直接做（床是睡一覺，要選時數）。要搬動、轉向、收起它才需要切到擺設。
 */
function toFurniture(f: { name: string; x: number; y: number; w: number; h: number; uid: string }) {
  if (!inside.value || !mePos.value) { ui.toast('你不在家裡面，先回家。', 'warn'); return }
  const me = mePos.value
  const sides: Point[] = []
  for (let dx = 0; dx < f.w; dx++) sides.push({ x: f.x + dx, y: f.y - 1 }, { x: f.x + dx, y: f.y + f.h })
  for (let dy = 0; dy < f.h; dy++) sides.push({ x: f.x - 1, y: f.y + dy }, { x: f.x + f.w, y: f.y + dy })
  const open = (p: Point) => {
    const k = cellView(p.x, p.y).kind
    return (k === 'room' || k === 'door' || k === 'entrance') && !furnAt(p) && kindAt(p.x, p.y) !== null
  }
  const spots = sides.filter(open).sort((a, b) => Math.abs(a.x - me.x) + Math.abs(a.y - me.y) - (Math.abs(b.x - me.x) + Math.abs(b.y - me.y)))
  let reason: string | null = null
  let there = spots.some((p) => p.x === me.x && p.y === me.y)
  for (const p of there ? [] : spots) {
    const r = e.world.walk([p.x, p.y])
    if (r.ok) { there = mePos.value?.x === p.x && mePos.value?.y === p.y; break }
    reason = r.reason ?? null
  }
  if (!there) { ui.toast(reason ?? `走不到${f.name}旁邊。`, 'warn'); return }
  const n = hereOpts.value.filter((o) => !o.exit).length
  if (n > 0) arrived.value++
  ui.toast(n > 0 ? `你在${f.name}旁邊。「這裡」可以選要做什麼。` : `你在${f.name}旁邊，沒有什麼能用它做的。要搬動或轉向它，切到「擺設」。`)
}
function onObject(id: string) {
  if (mode.value === 'walk') { const f = furn.value.find((x) => x.uid === id); if (f) toFurniture(f); return }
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
  ui.homeOpen = false
}
async function enterHome() {
  const r = await e.home.enter()
  const why = failText(r, '現在進不去。')
  if (why) ui.toast(why, 'warn')
  else mode.value = 'walk'
}
async function sleepInBed(hours?: number) {
  const r = await e.rest.sleep('home', undefined, hours)
  const why = failText(r, '現在睡不了。')
  if (why) ui.toast(why, 'warn')
  else ui.toast((restReportOf(r.reports) ?? ownReport(r))?.outcome.summary ?? '睡了一覺。')
}
/** 沒有地圖時的「整理」：切到擺設、打開家具分頁；不判斷任何規則 */
function tidy() { mode.value = 'build'; sideTab.value = 'bag' }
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
/** 任務線的項目（引擎列在這一格的）：開它，擋下顯示引擎的原因；和街上同一個入口 */
async function openQuest(id: string) {
  const q = e.quest.useOf(id)
  if (q?.kind !== 'open') return
  const r = await e.quest.open(q.quest, q.node)
  if (r.status !== 'applied') ui.toast(r.reason ?? '現在做不了。', 'warn')
}
const hereOpts = computed<HereOption[]>(() => {
  if (mode.value !== 'walk' || !inside.value || !grid.value) return []
  const out: HereOption[] = []
  for (const u of grid.value.here.uses) {
    if (u.id === 'home.exit') out.push({ id: u.id, name: u.name, reason: u.block, exit: true, run: () => { void exitHome() } })
    else if (e.quest.useOf(u.id)?.kind === 'open') out.push({ id: u.id, name: u.name, reason: u.block, run: () => { void openQuest(u.id) } })
    else { const d = lifeDialogOf(u.id); if (d) out.push({ id: u.id, name: u.name, reason: u.block, run: () => ui.openRoot(d.name, d.props) }) }
  }
  // 睡一覺依時數展開（0ht；引擎的 sleepLengths：預設 4、6、8 小時，預設的排第一、E 做它）
  for (const o of useOptions(e.home.uses(), { reason: useReason, run: (id) => runUse(id) })) {
    if (o.id.startsWith('use:sleep:')) out.push(...sleepChoices(o, e.rest.lengths(), (h) => { void sleepInBed(h) }))
    else out.push(o)
  }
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

// ---- 人（引擎的 gridView().people：住戶、訪客、家務站哪一格是引擎推導的，不是畫面挑的） ----
/** 人在家裡面才有格子；擺設時人在別處（不在家裡）就沒有人的棋子，主角也不畫 */
const tokens = computed<MapToken[]>(() => (inside.value && grid.value && grid.value.sheet === sheet.value?.id ? gridTokens(grid.value.people, grid.value.at) : []))

// ---- 進出：進家（或打開擺設）時從走路／擺設起，離開時清掉選取與拿著的家具 ----
watch(shown, (on) => {
  placing.value = null; selected.value = null; lastReason.value = null; stashOpen.value = false
  if (on) { mode.value = e.home.inside() ? 'walk' : 'build'; sideTab.value = 'rooms' }
})
watch(() => e.home.inside() !== null, (inside) => { if (inside) mode.value = 'walk'; else if (shown.value) mode.value = 'build'; else ui.homeOpen = false })
// 在家裡按「家園」（H 或工具列；0hs W20）：走路與擺設來回切（原本在家裡設旗標沒有任何反應）；不在家裡（只是開著擺設）時照舊
watch(() => ui.homeKick, () => {
  if (!inside.value) return
  switchMode(mode.value === 'walk' ? 'build' : 'walk')
  ui.toast(mode.value === 'build' ? isTouch() ? '擺設：點家具選取。' : '擺設：點家具選取，R 轉向，Esc 取消；再按 H 回到走路。' : '回到走路。')
})
onMounted(() => window.addEventListener('keydown', onKey, true))
onBeforeUnmount(() => window.removeEventListener('keydown', onKey, true))
/** 沒住進家裡、只是打開擺設的時候，回到街上（地圖區換回街區圖） */
function closeBrowse() { ui.homeOpen = false }

return reactive({
  shown, mode, sideTab, selected, placing, hover, lastReason, stashOpen, arrived,
  inside, grid, bases, baseId, cur, layout, shopSheet, sheet, order, furn, mePos, sizeText, cellView, areas, objects, selFurn, ghostReason, tokens,
  hereOpts, hereName,
  startPlace, startMove, rotate, putAway, onCell, onHover, onObject, onStep, onEnter, switchMode, enterHome, sleepInBed, tidy, closeBrowse,
})
}
