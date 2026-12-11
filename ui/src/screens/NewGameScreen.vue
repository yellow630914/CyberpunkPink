<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, reactive, ref, shallowRef, watch } from 'vue'
import { useRouter } from 'vue-router'
import StatusBar from '../components/StatusBar.vue'
import Hint from '../components/Hint.vue'
import ReasonButton from '../components/ReasonButton.vue'
import RuleFields from '../components/RuleFields.vue'
import KnobRow from '../components/creation/KnobRow.vue'
import { KNOB_KEYS, KNOBS, knobText, type KnobKey } from '../lib/creationKnobs'
import MoneyTag from '../components/MoneyTag.vue'
import LifepathStep from '../components/creation/LifepathStep.vue'
import CyberStep from '../components/creation/CyberStep.vue'
import AbilitiesStep from '../components/creation/AbilitiesStep.vue'
import GearStep from '../components/creation/GearStep.vue'
import WorldReport from '../components/WorldReport.vue'
import ReasonText from '../components/ReasonText.vue'
import { useEditor } from '../stores/editor'
import { readPrefs, writePrefs } from '../lib/packStore'
import { ITEM_KINDS, originCard } from '../lib/originCard'
import { excludedTotal, moveId, playerRows } from '../lib/packView'
import { makeRunId } from '../lib/runId'
import type { WorldPack, LoadReport } from '@engine/src'
import { useGame } from '../stores/game'
import { useEngine, type StartKind, type WorldKind } from '../stores/engine'
import { useSettings } from '../stores/settings'
import { useUi } from '../stores/ui'
import type { AttrId } from '@engine/src'
import {
  LOOKS, LOOK_GROUPS, BUILD_FIGURE, BODY_DETAILS, DETAIL_NONE, QUICK_STARTS,
} from '../data/creation'
import { fmtMod } from '../lib/creation'
import { pruneBodyPicks, randomBodyPicks, type BodyOptionsFor } from '../lib/bodyPick'
import { FILTER_ROWS, GENDER_OPTIONS, rulesFromUi } from '../lib/engineView'
import { PRONOUN_OF_GENDER } from '@engine/src/features/director'
import { unavailable } from '../lib/unavailable'
import PerkList from '../components/creation/PerkList.vue'
import StartMoney from '../components/creation/StartMoney.vue'
import { clearDraft, readDraft, writeDraft, type CreationSnapshot } from '../lib/creationDraft'
import { demoDefault } from '../lib/demoDefault'
import { worldDefault } from '../lib/worldDefault'
import { DEMO_MECH_ENCOUNTER } from '../data/demo/mech'
import type { CreationDraft, CreationLook } from '@engine/src/features/creation'

/**
 * 開新局與建角（UI 第 14 節、樣稿 docs/mockups/title.html 的「新遊戲」與 workshop.html 的「建角」）。
 * 先選世界、再設內容篩選（關掉的題材不出現在建角的選項裡），再建角十步；每一步都可以回頭改，最後一頁是總覽。
 * 下拉選單為主，自由輸入為輔。年齡是硬界線：低於 18 時「下一步」不能按。
 */
const router = useRouter()
const g = useGame()
const e = useEngine()
const st = useSettings()
const ui = useUi()

type StepId = 'world' | 'filter' | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10
const STEPS: Array<{ id: StepId; name: string }> = [
  { id: 'world', name: '世界' }, { id: 'filter', name: '內容篩選' },
  { id: 1, name: '基本資料' }, { id: 2, name: '出身' }, { id: 3, name: '屬性' }, { id: 4, name: '基本功' }, { id: 5, name: '生命軌跡' },
  { id: 6, name: '橋與義體' }, { id: 7, name: '特質' }, { id: 8, name: '技能' }, { id: 9, name: '錢與裝備' }, { id: 10, name: '難度與存檔規則' },
]
/** 建到一半重新整理：把暫存的草稿讀回來（0ap U5；lib/creationDraft.ts）。沒有草稿是 null，一切照原本的預設 */
const restored: CreationSnapshot | null = readDraft()
/** 還原用：把暫存的值蓋到一個 reactive 物件上（先清空再放，避免舊的鍵留著） */
function replaceInto<T extends object>(target: T, src: Record<string, unknown>): void {
  for (const k of Object.keys(target)) delete (target as Record<string, unknown>)[k]
  Object.assign(target, src)
}
const stepIdx = ref(restored ? Math.min(restored.stepIdx, STEPS.length - 1) : 0)
const step = computed(() => STEPS[stepIdx.value].id)
/** 第 N 步的編號：和上方分頁的數字一樣（世界、內容篩選在編號之前，不編號；0ap U3） */
const stepLabel = computed(() => (typeof step.value === 'number' ? `第 ${step.value} 步／共 10 步・${STEPS[stepIdx.value].name}` : `${STEPS[stepIdx.value].name}（開始建角之前）`))

// ---- 世界 ----
// 世界包存在瀏覽器（IndexedDB，不進存檔；UI 15.3）。預設只有內建的世界；勾了的玩家的包照順序疊上去（後面的蓋前面的）。
// 載入報告是引擎的（另建一個引擎試載入：不動現在的這一局）；離開「世界」頁、開始時才真的用這一組包重建世界（Game.setPacks）。
const ed = useEditor()
const bag = shallowRef<Map<string, WorldPack>>(new Map())
const chosen = ref<string[]>([])
/** 清單的順序：勾了的在前（照疊的順序），沒勾的接在後面 */
const rows = computed(() => {
  const all = [...bag.value.values()]
  const on = chosen.value.map(id => bag.value.get(id)).filter((p): p is WorldPack => !!p)
  return [...on, ...all.filter(p => !chosen.value.includes(p.id))]
})
const chosenPacks = computed(() => chosen.value.map(id => bag.value.get(id)).filter((p): p is WorldPack => !!p))
/** 這一局載哪個世界（預設正式基本世界；示意世界是介面自帶的那一份，示意模式的捷徑只在它上面）。選了就先換引擎：建角的選項讀的是現在的引擎 */
const worldKind = ref<WorldKind>(restored?.world ?? worldDefault())
// 還原草稿時先把引擎換成草稿當時的世界：出身、技能這些清單讀的是現在的引擎，id 才對得上
if (restored && restored.world !== e.worldKind) e.pickWorld(restored.world)
function pickWorld(k: WorldKind): void {
  worldKind.value = k
  e.pickWorld(k)
  check()
}
/** 內建世界的載入報告（規則包與基本世界各套了幾筆、有沒有被剔除的；開新局之前就看得到） */
const builtinRows = computed(() => { void e.state; return e.report.packs.filter(p => p.role !== 'player') })
const builtinOk = computed(() => builtinRows.value.every(p => p.status === 'ok' && p.excluded.length === 0 && p.problems.length === 0))
const preview = shallowRef<{ report?: LoadReport; error?: string }>({})
const rowOf = (id: string) => playerRows(preview.value.report ?? { packs: [], warnings: [], rounds: 1 }).find(r => r.id === id)
const entriesOf = (p: WorldPack): number => Object.values(p.content ?? {}).reduce((n, l) => n + (Array.isArray(l) ? l.length : 0), 0)
async function loadBag(): Promise<void> {
  await ed.refreshList().catch(() => undefined)
  bag.value = new Map((await ed.storedPacks()).map(p => [p.id, p]))
  const want = readPrefs().selected ?? []
  chosen.value = want.filter(id => bag.value.has(id))
  check()
}
/** 載入報告：選完（或按「檢查」）之後自動跑 */
function check(): void {
  preview.value = chosenPacks.value.length ? e.previewPacks(chosenPacks.value, worldKind.value) : {}
}
function toggle(id: string): void {
  chosen.value = chosen.value.includes(id) ? chosen.value.filter(x => x !== id) : [...chosen.value, id]
  writePrefs({ selected: chosen.value })
  check()
}
function shift(id: string, d: -1 | 1): void {
  chosen.value = moveId(chosen.value, id, d)
  writePrefs({ selected: chosen.value })
  check()
}
/** 從檔案匯入：存進瀏覽器（同 id 覆蓋，撞到內建的換 id），問題照引擎的說 */
async function importPack(ev: Event): Promise<void> {
  const f = (ev.target as HTMLInputElement).files?.[0]
  if (!f) return
  const r = ed.importText(f.name, await f.text())
  ;(ev.target as HTMLInputElement).value = ''
  if (!r.pack) { ui.toast(r.problems[0]?.msg ?? '這份讀不進來。', 'warn'); ed.clearImport(); return }
  const id = await ed.commitImport('replace', false)
  if (!id) return
  await loadBag()
  if (!chosen.value.includes(id)) toggle(id)
  ui.toast(r.ok ? `匯入了「${r.pack.name}」。` : `匯入了「${r.pack.name}」，有 ${r.problems.length} 個問題：${r.problems[0]!.msg}`, r.ok ? 'info' : 'warn')
}
const skippedNote = computed(() => (preview.value.report ? excludedTotal(preview.value.report) : 0))
onMounted(() => { e.pickWorld(worldKind.value); void loadBag() })
// 離開畫面沒有開局：把原本那一局換回來（開局成功時引擎已放手）
onBeforeUnmount(() => e.releaseWorld())

// ---- 1 基本資料 ----
const basic = reactive<Record<string, string>>({
  name: '', gender: 'female', pronoun: '她', view: '第二人稱', age: '24',
  height: '160～169 公分', build: '勻稱', posture: '步子大、手臂擺得穩', voice: '溫潤低緩', skin: '小麥色',
  eyeShape: '有神的雙眼皮', eyes: '褐', lips: '厚而飽滿', mark: '沒有',
  hair: '耳下的短髮', hairColor: '黑', hairTexture: '一般',
  chest: DETAIL_NONE, waist: DETAIL_NONE, hips: DETAIL_NONE, legs: DETAIL_NONE, feet: DETAIL_NONE, hands: DETAIL_NONE,
  looks: '', background: '',
})
if (restored) Object.assign(basic, restored.basic)
/** 外觀的一格現在用不到（例：沒有獸化時的「派別」）：灰掉、不能選（UI.md 1.1 節）。 */
const lookOff = (f: { needs?: { k: string; not: string } }) => !!f.needs && basic[f.needs.k] === f.needs.not
/** 隨機：身形、臉與眼、髮、細節抽自 LOOK_GROUPS；十四欄與私處抽自引擎給的選項（看目前的性別）。 */
function randomLooks() {
  const pick = <T,>(xs: readonly T[]): T => xs[Math.floor(Math.random() * xs.length)]
  for (const grp of LOOK_GROUPS) for (const f of grp.fields) basic[f.k] = pick(f.opts)
  for (const d of BODY_DETAILS) basic[d.k] = pick(d.opts)
  Object.assign(bodyPick, randomBodyPicks(bodyOptionsFor, pick))
  for (const g of derived.value.private.groups) { privPick[`${g.key}_size`] = pick(g.size); privPick[`${g.key}_shape`] = pick(g.shape) }
  privPick.detail = pick(['', ...derived.value.private.detail])
}
/** 身材帶不在畫面上選：照體型帶（CHARACTER 1.1 節） */
const figureOf = (build: string) => BUILD_FIGURE[build] ?? '勻稱'
const NAMES = ['凜', '小穗', '阿海', '影', '朔夜', '千秋', '小滿', '晴']
function randomName() { basic.name = NAMES[Math.floor(Math.random() * NAMES.length)] }

// ---- 2 出身 ----
// 引擎的資料：屬性、基本功、出身、特質（id 是引擎的；顯示用 name）。出身的字（名稱、說明、身分、住處、白給、建議組合）全讀引擎現在的 origin（lib/originCard.ts）。
e.creation.previewRules(rulesFromUi(st.s))
watch(() => [st.s.difficulty, ...KNOB_KEYS.map((k) => st.s[k]), ...FILTER_ROWS.map((r) => st.s[r.k])], () => e.creation.previewRules(rulesFromUi(st.s)))
const lim = computed(() => e.creation.limits)
// 這幾份清單是現在這個引擎的內容：「世界」頁換了世界（pickWorld）就跟著換，所以是 computed、看 e.worldKind（UI-formal-2）
const live = <T,>(f: () => T) => computed(() => { void e.worldKind; return f() })
const eAttrs = live(() => e.creation.attributes)
const eSkills = live(() => e.creation.skills)
const eOrigins = live(() => e.creation.origins)
const ePerks = live(() => e.creation.perks.filter(p => p.category !== 'origin'))
const skillName = (id: string) => eSkills.value.find(s => s.id === id)?.name ?? id
const attrName = (id: string) => eAttrs.value.find(a => a.id === id)?.name ?? id
const ageBlock = (raw: string) => e.creation.ageBlock(raw)

const originId = ref(restored?.originId && eOrigins.value.some(o => o.id === restored.originId) ? restored.originId : 'hive')
const eo = computed(() => eOrigins.value.find(o => o.id === originId.value)!)
const originSkillId = computed(() => Object.keys(eo.value.skill_bonus)[0] ?? '')
const origin = computed(() => {
  const perk = e.creation.perks.find(p => p.id === eo.value.perk)
  const card = originCard(eo.value, id => ITEM_KINDS.map(k => e.contentName(k, id)).find(n => n !== undefined), e.creation.startFurniture(eo.value.id))
  return { ...card, favor: ov.value.favor, partner: ov.value.roster.map(r => r.name).join('、'), trait: { name: perk?.name ?? '', effect: perk?.desc ?? '' } }
})
/** 出身給畫面顯示的名字（勢力的 id 與短名、開場名冊的 id 與名字）：問引擎 */
const ov = computed(() => e.creation.originView(originId.value) ?? { favor: [], favorValue: 0, roster: [] })
/** 好感給哪個勢力：勢力的 id */
const favor = ref<string>(restored?.favor || (e.creation.originView(originId.value)?.favor[0]?.id ?? ''))
function pickOrigin(id: string) {
  // 換出身時，前一個出身的建議組合（按「出身的建議組合」放進來的橋、義體、裝備）拿掉，不帶著別的出身的東西開局（0hj）
  const prev = id !== originId.value ? eOrigins.value.find(o => o.id === originId.value)?.suggested : undefined
  if (prev) {
    gear.value = gear.value.filter(g => !(prev.gear ?? []).some(s => s.id === g.id))
    cyber.value = cyber.value.filter(c => !(prev.cyber ?? []).some(s => s.blueprint === c.blueprint && s.side === c.side))
    if (prev.bridge !== undefined && bridge.value === prev.bridge) bridge.value = undefined
  }
  originId.value = id; favor.value = e.creation.originView(id)?.favor[0]?.id ?? ''
}
const genderName = computed(() => GENDER_OPTIONS.find(o => o.id === basic.gender)?.name ?? basic.gender)

// ---- 3 屬性 ----
const attrs = reactive<Partial<Record<AttrId, number>>>({ body: 12, reflex: 15, tech: 8, intellect: 13, resolve: 10, charm: 14 })
const attrBonus = reactive<Partial<Record<AttrId, number>>>({ resolve: 2 })
if (restored) { replaceInto(attrs, restored.attrs); replaceInto(attrBonus, restored.attrBonus) }
const totals = computed(() => e.creation.attrTotals(attrs, attrBonus))
const budget = computed(() => e.creation.attrBudget(attrBonus))
const freeLeft = computed(() => budget.value.left)
const attrMod = (v: number) => e.creation.attrMod(v)
/** 每一項的下拉只列還沒被別項選走的數字（加上它自己現在的值）。 */
function freeValues(self: AttrId): number[] {
  const pool = [...lim.value.attrArray]
  for (const a of eAttrs.value) if (a.id !== self && attrs[a.id as AttrId] !== undefined) { const i = pool.indexOf(attrs[a.id as AttrId]!); if (i >= 0) pool.splice(i, 1) }
  return pool
}
const attrStepBlock = (a: AttrId, d: 1 | -1) => e.creation.attrStepBlock(attrs, attrBonus, a, d)
/** ±：加花自由點數（或把壓下去的加回來）；減先退自由點數，再往下壓，每壓一點多一點自由點數。能不能按問引擎。 */
function bump(a: AttrId, d: 1 | -1) {
  const b = attrStepBlock(a, d)
  if (b) { ui.toast(b, 'warn'); return }
  attrBonus[a] = (attrBonus[a] ?? 0) + d
}
function setAttr(a: AttrId, raw: string) { if (raw === '') delete attrs[a]; else attrs[a] = Number(raw) }

// ---- 4 基本功 ----
const basics = reactive<Record<string, number>>({ firearms: 3, stealth: 2, negotiate: 2, streetwise: 2, athletics: 1 })
if (restored) replaceInto(basics, restored.basics)
const bLeft = computed(() => e.creation.skillLeft(basics))
/** 按下去之後的那一份先問引擎。 */
const basicNext = (id: string, d: 1 | -1) => ({ ...basics, [id]: (basics[id] ?? 0) + d })
const basicStepBlock = (id: string, d: 1 | -1) => e.creation.skillBlock(basicNext(id, d))
function basicStep(id: string, d: 1 | -1) {
  const b = basicStepBlock(id, d)
  if (b) { ui.toast(b, 'warn'); return }
  basics[id] = (basics[id] ?? 0) + d
}

// ---- 5 生命軌跡、6 橋與義體、8 技能、9 錢與裝備：選的存在草稿裡，點數、原因、白給的、換多少現金全是引擎的（e.creation.summary 等） ----
const lifepath = ref<Record<string, string>>(restored ? { ...restored.lifepath } : {})
const kinks = ref<Array<{ tag: string; latent?: boolean }>>(restored ? restored.kinks.map(k => ({ ...k })) : [])
const bridge = ref<string | null | undefined>(restored ? restored.bridge : undefined)
const cyber = ref<Array<{ blueprint: string; side?: 'l' | 'r' }>>(restored ? restored.cyber.map(c => ({ ...c })) : [])
const abilities = ref<string[]>(restored ? [...restored.abilities] : [])
const gear = ref<Array<{ id: string; qty?: number }>>(restored ? restored.gear.map(x => ({ ...x })) : [])
const picks = reactive<{ perks: string[] }>({ perks: restored ? [...restored.perks] : [] })

// ---- 7 特質 ----
const tr = computed(() => e.creation.perkSummary(picks.perks))
// 特質的內容篩選由引擎擋（perkBlock 與 creationBlocks 照存檔規則的 contentOff）；這裡不另外藏
const perkList = computed(() => ePerks.value)
/** 被內容篩選關掉的特質：照樣列出、灰掉、寫原因（引擎的 perkFilterBlock），不能選 */
const perkFilterWhy = (id: string) => e.creation.perkFilterBlock(id)
const perkAddBlock = (id: string) => (picks.perks.includes(id) ? null : perkFilterWhy(id) ?? e.creation.perkBlock([...picks.perks, id]))
function togglePerk(id: string) {
  if (picks.perks.includes(id)) { picks.perks = picks.perks.filter(x => x !== id); return }
  const b = perkAddBlock(id)
  if (b) { ui.toast(b, 'warn'); return }
  picks.perks = [...picks.perks, id]
}

// ---- 外觀裡推出來的三樣（第四版）：外露的義體看第 6 步、獸化看第 6 步的耳與尾、風格看第 9 步的穿著（加上出身白給的那一套）；名字與牌子是引擎設計圖的 ----
const beastLine = ref(restored?.beastLine || '貓')
const stepOf = (n: number) => STEPS.findIndex(x => x.id === n)
const summary = computed(() => e.creation.summary(draft.value))
const money = computed(() => summary.value.money)
/** 外觀裡推出來的三樣：引擎的 creationLook（各功能回答：義體的 look、獸化、穿著的風格）；介面只顯示 */
const derived = computed(() => e.creation.look(draft.value))
const hasBeast = computed(() => derived.value.beast.length > 0)

// ---- 身體（M6-ui-people；CHARACTER 1.2 節）：十四個欄位的下拉（值與順序、預設都是引擎的 creationLook.body）各一格自由輸入；自由輸入原樣送，不 trim、不擋字數（超過的由引擎收成上限並提醒） ----
const bodyPick = reactive<Record<string, string>>(restored ? { ...restored.bodyPick } : {})
/** 問引擎：照這組選擇，十四格各自列什麼（只看性別與胸、臉的選擇；補充文字不影響） */
const bodyOptionsFor: BodyOptionsFor = (picks) => e.creation.look({ gender: basic.gender, look: { body: picks } } as CreationDraft).body
/** 每列的「補充」按鈕：按了才展開那一列的自由輸入（鍵是部位名；臉是 face、私處是 private） */
const moreOpen = reactive<Record<string, boolean>>({})
const toggleMore = (k: string) => { moreOpen[k] = !moreOpen[k] }
// ---- 私處（成人；選項與性別對應都是引擎的 creationLook.private）----
const privPick = reactive<Record<string, string>>(restored ? { ...restored.privPick } : {})
/** 下拉選單的值沒有（換出身、換性別後清掉了）時顯示「（不選）」，不留一格空白（0hd） */
const setPriv = (key: string, ev: Event) => { privPick[key] = (ev.target as HTMLSelectElement).value }
// 私處的組只看性別：不能走 derived（derived 要整份草稿，草稿又要私處的選擇，會繞成一圈，第一次算的時候草稿是 undefined）
const privGroups = computed(() => e.creation.look({ gender: basic.gender } as CreationDraft).private.groups)
// 換性別時清掉不屬於新性別的那一組
watch(() => privGroups.value.map(x => x.key).join(), () => {
  const keep = new Set(privGroups.value.map(x => x.key))
  for (const key of ['penis', 'vulva'] as const) if (!keep.has(key)) { delete privPick[`${key}_size`]; delete privPick[`${key}_shape`] }
})
/** look.private 新格式：{ penis?: {size?, shape?}, vulva?, detail?, text? }（只送目前性別有的組；補充原樣，不 trim） */
const privDraft = computed(() => {
  const out: Record<string, unknown> = {}
  for (const g of privGroups.value) {
    const size = privPick[`${g.key}_size`], shape = privPick[`${g.key}_shape`]
    if (size || shape) out[g.key] = { ...(size ? { size } : {}), ...(shape ? { shape } : {}) }
  }
  if (privPick.detail && privPick.detail !== DETAIL_NONE) out.detail = privPick.detail
  if (privPick.text) out.text = privPick.text
  return out
})
/** 身體的欄位交給引擎的草稿（沒選的不送：男性的胸由引擎補預設；自由輸入有字就原樣送） */
const bodyDraft = computed(() => {
  const out: Record<string, string> = {}
  for (const [k, v] of Object.entries(bodyPick)) if (v !== undefined && v !== '') out[k] = v
  return out
})

// ---- 外觀、私處與整份草稿（交給引擎的樣子） ----
const LOOK_SKIP = new Set(['name', 'gender', 'pronoun', 'age', 'looks', 'background'])
/** 私處是 look.private（新格式）；內容篩選關掉時不送（引擎也不寫，看存檔規則的 contentOff）。 */
const draft = computed<CreationDraft>(() => {
  const look: CreationLook = {}
  for (const [k, v] of Object.entries(basic)) if (!LOOK_SKIP.has(k) && v !== DETAIL_NONE) look[k] = v
  look.figure = figureOf(basic.build)
  if (Object.keys(bodyDraft.value).length > 0) look.body = { ...bodyDraft.value }
  if (st.s.filterIntimateBody && Object.keys(privDraft.value).length > 0) look.private = { ...privDraft.value } as never
  return {
    name: basic.name, gender: basic.gender, pronoun: basic.pronoun, age: basic.age, look, lookNote: basic.looks, background: basic.background,
    origin: originId.value, originChoice: { favor: favor.value }, beastLine: beastLine.value,
    attrPick: { ...attrs }, attrBonus: { ...attrBonus }, skills: { ...basics }, perks: [...picks.perks],
    lifepath: { ...lifepath.value }, kinks: kinks.value.map(k => ({ ...k })),
    ...(bridge.value !== undefined ? { bridge: bridge.value } : {}), cyber: cyber.value.map(c => ({ ...c })), abilities: [...abilities.value], gear: gear.value.map(x => ({ ...x })),
  } as CreationDraft
})
/** 稱呼：玩家自己動過就不再跟著性別換（0hp；他／她不限死，「祂」「自訂」照玩家選的）；沒動過，換性別時照引擎的性別對照表跟著換 */
const pronounTouched = ref(false)
watch(() => basic.gender, (g) => {
  const w = PRONOUN_OF_GENDER[g]
  if (!pronounTouched.value && w !== undefined) basic.pronoun = w
})
// 換性別，或改了胸而臉的清單變窄：不在引擎清單裡的選擇拿掉並提醒（選項與預設都跟著引擎走；提示的字不說是哪一個改的，兩種都會走到這裡）
watch(() => [basic.gender, bodyPick.bust_size, bodyPick.face_gender, ...derived.value.body.map(o => o.options.join('|'))], () => {
  const { dropped } = pruneBodyPicks(bodyPick, bodyOptionsFor)
  if (dropped.length === 0) return
  for (const d of dropped) delete bodyPick[d.field]
  ui.toast(`照目前的性別「${genderName.value}」與胸的選擇，這些選項不收，已改回預設：${dropped.map(d => `${d.label}「${d.value}」`).join('、')}。`, 'warn')
})
/** 下拉照部位分組：胸、腰、臀、大腿、足、手各兩格（引擎的順序）；臉的兩格放在「臉與眼」 */
const bodyGroups = computed(() => {
  const groups: Array<{ part: string; fields: typeof derived.value.body; detail: (typeof BODY_DETAILS)[number] | undefined }> = []
  for (const o of derived.value.body) {
    if (o.part === '臉') continue
    const g = groups.find(x => x.part === o.part)
    if (g) g.fields.push(o)
    else groups.push({ part: o.part, fields: [o], detail: BODY_DETAILS.find(d => d.part === o.part && d.opts.length > 1) })
  }
  return groups
})
const faceFields = computed(() => derived.value.body.filter(o => o.part === '臉'))
const BLOCK_STEP = { basics: 1, origin: 2, attrs: 3, skills: 4, lifepath: 5, cyber: 6, perks: 7, abilities: 8, gear: 9 } as const

// ---- 每一步擋住「下一步」的原因 ----
const engineBlocks = computed(() => e.creation.blocks(draft.value))
/** 第 4 步「超出 N」：引擎的 CreationBlock.over（點數超出幾點；單項上限擋住時是一共超出幾級），介面不自己減 */
const skillsOver = computed(() => engineBlocks.value.find(b => b.step === 'skills')?.over ?? 0)
const blockOf = (s: keyof typeof BLOCK_STEP) => engineBlocks.value.find(b => b.step === s)?.reason ?? null
const block = computed<string | null>(() => {
  switch (step.value) {
    case 1: return blockOf('basics')
    case 2: return blockOf('origin')
    case 3: return blockOf('attrs')
    case 4: return blockOf('skills')
    case 5: return blockOf('lifepath')
    case 6: return blockOf('cyber')
    case 7: return blockOf('perks')
    case 8: return blockOf('abilities')
    case 9: return blockOf('gear')
    default: return null
  }
})
const firstBlocked = computed(() => {
  const list: Array<[number, string]> = engineBlocks.value.map(b => [stepOf(BLOCK_STEP[b.step]), b.reason])
  list.sort((x, y) => x[0] - y[0])
  return list[0] ?? null
})
function next() { if (stepIdx.value < STEPS.length - 1) stepIdx.value++ }
/** 「下一步」被擋時，在按鈕旁邊直接寫缺什麼（0ap U2）：這一步的原因是引擎的 blocks；世界與內容篩選沒有擋 */
const nextWhy = computed<string | null>(() => (stepIdx.value < STEPS.length - 1 ? block.value : firstBlocked.value ? firstBlocked.value[1] : null))

// ---- 草稿暫存（0ap U5）：選的東西一有變動就存進 sessionStorage，重新整理後還原；開局成功就清掉 ----
const snapshot = computed<CreationSnapshot>(() => ({
  v: 1, stepIdx: stepIdx.value, world: worldKind.value, basic: { ...basic }, originId: originId.value, favor: favor.value,
  attrs: { ...attrs } as Record<string, number>, attrBonus: { ...attrBonus } as Record<string, number>, basics: { ...basics },
  lifepath: { ...lifepath.value }, kinks: kinks.value.map(k => ({ ...k })), ...(bridge.value !== undefined ? { bridge: bridge.value } : {}),
  cyber: cyber.value.map(c => ({ ...c })), abilities: [...abilities.value], gear: gear.value.map(x => ({ ...x })), perks: [...picks.perks],
  beastLine: beastLine.value, bodyPick: { ...bodyPick }, privPick: { ...privPick },
}))
let draftClosed = false
watch(snapshot, v => { if (!draftClosed) writeDraft(v) })
function go(i: number) {
  // 往後跳要先過前面每一步的檢查
  if (i > stepIdx.value && firstBlocked.value && firstBlocked.value[0] < i) { stepIdx.value = firstBlocked.value[0]; ui.toast(firstBlocked.value[1]!, 'warn'); return }
  stepIdx.value = i
}
/** 開局的契約（示意世界包的選項）：一般、主角是契約人（欠伊甸園一筆債，佇列三條）、主角是持約人（買下了一位欠債的歌手的債）。契約怎麼建、佇列怎麼排全是引擎的 */
const START_KINDS: Array<{ id: StartKind; name: string; line: string }> = [
  { id: 'normal', name: '一般開局', line: '身上沒有契約。' },
  { id: 'bound', name: '契約人開局', line: '你欠了伊甸園一筆債，簽了債務契約；佇列裡已經有三條指令。' },
  { id: 'holder', name: '持約人開局', line: '你在拍賣會上買下了歌手阿音的債，成了她的持約人；她在你的名冊上。' },
]
const startKind = ref<StartKind>('normal')
/** 示意模式：開著才有上面的契約開局、簾後館邀請函與拍賣行常客的交情；關著時都不出現、也不給（正式遊戲預設關；介面示意版的建置 npm run build:preview 預設開，見 lib/demoDefault.ts） */
const demoOn = ref(demoDefault())
const demoInvite = ref(false)
const demoAuction = ref(false)
const demoMedia = ref(false)
const demoChannel = ref(false)
const demoHome = ref(false)
const demoMech = ref(false)
const demoMechOwn = ref(false)
const demoQuest = ref(false)
const demoSink = ref(false)
/** 示意模式真的開著：要在示意世界上、而且開關開著 */
const demoIs = computed(() => worldKind.value === 'demo' && demoOn.value)
const demoOpts = computed(() => ({ on: demoOn.value, invite: demoOn.value && demoInvite.value, auction: demoOn.value && demoAuction.value, media: demoOn.value && demoMedia.value, channel: demoOn.value && demoChannel.value, home: demoOn.value && demoHome.value, mech: demoOn.value && demoMech.value, mechOwn: demoOn.value && demoMechOwn.value, quest: demoOn.value && demoQuest.value, sink: demoOn.value && demoSink.value }))
/** 快速開始的預設角色還沒有做（使用者 2026-11-25）：按鈕留著、灰掉，點了說明。 */
const QUICK_REASON = '預設角色之後才會提供：現在請按「基本資料」，自己建一個角色。'
function quick() { ui.toast(QUICK_REASON, 'warn') }

/** 開始：引擎開新局並建角（規則都在引擎）；成功之後把引擎還沒有的假資料照原本的方式寫進 useGame。存檔格不受影響。 */
function start() {
  if (firstBlocked.value) { stepIdx.value = firstBlocked.value[0]; ui.toast(firstBlocked.value[1]!, 'warn'); return }
  // 選的包跟著開新局一起交給引擎（newGame 的 packs）：整件事成功才換世界，失敗時進行中的那一局完全不動
  let blocked: ReturnType<typeof e.newGame>
  try {
    blocked = e.newGame({ seed: Date.now() % 2147483647, run: makeRunId(), rules: rulesFromUi(st.s), draft: draft.value, start: demoOn.value ? startKind.value : 'normal', demo: demoIs.value ? demoOpts.value : { on: false }, packs: chosenPacks.value, world: worldKind.value })
  } catch (err) { ui.toast(`世界包沒有套上：${(err as Error).message}`, 'warn'); stepIdx.value = 0; return }
  if (blocked.length) { stepIdx.value = stepOf(BLOCK_STEP[blocked[0].step]); ui.toast(blocked[0].reason, 'warn'); e.creation.previewRules(rulesFromUi(st.s)); return }
  g.character.name = basic.name.trim()
  g.character.origin = `${origin.value.name}出身`
  g.character.attrs = eAttrs.value.map(a => ({ name: a.name, base: totals.value[a.id as AttrId], eff: totals.value[a.id as AttrId] }))
  const perkOf = (id: string) => ePerks.value.find(p => p.id === id)!
  g.character.traits = { good: [origin.value.trait.name, ...picks.perks.map(perkOf).filter(t => !t.flaw).map(t => t.name)], bad: picks.perks.map(perkOf).filter(t => t.flaw).map(t => t.name) }
  const b: Record<string, number> = {}
  for (const sk of eSkills.value) b[sk.name] = (basics[sk.id] ?? 0) + (eo.value.skill_bonus[sk.id] ?? 0)
  for (const k of Object.keys(g.basics)) g.basics[k] = b[k] ?? 0
  // 不再另交一句「名字，年齡 歲…故事從…開始」（0dz）：建角那一份報告的摘要（「某某的故事從某出身開始。」）與 AI 開著時的開場白已經交代主角與起點
  ui.toast('角色建好了。')
  draftClosed = true
  clearDraft()
  // 機甲的示範戰鬥（示意模式的開局選項）：建好角直接進那一場遭遇
  if (demoIs.value && demoOpts.value.mech) router.push({ path: '/combat', query: { enc: DEMO_MECH_ENCOUNTER, from: '/' } })
  else router.push('/')
}
const bridgeName = computed(() => bridge.value === null ? '沒有橋' : typeof bridge.value === 'string' ? e.creation.blueprint(bridge.value)?.name ?? bridge.value : '（還沒選）')
/** 生命軌跡每一條會變成什麼（引擎的 lifepathResults） */
const lifeRows = computed(() => e.creation.lifepath.results(draft.value))
/** 總覽：每一步擋住的原因（引擎的），點那一行回到那一步 */
const blockedRows = computed(() => engineBlocks.value.map(b => ({ step: b.step, n: BLOCK_STEP[b.step] as number, reason: b.reason })).sort((x, y) => x.n - y.n))
/** 第 10 步的唯讀摘要：引擎實際收到的起始數字（limits 與總覽），改過的標出來；順序照步驟 */
const START_ORDER: KnobKey[] = ['startSkillPoints', 'startSkillMax', 'startCyberPoints', 'traitPoints', 'startXp', 'startMoney']
const startRows = computed(() => {
  const now: Record<KnobKey, number> = { startSkillPoints: lim.value.skillPoints, startSkillMax: lim.value.skillMax, startCyberPoints: lim.value.cyberPoints, traitPoints: lim.value.perkPoints, startXp: summary.value.xp.total, startMoney: lim.value.startMoney }
  return START_ORDER.map((key) => ({ key, name: KNOBS[key].name, now: knobText(key, now[key]), def: knobText(key, KNOBS[key].def), changed: !st.isDefault(key) }))
})
</script>

<template>
  <div class="ng">
    <StatusBar back bare title="開新局與建角" />
    <nav class="steps" aria-label="步驟">
      <button v-for="(s, i) in STEPS" :key="String(s.id)" type="button" class="st" :class="{ on: i === stepIdx, done: i < stepIdx }" @click="go(i)">
        <span class="mono">{{ typeof s.id === 'number' ? s.id : i === 0 ? '世' : '篩' }}</span>{{ s.name }}
      </button>
    </nav>
    <div class="body" :class="{ wide: step === 6 || step === 8 || step === 9 }">
      <main class="panel cut pad page">
        <!-- 世界 -->
        <template v-if="step === 'world'">
          <h2>世界</h2>
          <p class="setgrp">世界包<Hint>世界包存在這個瀏覽器裡，不進存檔。內建的世界一定會開；玩家的包照順序疊在上面，後面的蓋前面的。不選包就是原本的流程，什麼都不會變。要做新的包，到世界編輯器。</Hint></p>
          <div class="packs" data-packs>
            <div class="prow" :class="{ on: worldKind === 'formal' }" data-pack-row="builtin-formal">
              <span class="pinfo">
                <b>基本世界（正式）</b>
                <small>緋夜城 2069・規則包加上正式基本世界（街區、商店、打工、住處、事件、NPC 都是正式內容）</small>
                <!-- 載入報告只在有問題時才給玩家看（「規則包 548 筆・0 錯」對玩家沒有意義；0fd） -->
                <small v-if="worldKind === 'formal' && !builtinOk" data-builtin-report class="why">載入報告：<template v-for="(p, i) in builtinRows" :key="p.id"><template v-if="i">・</template>{{ p.name }} {{ p.applied }} 筆</template>・{{ builtinOk ? '0 錯' : '有問題，看世界編輯器的檢查' }}</small>
              </span>
              <button type="button" class="btn sm" role="radio" :aria-checked="worldKind === 'formal'" :class="{ on: worldKind === 'formal' }" data-world="formal" @click="pickWorld('formal')">{{ worldKind === 'formal' ? '已選' : '選這個' }}</button>
            </div>
            <div class="prow" :class="{ on: worldKind === 'demo' }" data-pack-row="builtin">
              <span class="pinfo"><b>示意世界</b><small>緋夜城 2069・規則加上示意用的內容（街區、商店、打工、住處都是示意）・示意模式的捷徑只在這個世界上</small></span>
              <button type="button" class="btn sm" role="radio" :aria-checked="worldKind === 'demo'" :class="{ on: worldKind === 'demo' }" data-world="demo" @click="pickWorld('demo')">{{ worldKind === 'demo' ? '已選' : '選這個' }}</button>
            </div>
            <div v-for="p in rows" :key="p.id" class="prow" :class="{ on: chosen.includes(p.id) }" :data-pack-row="p.id">
              <span class="pinfo">
                <b>{{ p.name }}<span v-if="p.adult" class="tag" data-adult>成人</span></b>
                <small>{{ p.id }}・v{{ p.version }}・{{ entriesOf(p) }} 筆<template v-if="p.author">・{{ p.author }}</template><template v-if="chosen.includes(p.id) && chosen.indexOf(p.id) > 0">・疊在「{{ bag.get(chosen[chosen.indexOf(p.id) - 1]!)?.name }}」之後</template></small>
                <small v-if="rowOf(p.id)?.status === 'rejected'" class="why" data-row-why><ReasonText :msg="rowOf(p.id)!.problems[0]!" keep-head /></small>
              </span>
              <span class="rowacts">
                <template v-if="chosen.includes(p.id)">
                  <button type="button" class="btn sm" :aria-label="`${p.name} 上移`" :aria-disabled="chosen.indexOf(p.id) === 0 ? 'true' : undefined" data-up @click="chosen.indexOf(p.id) > 0 && shift(p.id, -1)">上移</button>
                  <button type="button" class="btn sm" :aria-label="`${p.name} 下移`" :aria-disabled="chosen.indexOf(p.id) === chosen.length - 1 ? 'true' : undefined" data-down @click="chosen.indexOf(p.id) < chosen.length - 1 && shift(p.id, 1)">下移</button>
                </template>
                <button type="button" class="switch" role="switch" :aria-label="p.name" :aria-checked="chosen.includes(p.id)" :class="{ on: chosen.includes(p.id) }" data-pack-toggle @click="toggle(p.id)" />
              </span>
            </div>
            <p v-if="!rows.length" class="k" data-no-packs>瀏覽器裡還沒有世界包。</p>
          </div>
          <div class="go left packgo">
            <label class="btn sm file"><input type="file" accept=".json,application/json" data-pack-import @change="importPack">從檔案匯入</label>
            <button type="button" class="btn sm" :aria-disabled="!chosen.length ? 'true' : undefined" data-pack-check @click="chosen.length && check()">檢查</button>
            <span v-if="skippedNote" class="tag warn" data-skipped-note>{{ skippedNote }} 筆沒套用</span>
          </div>
          <p v-if="preview.error" class="blocking" data-pack-error>{{ preview.error }}</p>
          <WorldReport v-else-if="preview.report" :report="preview.report" :packs="chosenPacks" />
          <template v-if="worldKind === 'demo'">
          <p class="setgrp">示意模式<Hint>示意世界包附的捷徑：一開局就帶著契約、拿到簾後館的邀請函、拍賣行常客的交情夠寫推薦函，方便直接看對應的畫面。關著時這些選項與按鈕都不出現。內容都由系統照它的規則建立。</Hint></p>
          <div class="setrow" data-demo-switch>
            <span class="nm">示意模式</span><span class="val">{{ demoOn ? '開著：下面的示意捷徑可以選' : '關著：沒有任何示意捷徑' }}</span>
            <button type="button" class="switch" role="switch" aria-label="示意模式" :aria-checked="demoOn" :class="{ on: demoOn }" data-demo-on @click="demoOn = !demoOn" />
          </div>
          <template v-if="demoOn">
            <p class="setgrp">開局的契約<Hint>一開局就帶著一份契約，方便直接看契約面板的兩面。契約的內容與指令都由系統建立。</Hint></p>
            <div class="segs startkind" role="radiogroup" aria-label="開局的契約" data-start-kind>
              <button v-for="k in START_KINDS" :key="k.id" type="button" role="radio" :aria-checked="startKind === k.id" :class="{ on: startKind === k.id }" :data-start="k.id" :title="k.line" @click="startKind = k.id">{{ k.name }}</button>
            </div>
            <p class="k" data-start-line>{{ START_KINDS.find(k => k.id === startKind)!.line }}</p>
            <div class="setrow"><span class="nm">簾後館的邀請函</span><span class="val">開局就有一張，可以直接去面談</span><button type="button" class="switch" role="switch" aria-label="簾後館的邀請函" :aria-checked="demoInvite" :class="{ on: demoInvite }" data-demo-invite @click="demoInvite = !demoInvite" /></div>
            <div class="setrow"><span class="nm">拍賣行常客的交情</span><span class="val">交情夠寫推薦函（不是會員）</span><button type="button" class="switch" role="switch" aria-label="拍賣行常客的交情" :aria-checked="demoAuction" :class="{ on: demoAuction }" data-demo-auction @click="demoAuction = !demoAuction" /></div>
            <div class="setrow"><span class="nm">錄影的義眼與一段素材</span><span class="val">開局就裝著內建錄影的義眼，素材庫裡有一段現成的素材</span><button type="button" class="switch" role="switch" aria-label="錄影的義眼與一段素材" :aria-checked="demoMedia" :class="{ on: demoMedia }" data-demo-media @click="demoMedia = !demoMedia" /></div>
            <div class="setrow"><span class="nm">開好的頻道</span><span class="val">開局就有一個幾百訂閱的頻道：設備裝著、一位夥伴坐製作、一份贊助</span><button type="button" class="switch" role="switch" aria-label="開好的頻道" :aria-checked="demoChannel" :class="{ on: demoChannel }" data-demo-channel @click="demoChannel = !demoChannel" /></div>
            <div class="setrow"><span class="nm">機甲的示範戰鬥</span><span class="val">建好角直接進一場「徒步小隊對女武神」：敵方機甲會啟動、換檔、主砲充能；打停機再開艙，或瞄準部位</span><button type="button" class="switch" role="switch" aria-label="機甲的示範戰鬥" :aria-checked="demoMech" :class="{ on: demoMech }" data-demo-mech @click="demoMech = !demoMech" /></div>
            <div class="setrow"><span class="nm">開局給一具機甲</span><span class="val">主角拿到一具 II 級的野馬（背在身上、大修過），背包裡帶板材與零件；到修車廠或整備架就能整備</span><button type="button" class="switch" role="switch" aria-label="開局給一具機甲" :aria-checked="demoMechOwn" :class="{ on: demoMechOwn }" data-demo-mech-own @click="demoMechOwn = !demoMechOwn" /></div>
            <div class="setrow"><span class="nm">示意任務線</span><span class="val">打開三條示意任務線的開頭：和何伯談、走進阿蓮雜貨、看天井市場的牆報板；日誌、地圖標記與任務視窗都看得到</span><button type="button" class="switch" role="switch" aria-label="示意任務線" :aria-checked="demoQuest" :class="{ on: demoQuest }" data-demo-quest @click="demoQuest = !demoQuest" /></div>
            <div class="setrow"><span class="nm">示意：沉溺 65</span><span class="val">開局的沉溺補到 65：過得了牆（沉船帶的接縫要全隊沉溺 50），門町的園門也會開（永晝園）；潛入之後去「暗礁的水道口」與「蚌殼市」</span><button type="button" class="switch" role="switch" aria-label="示意：沉溺 65" :aria-checked="demoSink" :class="{ on: demoSink }" data-demo-sink @click="demoSink = !demoSink" /></div>
            <div class="setrow"><span class="nm">開好的家</span><span class="val">開局就租好四號塔的單位、升到二級，擺好床、衣櫃、保險箱與一張工作台（在家睡覺、組裝）</span><button type="button" class="switch" role="switch" aria-label="開好的家" :aria-checked="demoHome" :class="{ on: demoHome }" data-demo-home @click="demoHome = !demoHome" /></div>
          </template>
          </template>
          <p v-else class="k" data-formal-note>示意模式的捷徑（契約開局、簾後館邀請函、示意任務線等）只在示意世界上提供；正式世界的開局照出身來：出身白給的衣物與建議的組合就是正式資料裡的。</p>
          <p class="setgrp">快速開始<Hint>每個出身準備兩個預設角色，一個偏戰鬥、一個偏非戰鬥。選了直接填好，最後一頁還能回頭改。</Hint></p>
          <p class="k" data-quick-why>{{ QUICK_REASON }}</p>
          <div class="grid2 quick"><button v-for="q in QUICK_STARTS" :key="q.name" type="button" class="lrow is-unavailable" aria-disabled="true" :title="QUICK_REASON" data-quick @click="quick"><span class="grow"><b>{{ q.name }}・{{ eOrigins.find(o => o.id === q.origin)?.name ?? q.origin }}・{{ q.role }}</b><small>{{ q.line }}</small></span></button></div>
        </template>

        <!-- 內容篩選 -->
        <template v-else-if="step === 'filter'">
          <h2>內容篩選</h2>
          <div class="lockline"><span class="lk">LOCK</span><b>所有角色皆為成年人。</b><Hint>這一條不能關。建角、匯入與世界編輯器都會擋下低於 18 的年齡。</Hint></div>
          <div class="lockline"><span class="lk">RULE</span><b>這是世界的固定規則，寫在 AI 工坊的任務提示詞裡，預設帶著，可以在 AI 工坊改。</b><Hint>只有年齡是底線：所有角色都是成年人。</Hint></div>
          <p class="setgrp">題材<Hint>內容篩選排在建角之前，關掉的題材不會出現在建角的選項裡（生命軌跡的性經歷與潛在性癖、特質）。篩選跟著存檔走；開新局時預設是上一次的選擇。</Hint></p>
          <div class="grid2">
          <div v-for="r in FILTER_ROWS" :key="r.k" class="setrow">
            <span class="nm">{{ r.name }}<Hint :text="r.hint" /></span><span />
            <button type="button" class="switch" role="switch" :aria-label="r.name" :aria-checked="st.s[r.k]" :class="{ on: st.s[r.k] }" @click="st.s[r.k] = !st.s[r.k]" />
          </div>
          </div>
        </template>

        <!-- 1 基本資料 -->
        <template v-else-if="step === 1">
          <h2>基本資料</h2>
          <div class="grid2 cards looks">
            <section class="lgrp cut-sm">
              <h4>身分</h4>
              <div class="form">
                <label class="fld wide"><span>名字</span><span class="row"><input v-model="basic.name" class="inp" placeholder="你取的名字"><button type="button" class="btn sm" @click="randomName">隨機</button></span></label>
                <label class="fld"><span>年齡<Hint>只收整數，低於 18 時「下一步」不能按。</Hint></span><input v-model="basic.age" class="inp" inputmode="numeric" aria-describedby="agewarn"></label>
                <label class="fld">
                  <span>性別<Hint>決定戰敗事件、成人事件與 NTR 分到哪些版本。現實的身體之後可以靠義體或生技改，內海的化身可以自由變化。</Hint></span>
                  <select v-model="basic.gender" class="inp" data-gender><option v-for="o in GENDER_OPTIONS" :key="o.id" :value="o.id">{{ o.name }}</option></select>
                </label>
                <label v-for="[k, n] in ([['pronoun', '稱呼'], ['view', '敘事視角']] as const)" :key="k" class="fld">
                  <span>{{ n }}</span>
                  <select v-model="basic[k]" class="inp" @change="k === 'pronoun' && (pronounTouched = true)"><option v-for="o in LOOKS[k]" :key="o">{{ o }}</option></select>
                </label>
              </div>
            </section>
            <section v-for="grp in LOOK_GROUPS" :key="grp.id" class="lgrp cut-sm">
              <h4>{{ grp.name }}<Hint v-if="grp.hint" :text="grp.hint" /></h4>
              <div class="form">
                <label v-for="f in grp.fields" :key="f.k" class="fld" :class="{ 'is-unavailable': lookOff(f) }" :title="lookOff(f) ? `先選「${grp.fields.find(x => x.k === f.needs!.k)!.name}」` : undefined">
                  <span>{{ f.name }}<Hint v-if="f.hint" :text="f.hint" /></span>
                  <select v-model="basic[f.k]" class="inp" :disabled="lookOff(f)">
                    <template v-if="f.groups"><optgroup v-for="g in f.groups" :key="g.group" :label="g.group"><option v-for="o in g.items" :key="o">{{ o }}</option></optgroup></template>
                    <template v-else><option v-for="o in f.opts" :key="o">{{ o }}</option></template>
                  </select>
                </label>
                <template v-if="grp.id === 'face'">
                  <label v-for="f in faceFields" :key="f.field" class="fld" :data-face-field="f.field">
                    <span>{{ f.name === '氣質' ? '陽剛↔女性化' : f.name }}</span>
                    <select :value="bodyPick[f.field] ?? ''" class="inp" :data-body-field="f.field" @change="bodyPick[f.field] = ($event.target as HTMLSelectElement).value">
                      <option value="">{{ f.default ? `（預設：${f.default}）` : '（不選）' }}</option>
                      <option v-for="o in f.options" :key="o" :value="o">{{ o }}</option>
                    </select>
                  </label>
                  <div class="fld wide more">
                    <button type="button" class="btn sm" :aria-expanded="!!moreOpen.face" data-body-more="face" @click="toggleMore('face')">補充</button>
                    <template v-if="moreOpen.face">
                      <input v-for="f in faceFields" :key="f.field" v-model="bodyPick[f.field + '_text']" class="inp" :aria-label="`${f.label}的補充`" :placeholder="`${f.label}的補充（選填）`" :data-body-text="f.field">
                    </template>
                  </div>
                </template>
              </div>
            </section>
            <section class="lgrp cut-sm bodyd" data-body>
              <h4>身體<Hint>每個部位一列：大小或粗細、類型（look.body）、細節（刺青、繭、舊疤這類特徵，選填），「補充」按下去才展開自己寫的一句。下拉只列這個性別允許的（男性的胸只有「平」）；換性別時不在清單裡的選擇會改回預設並提醒。</Hint></h4>
              <div v-for="grp in bodyGroups" :key="grp.part" class="brow" :data-body-part="grp.part">
                <b class="bp">{{ grp.part }}</b>
                <label v-for="f in grp.fields" :key="f.field" class="bfld" :for="`body-${f.field}`"><span>{{ f.name }}</span>
                  <select :id="`body-${f.field}`" :value="bodyPick[f.field] ?? ''" class="inp" :data-body-field="f.field" @change="bodyPick[f.field] = ($event.target as HTMLSelectElement).value">
                    <option value="">{{ f.default ? `（預設：${f.default}）` : '（不選）' }}</option>
                    <option v-for="o in f.options" :key="o" :value="o">{{ o }}</option>
                  </select>
                </label>
                <label v-if="grp.detail" class="bfld bdet" :for="`detail-${grp.detail.k}`"><span>細節</span>
                  <select :id="`detail-${grp.detail.k}`" v-model="basic[grp.detail.k]" class="inp" :data-body-detail="grp.detail.k"><option v-for="o in grp.detail.opts" :key="o">{{ o }}</option></select>
                </label>
                <button type="button" class="btn sm bmorebtn" :aria-expanded="!!moreOpen[grp.part]" :data-body-more="grp.part" @click="toggleMore(grp.part)">補充</button>
                <div v-if="moreOpen[grp.part]" class="bmore">
                  <input v-for="f in grp.fields" :key="f.field" v-model="bodyPick[f.field + '_text']" class="inp" :aria-label="`${f.label}的補充`" :placeholder="`${f.label}的補充（選填）`" :data-body-text="f.field">
                </div>
              </div>
              <template v-if="st.s.filterIntimateBody">
                <div v-for="pg in privGroups" :key="pg.key" class="brow" :data-private-group="pg.key">
                  <b class="bp">{{ pg.name }}</b>
                  <label class="bfld"><span>{{ pg.sizeName }}</span>
                    <select :value="privPick[`${pg.key}_size`] ?? ''" class="inp" @change="setPriv(`${pg.key}_size`, $event)" :data-private-field="`${pg.key}_size`"><option value="">（不選）</option><option v-for="o in pg.size" :key="o" :value="o">{{ o }}</option></select>
                  </label>
                  <label class="bfld"><span>{{ pg.shapeName }}</span>
                    <select :value="privPick[`${pg.key}_shape`] ?? ''" class="inp" @change="setPriv(`${pg.key}_shape`, $event)" :data-private-field="`${pg.key}_shape`"><option value="">（不選）</option><option v-for="o in pg.shape" :key="o" :value="o">{{ o }}</option></select>
                  </label>
                </div>
                <div class="brow" data-private>
                  <b class="bp">私處<Hint>成人內容。依性別顯示陰莖或陰部（扶他兩組）。所有角色都是成年人。</Hint></b>
                  <label class="bfld"><span>細節</span>
                    <select :value="privPick.detail ?? ''" class="inp" @change="setPriv('detail', $event)" data-private-detail><option value="">{{ DETAIL_NONE }}</option><option v-for="o in derived.private.detail" :key="o" :value="o">{{ o }}</option></select>
                  </label>
                  <button type="button" class="btn sm bmorebtn" :aria-expanded="!!moreOpen.private" data-body-more="private" @click="toggleMore('private')">補充</button>
                  <div v-if="moreOpen.private" class="bmore">
                    <input v-model="privPick.text" class="inp" aria-label="私處的補充" placeholder="用自己的話寫，例：左邊大腿內側有一顆小痣（選填）" data-private-text>
                  </div>
                </div>
              </template>
            </section>
            <section class="lgrp cut-sm derived" data-derived>
              <h4>改造與風格<Hint>這三樣不在這裡選，由你身上真的有的東西推出來：外露的義體看第 6 步裝的義體與牌子，獸化看第 6 步裝的獸耳與尾巴（系也在那裡選），風格看第 9 步的穿著（加上出身白給的那一套日常服裝）。要改，回那兩步改。</Hint></h4>
              <div class="dl"><span class="k">外露的義體</span>
                <p v-for="(t, i) in derived.cyber" :key="i">{{ t }}</p><p v-if="!derived.cyber.length" class="empty-note">看不出來：沒有裝看得見的義體。</p></div>
              <div class="dl"><span class="k">獸化</span>
                <p v-for="(t, i) in derived.beast" :key="i">{{ t }}</p><p v-if="!derived.beast.length" class="empty-note">沒有：沒有裝獸耳或尾巴。</p></div>
              <div class="dl"><span class="k">風格</span>
                <p><span v-for="[t, n] in derived.style.tags.filter(([, n]) => n > 0)" :key="t" class="tag" :class="{ hot: t === derived.style.main }">{{ t }} {{ n }}</span></p><p>{{ derived.style.line }}</p></div>
              <div class="go left"><button type="button" class="btn sm" @click="go(stepOf(6))">改義體與獸化（第 6 步）</button><button type="button" class="btn sm" @click="go(stepOf(9))">改穿著（第 9 步）</button></div>
            </section>
          </div>
          <div class="go left"><button type="button" class="btn sm" @click="randomLooks">外觀全部隨機</button></div>
          <div class="form mt">
            <label class="fld wide"><span>外觀補充（選用）</span><input v-model="basic.looks" class="inp" placeholder="例：左耳的顏色和右耳不一樣"></label>
            <label class="fld wide"><span>背景（選用）<Hint>寫進給 AI 的角色資料裡。</Hint></span><textarea v-model="basic.background" class="inp" rows="3" /></label>
          </div>
          <div v-if="ageBlock(basic.age)" id="agewarn" class="blocking">{{ ageBlock(basic.age) }}</div>
        </template>

        <!-- 2 出身 -->
        <template v-else-if="step === 2">
          <h2>出身</h2>
          <label class="fld"><span>出身</span><select :value="originId" class="inp" @change="pickOrigin(($event.target as HTMLSelectElement).value)"><option v-for="o in eOrigins" :key="o.id" :value="o.id">{{ o.name }}・{{ o.line }}</option></select></label>
          <div class="cols2 mt">
            <div>
              <div class="kv"><span>基本功 +1</span><b>{{ skillName(originSkillId) }}</b></div>
              <div class="kv"><span>出身特質</span><b>{{ origin.trait.name }}・{{ origin.trait.effect }}</b></div>
              <div class="kv"><span>起始身分</span><b>{{ origin.status }}</b></div>
              <div v-if="origin.note" class="kv" data-origin-note><span>附註</span><b>{{ origin.note }}</b></div>
              <div class="kv"><span>起始住處</span><b>{{ origin.home }}</b></div>
              <div class="kv"><span>開場就在名冊上</span><b>{{ origin.partner }}</b></div>
            </div>
            <div>
              <label v-if="origin.id === 'corp'" class="fld"><span>原本那家企業<Hint>選的那一家決定好感給誰、買得到哪一家的橋。企業出身不帶債。</Hint></span><select v-model="favor" class="inp"><option v-for="f in ov.favor" :key="f.id" :value="f.id">{{ f.name }}</option></select></label>
              <label v-else class="fld"><span>好感 25 的勢力<template v-if="ov.favor.length > 1">（選一）</template></span><select v-model="favor" class="inp"><option v-for="f in ov.favor" :key="f.id" :value="f.id">{{ f.name }}</option></select></label>
              <div v-if="origin.kitFree.length" class="kv" data-origin-kit-free><span>出身白給</span><b>{{ origin.kitFree.join('、') }}</b></div>
              <div v-if="origin.startFurniture.length" class="kv" data-origin-start-furniture><span>家裡一開始就有</span><b>{{ origin.startFurniture.join('、') }}</b></div>
              <div v-for="r in origin.suggested" :key="r.label" class="kv" data-origin-suggested><span>建議組合・{{ r.label }}</span><b>{{ r.items.join('、') }}</b></div>
            </div>
          </div>
        </template>

        <!-- 3 屬性 -->
        <template v-else-if="step === 3">
          <h2>屬性</h2>
          <p class="setgrp">把 {{ lim.attrArray.join('、') }} 分到六項，再加 {{ lim.attrFree }} 點<Hint>每項一個下拉，選過的數字從其他下拉消失。分完以後用 ± 調：加一點花一點自由點數（單項最高 {{ lim.attrMax }}）；也可以把任何一項往下壓，最低 {{ lim.attrMin }}（調整值 {{ fmtMod(attrMod(lim.attrMin)) }}），每壓一點多一點自由點數拿去加別的。調整值是（屬性 − 10）÷ 2，無條件捨去。屬性之後不能用歷練點升。</Hint></p>
          <div class="attrs">
            <div v-for="at in eAttrs" :key="at.id" class="at cut-sm" :class="{ neg: attrs[at.id as AttrId] !== undefined && attrMod(totals[at.id as AttrId]) < 0 }">
              <span class="an">{{ at.name }}</span>
              <select :value="attrs[at.id as AttrId] ?? ''" class="inp" :aria-label="at.name" @change="setAttr(at.id as AttrId, ($event.target as HTMLSelectElement).value)">
                <option value="">—</option><option v-for="v in freeValues(at.id as AttrId)" :key="v" :value="v">{{ v }}</option>
              </select>
              <span class="stepper">
                <button type="button" :aria-label="`${at.name}減一`" v-bind="unavailable(attrStepBlock(at.id as AttrId, -1))" @click="bump(at.id as AttrId, -1)">−</button>
                <b :class="{ 'warn-t': (attrBonus[at.id as AttrId] ?? 0) < 0 }">{{ fmtMod(attrBonus[at.id as AttrId] ?? 0) }}</b>
                <button type="button" :aria-label="`${at.name}加一`" v-bind="unavailable(attrStepBlock(at.id as AttrId, 1))" @click="bump(at.id as AttrId, 1)">＋</button>
              </span>
              <span class="tot mono">{{ attrs[at.id as AttrId] !== undefined ? totals[at.id as AttrId] : '—' }}<small v-if="attrs[at.id as AttrId] !== undefined" class="mod" :class="{ neg: attrMod(totals[at.id as AttrId]) < 0 }">{{ fmtMod(attrMod(totals[at.id as AttrId])) }}</small></span>
            </div>
          </div>
          <div class="kv"><span>自由點數<Hint>基本 {{ lim.attrFree }} 點，加上壓下去的 {{ budget.lowered }} 點。</Hint></span><b>剩 {{ freeLeft }}／{{ budget.total }}</b></div>
          <div v-if="block" class="blocking">{{ block }}</div>
        </template>

        <!-- 4 基本功 -->
        <template v-else-if="step === 4">
          <h2>基本功・剩 {{ bLeft }}／{{ lim.skillPoints }} 點</h2>
          <div class="grid2" data-knobs-step4>
            <KnobRow k="startSkillPoints" :over="skillsOver" />
            <KnobRow k="startSkillMax" />
          </div>
          <p class="setgrp">單項最高 {{ lim.skillMax }} 級<Hint>一點一級；出身另外給一項 +1（可以到 {{ lim.skillMax + 1 }}）。這兩個數字就在上面調。</Hint></p>
          <div class="basics">
            <div v-for="b in eSkills" :key="b.id" class="brow">
              <span class="bn">{{ b.name }}<small>{{ attrName(b.attr) }}</small></span>
              <span class="pips"><i v-for="n in lim.skillMax + 1" :key="n" :class="{ on: n <= (basics[b.id] ?? 0), bonus: originSkillId === b.id && n === (basics[b.id] ?? 0) + 1 }" /></span>
              <span class="stepper"><button type="button" :aria-label="`${b.name}減一`" :aria-disabled="!basics[b.id] || undefined" @click="basicStep(b.id, -1)">−</button><b>{{ (basics[b.id] ?? 0) + (originSkillId === b.id ? 1 : 0) }}</b><button type="button" :aria-label="`${b.name}加一`" :aria-disabled="!!basicStepBlock(b.id, 1) || undefined" @click="basicStep(b.id, 1)">＋</button></span>
            </div>
          </div>
          <div v-if="block" class="blocking" data-basics-block>{{ block }}</div>
        </template>

        <!-- 5 生命軌跡：讀引擎（components/creation/LifepathStep.vue） -->
        <LifepathStep v-else-if="step === 5" v-model:lifepath="lifepath" v-model:kinks="kinks" :draft="draft" />

        <!-- 6 橋與義體：讀引擎（components/creation/CyberStep.vue） -->
        <CyberStep v-else-if="step === 6" v-model:bridge="bridge" v-model:cyber="cyber" v-model:beast-line="beastLine" :draft="draft" :has-beast="hasBeast" />

        <!-- 7 特質 -->
        <template v-else-if="step === 7">
          <h2>特質與缺陷・剩 {{ tr.left }} 點</h2>
          <KnobRow k="traitPoints" :over="tr.over" />
          <p class="setgrp">起始 {{ lim.perkPoints }} 點，另送出身特質「{{ origin.trait.name }}」<Hint>每個特質 1～3 點：一格（例如一項基本功 +2）是 2 點；最多 {{ lim.flawMax }} 個缺陷，每個退 1～3 點；特質總數上限 {{ lim.perkMax }} 個（不含出身特質與缺陷）。特質不佔橋的容量。</Hint></p>
          <PerkList :perks="perkList" :picked="picks.perks" :add-block="perkAddBlock" :filter-why="perkFilterWhy" @toggle="togglePerk" />
          <div class="go"><button type="button" class="btn sm" v-bind="unavailable('自訂特質要系統先有這種資料，這一版還不能用。')">自訂</button></div>
          <div v-if="block" class="blocking">{{ block }}</div>
        </template>

        <!-- 8 技能：同一個技能樹畫面讀建角草稿（components/creation/AbilitiesStep.vue） -->
        <AbilitiesStep v-else-if="step === 8" v-model:abilities="abilities" :draft="draft" @go-step="n => go(stepOf(n))" />

        <!-- 9 錢與裝備：讀引擎（components/creation/GearStep.vue） -->
        <GearStep v-else-if="step === 9" v-model:gear="gear" :draft="draft" />

        <!-- 10 難度與存檔規則＋總覽 -->
        <template v-else>
          <h2>難度與存檔規則</h2>
          <RuleFields compact />
          <p class="setgrp">起始數字<Hint>這些數字在各自的步驟調（基本功第 4 步、義體第 6 步、特質第 7 步、技能第 8 步、錢第 9 步）；這裡只列系統實際收到的值，改過的標出來。</Hint></p>
          <div class="grid2" data-start-summary>
            <div v-for="r in startRows" :key="r.key" class="kv" :class="{ chg: r.changed }" :data-sum-row="r.key"><span>{{ r.name }}</span><b>{{ r.now }}<span v-if="r.changed" class="tag hot" data-sum-changed>改過</span><small class="kdef">　預設 {{ r.def }}</small></b></div>
          </div>
          <p class="setgrp">總覽</p>
          <div class="cols2" data-overview>
            <div>
              <div class="kv"><span>名字</span><b>{{ basic.name || '（還沒取）' }}・{{ basic.age }} 歲・{{ genderName }}</b></div>
              <div class="kv"><span>出身</span><b>{{ origin.name }}</b></div>
              <div class="kv"><span>屬性</span><b>{{ eAttrs.map(a => totals[a.id as AttrId]).join('・') }}</b></div>
              <div class="kv"><span>橋</span><b data-ov-bridge>{{ bridgeName }}</b></div>
              <div class="kv"><span>義體點數</span><b>剩 {{ summary.cyber.left }}／{{ summary.cyber.total }}</b></div>
              <div class="kv"><span>沉溺的起點</span><b>{{ summary.sink }}</b></div>
              <div class="kv"><span>橋的容量</span><b class="mono">{{ summary.capacity.meat }}／{{ summary.capacity.net }}／{{ summary.capacity.social }}／{{ summary.capacity.media }}</b></div>
            </div>
            <div>
              <div class="kv"><span>特質</span><b>{{ [origin.trait.name, ...picks.perks.map(id => ePerks.find(p => p.id === id)?.name)].join('、') }}</b></div>
              <div class="kv"><span>技能</span><b>{{ abilities.length }} 個・剩 {{ summary.xp.left }} 歷練點</b></div>
              <div class="kv"><span>裝備</span><b>{{ gear.length }} 種・剩 {{ summary.gear.left }} 點</b></div>
              <div class="kv"><span>身上已經有的</span><b data-ov-owned>{{ summary.owned.map(o => o.name).join('、') || '沒有' }}</b></div>
              <StartMoney :money="summary.money" />
            </div>
          </div>
          <p v-for="(n, i) in summary.notes.gear" :key="`g${i}`" class="blocking warnb" data-ov-gear-note>{{ n }}</p>
          <div v-if="lifeRows.length" class="lifeov" data-life-ov>
            <p class="h">生命軌跡會變成</p>
            <p v-for="r in lifeRows" :key="r.id" class="lo"><b>{{ r.name }}：{{ r.text }}</b><span v-for="(o, i) in r.outcomes" :key="i">→ {{ o.text }}</span></p>
          </div>
          <div v-if="blockedRows.length" class="blockedrows" data-blocked-rows>
            <button v-for="b in blockedRows" :key="b.step + b.reason" type="button" class="blocking linkrow" data-blocked @click="go(stepOf(b.n))">第 {{ b.n }} 步・{{ STEPS[stepOf(b.n)].name }}：{{ b.reason }}</button>
          </div>
          <div class="blocking warnb">開始會蓋掉這個瀏覽器裡現在這一局（存檔格不受影響）。</div>
        </template>
      </main>

      <aside class="panel cut pad sum">
        <p class="h">目前的角色</p>
        <div class="kv"><span>名字</span><b>{{ basic.name || '（你取的名字）' }}</b></div>
        <div class="kv"><span>年齡</span><b :class="{ 'warn-t': !!ageBlock(basic.age) }">{{ basic.age }}</b></div>
        <div class="kv"><span>出身</span><b>{{ origin.name }}</b></div>
        <p class="h">屬性</p>
        <div class="sumattrs" data-sum-attrs><span v-for="a in eAttrs" :key="a.id" class="sa"><small>{{ a.name }}</small><b class="mono">{{ attrs[a.id as AttrId] !== undefined ? totals[a.id as AttrId] : '—' }}</b></span></div>
        <div class="kv"><span>基本功</span><b>剩 {{ bLeft }} 點</b></div>
        <div class="kv"><span>橋</span><b>{{ bridgeName }}</b></div>
        <div class="kv"><span>義體點數</span><b>剩 {{ summary.cyber.left }}</b></div>
        <div class="kv"><span>沉溺的起點</span><b>{{ summary.sink }}</b></div>
        <div class="kv"><span>特質點</span><b>剩 {{ tr.left }}</b></div>
        <div class="kv"><span>歷練點</span><b>剩 {{ summary.xp.left }}</b></div>
        <div class="kv"><span>裝備點數</span><b>剩 {{ summary.gear.left }}</b></div>
        <div class="kv" data-sum-money><span>開局的現金<Hint>基本現金，加上沒花完的義體點數與裝備點數換的，一半放現金晶片、一半放帳戶；進遊戲時手上就是這兩個數字。各項的拆解在第 6、9 步與最後一步。</Hint></span><b><MoneyTag kind="cash" :amount="money.cash" /></b></div>
        <div class="kv" data-sum-cred><span>開局的帳戶</span><b><MoneyTag kind="acc" :amount="money.cred" /></b></div>
      </aside>
    </div>
    <footer class="nav">
      <button v-if="stepIdx === 0" type="button" class="btn" aria-disabled="true" title="這是第一步，沒有上一步。" data-prev>上一步</button>
      <ReasonButton v-else free data-prev @go="stepIdx--">上一步</ReasonButton>
      <span class="grow mono" data-step-label>{{ stepLabel }}<small v-if="nextWhy" class="whynext" role="status" data-next-why>{{ stepIdx < STEPS.length - 1 ? '要先處理：' : '還不能開始：' }}{{ nextWhy }}</small></span>
      <ReasonButton free v-if="stepIdx < STEPS.length - 1" pri :reason="block" data-next @go="next">下一步</ReasonButton>
      <ReasonButton data-sfx="confirm" free v-else pri :reason="firstBlocked ? firstBlocked[1] : null" data-start @go="start">開始</ReasonButton>
    </footer>
  </div>
</template>

<style scoped>
.kdef { color: var(--ink-3); font-weight: 400; font-size: var(--fs-fine); }
.kv.chg { box-shadow: inset 3px 0 0 var(--a); padding-left: var(--space-3); }
.packs { display: grid; gap: var(--space-3); margin-bottom: var(--space-3); }
.packs .prow { display: flex; gap: var(--space-3); align-items: center; justify-content: space-between; flex-wrap: wrap; background: var(--bg-2); padding: var(--space-3) var(--space-4); min-width: 0; }
.packs .prow.on { box-shadow: inset 3px 0 0 var(--a); }
.packs .pinfo { display: grid; gap: var(--space-1); min-width: 0; flex: 1 1 220px; }
.packs .pinfo small, .k { color: var(--ink-3); font-size: var(--fs-fine); overflow-wrap: anywhere; }
.packs .why { color: var(--danger); }
.rowacts { display: flex; gap: var(--space-2); align-items: center; }
.packgo { margin-bottom: var(--space-3); }
.packgo .file { position: relative; cursor: pointer; }
.packgo .file input { position: absolute; width: 1px; height: 1px; opacity: 0; }
.ng { min-height: 100vh; min-height: 100dvh; display: flex; flex-direction: column; }
.steps { display: flex; gap: var(--space-2); overflow-x: auto; padding: var(--space-3) var(--space-4); border-bottom: 2px solid var(--line); flex: none; }
.st { flex: none; display: flex; gap: var(--space-3); align-items: center; font-size: var(--fs-sm); font-weight: 800; padding: var(--space-3) var(--space-4); background: var(--bg-2); color: var(--ink-3); border: 0; cursor: pointer; }
.st .mono { width: 18px; height: 18px; border-radius: 50%; background: var(--bg-term); display: grid; place-items: center; font-size: var(--fs-tiny); }
.st.done { color: var(--ink-2); }
.st.done .mono { background: var(--b); color: #17111F; }
.st.on { background: var(--a); color: #fff; }
.body { flex: 1; display: grid; grid-template-columns: minmax(0, 1fr) 280px; gap: var(--space-4); padding: var(--space-4); align-items: start; max-width: 1360px; width: 100%; margin: 0 auto; }
.sum .kv { grid-template-columns: auto minmax(0, 1fr); }
.sum .kv > span:first-child { white-space: nowrap; min-width: 0; }
.sum .h { margin: var(--space-3) 0 var(--space-2); }
.sumattrs { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: var(--space-2); margin-bottom: var(--space-2); }
.sumattrs .sa { display: grid; gap: 0; justify-items: center; padding: var(--space-2) 0; background: var(--bg-2); }
.sumattrs small { color: var(--ink-3); font-size: var(--fs-tiny); white-space: nowrap; }
.sumattrs b { font-size: var(--fs-md); }
.page h2 { margin: 0 0 var(--space-4); font-size: var(--fs-page); }
.nav { position: sticky; bottom: 0; display: flex; gap: var(--space-4); align-items: center; padding: var(--space-4) var(--space-5); background: var(--bg-term); border-top: 2px solid var(--line); z-index: 5; }
.grow { flex: 1; min-width: 0; }
.nav .grow { text-align: center; color: var(--ink-3); font-size: var(--fs-sm); }
.nav .whynext { display: block; margin-top: var(--space-1); color: var(--warn); font-size: var(--fs-fine); font-weight: 800; overflow-wrap: anywhere; text-align: center; }
@media (max-width: 720px) { .nav { padding: var(--space-3) var(--space-3); gap: var(--space-3); } }
.form { display: grid; grid-template-columns: repeat(auto-fill, minmax(200px, 1fr)); gap: var(--space-4); }
.fld { display: grid; gap: var(--space-2); font-size: var(--fs-sm); font-weight: 800; color: var(--ink-2); min-width: 0; }
.fld > span:first-child { display: inline-flex; gap: var(--space-2); align-items: center; }
.fld.wide { grid-column: 1 / -1; }
.row { display: flex; gap: var(--space-3); }
.inp { width: 100%; min-width: 0; background: var(--bg-term); color: var(--ink); border: 0; box-shadow: inset 0 0 0 2px var(--line); padding: var(--space-3) var(--space-4); font: 600 var(--fs-md) var(--font); }
.inp:focus { box-shadow: inset 0 0 0 2px var(--a); outline: none; }
.mt { margin-top: var(--space-4); }
.quick small, .pick small { display: block; color: var(--ink-3); font-size: var(--fs-fine); }
.attrs { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 200px), 1fr)); gap: var(--space-4); margin-bottom: var(--space-4); }
.at { display: grid; grid-template-columns: 1fr auto; gap: var(--space-3); padding: var(--space-4); background: var(--bg-2); align-items: center; }
.at .an { grid-column: 1 / -1; font-size: var(--fs-card); font-weight: var(--fw-title); }
.at.neg { box-shadow: inset 3px 0 0 var(--warn); }
.at .mod { margin-left: var(--space-3); font-size: var(--fs-lg); color: var(--ok); }
.at .mod.neg { color: var(--warn); }
.at .stepper b { min-width: 40px; }
.at .tot { grid-column: 1 / -1; font-size: var(--fs-num); font-weight: 900; line-height: 1.1; }
.basics { display: grid; grid-template-columns: repeat(auto-fill, minmax(230px, 1fr)); gap: var(--space-3) var(--space-5); }
.brow { display: grid; grid-template-columns: minmax(0, 1fr) auto auto; gap: var(--space-3); align-items: center; padding: var(--space-2) var(--space-3); background: var(--bg-2); }
.bn { font-weight: 800; font-size: var(--fs-ui); }
.bn small { color: var(--ink-3); font-size: var(--fs-tiny); margin-left: var(--space-2); }
.pips { display: flex; gap: var(--space-1); }
.pips i { width: 12px; height: 10px; border-radius: 2px; background: var(--bg-term); }
.pips i.on { background: var(--a); }
.pips i.bonus { background: var(--ram); }
.setrow .inp.wide { grid-column: auto; }
.pick { margin-bottom: var(--space-2); }
.looks { --col-min: 360px; }
.bodyd { grid-column: 1 / -1; }
.brow { display: grid; grid-template-columns: 4.5em repeat(3, minmax(0, 1fr)) auto; gap: var(--space-3); align-items: end; padding-bottom: var(--space-3); border-bottom: 1px dashed var(--line); }
.bp { font-size: var(--fs-sm); color: var(--ink-3); padding-bottom: var(--space-3); }
.bfld { display: grid; gap: var(--space-1); min-width: 0; font-size: var(--fs-fine); color: var(--ink-3); }
.bmorebtn { justify-self: end; }
.bmore { grid-column: 2 / -1; display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 200px), 1fr)); gap: var(--space-3); }
.fld.more { display: grid; gap: var(--space-3); grid-template-columns: repeat(auto-fit, minmax(min(100%, 150px), 1fr)); align-items: start; }
.fld.more .btn { justify-self: start; }
@media (max-width: 720px) {
  .brow { grid-template-columns: 3.5em minmax(0, 1fr) minmax(0, 1fr); align-items: end; }
  .bdet { grid-column: 2; }
  .bmorebtn { grid-column: 3; }
  .bmore { grid-column: 1 / -1; }
}
.derived .dl { display: grid; gap: var(--space-2); }
.derived .dl p { margin: 0; line-height: 1.6; }
.derived .tag { margin-right: var(--space-2); }
.lgrp { background: var(--bg-2); padding: var(--space-4) var(--space-5) var(--space-5); display: grid; gap: var(--space-4); align-content: start; }
.lgrp h4 { margin: 0; display: flex; gap: var(--space-2); align-items: center; }
.lgrp .form { grid-template-columns: repeat(auto-fill, minmax(min(100%, 150px), 1fr)); gap: var(--space-4); }
.pick.flaw b:first-child { color: var(--warn); }
.custom { margin-top: var(--space-3); display: grid; gap: var(--space-3); }
.go.left { justify-content: flex-start; margin: 0 0 var(--space-3); }
/* 寬的幾步（橋與義體、技能、錢與裝備）右欄「目前的角色」縮窄留著，不再整個藏起來（0fd）；窄螢幕一欄、右欄收到下面 */
.body.wide { grid-template-columns: minmax(0, 1fr) 260px; max-width: 1600px; }
.lifeov { margin-top: var(--space-4); display: grid; gap: var(--space-2); }
.lifeov .lo { margin: 0; display: grid; gap: var(--space-1); font-size: var(--fs-sm); }
.lifeov .lo span { color: var(--ram); }
.blockedrows { display: grid; gap: var(--space-2); margin-top: var(--space-4); }
.linkrow { text-align: left; border: 0; cursor: pointer; font: inherit; color: var(--ink); width: 100%; }
.warnb { margin-top: var(--space-3); box-shadow: inset 3px 0 0 var(--warn); }
@media (max-width: 1000px) { .body, .body.wide { grid-template-columns: minmax(0, 1fr); } .sum { order: 2; } }
@media (max-width: 720px) { .body { padding: var(--space-3); } .sum { display: none; } }
</style>
