import { defineStore } from 'pinia'
import { computed, ref, shallowRef, watch } from 'vue'
import {
  SERIES_NEW_PERSON, SERIES_PERSON_KEY, assembleSeries, checkSeries, designerDistrictsOr, designerErrorBrief, editItem, editPerson as putPerson, editPlan, itemStatus, pendingItems, planProblems, recutSeries, restoreDraft, sameJson,
  seriesCatalog, seriesPersonNotes, seriesPersonProblems, seriesSettingsProblems, startSeries, uniqueId,
} from '@engine/src'
import type { ContentEntry, QuestDesign, SeriesDesign, SeriesEventDraft, SeriesItemStatus, SeriesPackEntry, SeriesPerson, SeriesPlanEdit, SeriesPlanItem, SeriesProblem, SeriesRunOpts, SeriesSettings } from '@engine/src'
import { blankRow, isBlankRow, packRow, settingsOf as formSettings, unpackRow } from '../lib/seriesDraft'
import type { SeriesForm, SeriesRow, SeriesStep } from '../lib/seriesDraft'
import { packState, type PackState } from '../lib/designView'
import { textKey } from '../i18n/script'
import { useEditor } from './editor'
import { useEngine } from './engine'
import { useWorkshop } from './workshop'

/**
 * 系列設計（任務設計師第二版；SD-7；dev/adr/0141；UI 15.2.4）的 store：這個世界包的每一份系列的稿、現在看哪一份哪一步、跑 AI、放進世界包。
 * 只編排：大綱怎麼改、哪些要重寫、接線、檢查、回送全是引擎 studio/designer/series 的純函式；跑 AI 只經過 useEngine().prompts.series。
 * 稿的每一次修改都換上新的一份並存進瀏覽器（lib/designStore.ts）。正在跑的時候切到別的系列、關掉面板都照樣跑完，結果寫回原本那一份；換世界包就停。
 */
/** 放進世界包的清單的一列 */
export interface SeriesPackRow { kind: string; id: string; key: string | null; title: string; state: PackState; entry: ContentEntry }
export type SeriesAnswer = 'take' | 'keep'
const at = (kind: string, id: string): string => `${kind}/${id}`
const titleOf = (e: ContentEntry): string => String(e.title ?? e.name ?? e.id).trim() || '沒有名字'
const without = <T>(rec: Readonly<Record<string, T>>, keys: readonly string[]): Record<string, T> => Object.fromEntries(Object.entries(rec).filter(([k]) => !keys.includes(k)))

export const useSeriesDesign = defineStore('seriesDesign', () => {
  const ed = useEditor()
  const eng = useEngine()
  const ws = useWorkshop()

  // ---- 稿的清單與存取 ----
  const rows = shallowRef<SeriesRow[]>([])
  const nowId = ref('')
  const row = computed<SeriesRow | null>(() => rows.value.find(r => r.id === nowId.value) ?? null)
  const form = computed<SeriesForm>(() => (row.value ?? blankRow('', '')).form)
  const design = computed<SeriesDesign | null>(() => row.value?.design ?? null)
  const step = computed<SeriesStep>(() => row.value?.step ?? 1)
  /** 存不了、讀不了時的一句話 */
  const note = ref<string | null>(null)
  /** 讀不懂的舊稿的 id：玩家刪掉之前留著 */
  const unread = ref<string[]>([])
  /** 清單是哪個世界包的；null 是還沒讀 */
  let loadedFor: string | null = null
  let queue: Promise<unknown> = Promise.resolve()
  const dirtyRows = new Map<string, SeriesRow>()
  let timer: ReturnType<typeof setTimeout> | null = null

  /** 世界包還在才寫（刪掉的包不留孤兒稿） */
  const packAlive = (id: string): boolean => id === ed.packId || ed.stored.some(r => r.id === id)
  function writeAll(): void {
    if (timer) { clearTimeout(timer); timer = null }
    const list = [...dirtyRows.values()].filter(r => packAlive(r.pack))
    dirtyRows.clear()
    for (const r of list) {
      const raw = isBlankRow(r) ? null : packRow(r)
      queue = queue.then(() => (raw ? ed.designStorage().putSeries(r.pack, r.id, raw) : ed.designStorage().removeSeries(r.pack, r.id)))
        .then(() => { note.value = null }, () => { note.value = '這個瀏覽器存不了草稿（私密視窗或空間不夠），重新整理之後會不見。' })
    }
  }
  /** 最後改的時間：每次都比上一次晚（同一毫秒改兩份時，回來才知道哪一份是最後改的） */
  let last = 0
  const tick = (): number => (last = Math.max(Date.now(), last + 1))
  function touch(r: SeriesRow): void {
    dirtyRows.set(r.id, r)
    timer ??= setTimeout(writeAll, 300)
  }
  /** 改一份稿：換上新的、排進存檔。那一份不在清單上（換了世界包）時由 parked 接 */
  function put(id: string, patch: Partial<SeriesRow>): void {
    const old = rows.value.find(r => r.id === id) ?? (parked?.id === id ? parked : null)
    if (!old) return
    const next: SeriesRow = { ...old, ...patch, at: tick() }
    if (old === parked) parked = next
    else rows.value = rows.value.map(r => (r.id === id ? next : r))
    touch(next)
  }
  function blank(): SeriesRow {
    const r = blankRow(ed.packId, `${Date.now().toString(36)}_${rows.value.length}`)
    rows.value = [r, ...rows.value]
    nowId.value = r.id
    return r
  }
  function load(): Promise<void> {
    const pack = ed.packId
    loadedFor = pack
    if (!row.value) blank()
    const job = queue.then(() => ed.designStorage().listSeries(pack)).then((list) => {
      if (ed.packId !== pack) return
      const got = list.map(x => ({ id: x.id, row: unpackRow(ed.view, pack, x.id, x.draft) }))
      unread.value = got.filter(x => !x.row).map(x => x.id)
      const read = got.flatMap(x => (x.row ? [x.row] : [])).sort((a, b) => b.at - a.at)
      const mine = rows.value.filter(r => !isBlankRow(r))
      const now = row.value
      rows.value = [...mine, ...read]
      if (now && !isBlankRow(now)) return
      if (rows.value.length > 0) nowId.value = rows.value[0]!.id
      else if (now) rows.value = [now]
      if (step.value === 5) check()
    }).catch(() => { note.value = '這個瀏覽器讀不了存著的系列草稿。' })
    queue = job
    return job
  }
  /** 打開面板；第一次（或換了世界包）讀存著的稿 */
  async function open(): Promise<void> {
    ed.seriesOpen = true
    if (loadedFor !== ed.packId) await load()
  }
  /** 等讀寫做完（測試用） */
  async function flush(): Promise<void> { writeAll(); await queue }

  // 換世界包：還沒存的先存（每一份記著自己的包）、停掉正在跑的；面板開著就讀新的那一包
  watch(() => ed.pack, (now, was) => {
    if (now.id === was.id || loadedFor === null) return
    if (now.content === was.content) { // 同一包換了 id（撞到瀏覽器裡已經有的）：稿跟著走
      dirtyRows.clear()
      rows.value = rows.value.map(r => ({ ...r, pack: now.id }))
      rows.value.forEach(touch)
      loadedFor = now.id
      return
    }
    writeAll()
    parked = rows.value.find(r => r.id === runId.value) ?? null
    ctrl?.abort()
    rows.value = []; nowId.value = ''; unread.value = []; answers.value = {}; asking.value = null
    loadedFor = null
    if (ed.seriesOpen) void load()
  }, { flush: 'sync' })
  // 清單上按「請 AI 起草一個系列」只改 seriesOpen；停在第五步的，回來時照現在的世界再檢查
  watch(() => ed.seriesOpen, (o) => { if (!o) return; if (loadedFor !== ed.packId) void load(); else if (step.value === 5) check() })

  function add(): void { answers.value = {}; asking.value = null; if (row.value && isBlankRow(row.value)) return; blank() }
  function pick(id: string): void {
    if (!rows.value.some(r => r.id === id)) return
    answers.value = {}; asking.value = null
    nowId.value = id
    if (step.value === 5) check()
  }
  /** 刪掉一份系列的稿（放進世界包的內容不動） */
  function remove(id: string): void {
    const r = rows.value.find(x => x.id === id)
    if (!r) return
    if (runId.value === id) ctrl?.abort()
    asking.value = null
    dirtyRows.delete(id)
    rows.value = rows.value.filter(x => x.id !== id)
    queue = queue.then(() => ed.designStorage().removeSeries(r.pack, id)).catch(() => undefined)
    if (nowId.value !== id) return
    if (rows.value.length > 0) pick(rows.value[0]!.id)
    else blank()
  }
  function dropUnread(): void {
    const pack = ed.packId
    for (const id of unread.value) queue = queue.then(() => ed.designStorage().removeSeries(pack, id)).catch(() => undefined)
    unread.value = []
  }

  // ---- 第一、二步 ----
  const runState = () => (eng.hasCharacter ? eng.state : null)
  /** 送出去的區：玩家選的；沒選就照需求裡寫的（引擎的 designerDistrictsOr；v0.1.9 E4） */
  const districtsOf = (f: SeriesForm): string[] => designerDistrictsOr(ed.view, f.districts, f.request, runState()?.location.district, textKey)
  const settingsOf = (f: SeriesForm): SeriesSettings => formSettings({ ...f, districts: districtsOf(f) })
  const districts = computed<string[]>(() => districtsOf(form.value))
  /** 第一次送出去時把區定下來：之後改需求的字不會換區 */
  function pinDistricts(): void { const r = row.value; if (r && r.form.districts.length === 0) put(r.id, { form: { ...r.form, districts: districtsOf(r.form) } }) }
  const recut = (d: SeriesDesign, f: SeriesForm): SeriesDesign => recutSeries(ed.view, d, settingsOf(f), runState())
  function setForm(patch: Partial<SeriesForm>): void {
    const r = row.value ?? blank()
    const next = { ...r.form, ...patch }
    const d = r.design
    // 區、人、題材換了，目錄跟著換；只是打字就只換設定
    const cut = ['districts', 'person', 'tags', 'adult'].some(k => k in patch)
    put(r.id, { form: next, ...(d ? { design: cut ? { ...recut(d, next), problems: [] } : { ...d, settings: { ...settingsOf(next), person: d.settings.person } } } : {}) })
  }
  const reasonOf = (list: readonly string[]): string | null => (list.length > 0 ? list.join('') : null)
  /** 需求那幾格還缺什麼；主要的人還缺什麼（都是引擎的檢查）。兩個都沒有才寫得了大綱 */
  const wishReason = computed<string | null>(() => reasonOf(seriesSettingsProblems(ed.view, settingsOf(form.value), form.value.adult)))
  const personReason = computed<string | null>(() => reasonOf(seriesPersonProblems(ed.view, settingsOf(form.value), design.value?.person ?? null)))
  const formReason = computed<string | null>(() => (wishReason.value || personReason.value ? `${wishReason.value ?? ''}${personReason.value ?? ''}` : null))
  /** 主要的人是新的人物 */
  const isNew = computed(() => form.value.person === SERIES_NEW_PERSON)
  /** 寫好的新人物；還沒寫、或用世界裡的人是 null */
  const person = computed<SeriesPerson | null>(() => (isNew.value ? design.value?.person ?? null : null))
  const personProblems = computed<string[]>(() => (person.value ? seriesPersonProblems(ed.view, settingsOf(form.value), person.value) : []))
  const personNotes = computed<string[]>(() => (person.value ? seriesPersonNotes(ed.view, design.value!) : []))
  /** AI 會讀到的介紹（世界裡的人） */
  const personText = computed(() => {
    const s = settingsOf(form.value)
    return s.person === '' || isNew.value ? '' : seriesCatalog(ed.view, s, runState()).people.find(p => p.id === s.person)?.text ?? ''
  })

  // ---- 走到哪一步 ----
  /** 到不了那一步的原因 */
  function stepReason(n: SeriesStep): string | null {
    if (n === 1) return null
    if (n < 4) return design.value?.plan ? null : n === 2 ? wishReason.value : formReason.value
    return design.value?.plan ? null : '先寫大綱。'
  }
  function go(n: SeriesStep): void {
    if (!row.value || stepReason(n)) return
    asking.value = null
    put(row.value.id, { step: n })
    if (n === 5) check()
  }

  // ---- 跑 AI ----
  const runId = ref('')
  const running = computed(() => runId.value !== '')
  /** 正在跑的就是畫面上這一份 */
  const runningHere = computed(() => running.value && runId.value === nowId.value)
  const progress = ref('')
  let ctrl: AbortController | null = null
  /** 換了世界包之後還在收尾的那一份 */
  let parked: SeriesRow | null = null
  const busyReason = computed<string | null>(() => (runningHere.value ? '正在寫。' : running.value ? '另一個系列正在寫，等它寫完。' : null))
  /** 任務與事件寫不了的原因：主要的人還沒好，先回第 2 步 */
  const writeReason = computed<string | null>(() => busyReason.value ?? (personProblems.value.length > 0 ? '人物還有問題，先改好。' : personReason.value))

  async function run(start: SeriesDesign, job: (d: SeriesDesign, o: SeriesRunOpts) => Promise<SeriesDesign>): Promise<SeriesDesign | null> {
    if (running.value || !row.value) return null
    const id = row.value.id
    const c = new AbortController()
    ctrl = c
    runId.value = id
    progress.value = ''
    let counted = start.records.length
    const onDraft = (d: SeriesDesign): void => {
      ws.addUsage(d.records.slice(counted))
      counted = d.records.length
      put(id, { design: d })
    }
    const title = (key: string): string => start.plan?.items.find(x => x.key === key)?.title || '沒有標題的一件'
    const onProgress: SeriesRunOpts['onProgress'] = (p) => {
      const what = p.step === 'person' ? '人物' : p.step === 'plan' ? '大綱'
        : p.step === 'events' ? (p.keys.length > 1 ? ` ${p.keys.length} 件事件` : `事件「${title(p.keys[0] ?? '')}」`)
          : `任務「${title(p.keys[0] ?? '')}」${p.quest ? `的${{ outline: '大綱', nodes: '任務點', rewards: '報酬' }[p.quest.stage]}${p.quest.batches > 1 ? `（第 ${p.quest.batch}／${p.quest.batches} 批）` : ''}` : ''}`
      progress.value = `${p.feedback ? '正在修' : '正在寫'}${what}${p.total > 1 ? `・做完 ${p.done}／${p.total}` : ''}`
    }
    onDraft(start)
    try {
      const out = await job(start, { signal: c.signal, save: eng.prompts.saveId(), onDraft, onProgress })
      onDraft(out)
      return out
    } finally {
      runId.value = ''
      progress.value = ''
      ctrl = null
      parked = null
    }
  }
  const cancel = (): void => ctrl?.abort()

  /** 會丟掉東西的事先問一次：人物重寫、整份大綱重寫、刪掉這個系列 */
  const asking = ref<'person' | 'plan' | 'remove' | null>(null)
  const freshOrNew = (): SeriesDesign => (design.value ? recut(design.value, form.value) : startSeries(ed.view, settingsOf(form.value), runState()))
  /** 起草新的人物；已經有了就是重寫（先問） */
  async function writePerson(sure = false, wish = ''): Promise<void> {
    if (!row.value || !isNew.value || wishReason.value || running.value) return
    if (person.value && !sure) { asking.value = 'person'; return }
    asking.value = null
    pinDistricts()
    put(row.value.id, { step: 2 })
    await run(freshOrNew(), (d, o) => eng.prompts.series.person(ed.view, d, runState(), { ...o, wish }))
  }
  async function writePlan(sure = false, wish = ''): Promise<void> {
    if (!row.value || formReason.value || running.value) return
    if (design.value?.plan && !sure) { asking.value = 'plan'; return }
    asking.value = null
    pinDistricts()
    put(row.value.id, { step: 3 })
    await run(freshOrNew(), (d, o) => eng.prompts.series.plan(d, { ...o, wish }))
  }
  const fresh = (): SeriesDesign => recut(design.value!, form.value)
  /** 寫這幾件（沒給是剩下的全部）；全部寫好之後整組檢查，有錯的自動修一次。wish 是重寫時玩家想怎麼改（原樣送；自動修的那一次不帶） */
  async function writeItems(keys?: readonly string[], wish = ''): Promise<void> {
    if (!design.value?.plan || running.value || writeReason.value) return
    await run(fresh(), async (d, o) => {
      const out = await eng.prompts.series.items(ed.ctx, ed.packId, d, keys, wish.trim() ? { ...o, wish } : o)
      return out.outcome === 'done' && pendingItems(out).length === 0 ? eng.prompts.series.fix(ed.ctx, ed.packId, out, o) : out
    })
  }
  /** 只重寫任務的內容（報酬跟著重寫）或只重寫報酬。沒寫成時換回原本的稿 */
  async function rewriteStage(key: string, stage: 'nodes' | 'rewards', wish = ''): Promise<void> {
    const d = design.value, was = d?.quests[key]
    if (!d || !was || running.value || writeReason.value) return
    const marks = d.stale[key]
    const keepMarks = (x: SeriesDesign): SeriesDesign => (marks ? { ...x, stale: { ...x.stale, [key]: marks } } : x)
    const start = keepMarks(editItem(fresh(), key, { ...was, status: { ...was.status, [stage]: 'stale' } }))
    await run(start, async (s, o) => {
      const out = await eng.prompts.series.items(ed.ctx, ed.packId, s, [key], { ...o, wish })
      const now = out.quests[key]
      if (out.outcome === 'done' || !now || !sameJson(now.nodes, was.nodes) || !sameJson(now.rewards, was.rewards)) return out
      const back = keepMarks(editItem(out, key, was)), why = out.errors[key]
      return why ? { ...back, errors: { ...back.errors, [key]: why } } : back
    })
  }
  /** 請 AI 再修一次：有錯的那幾件 */
  async function fix(): Promise<void> {
    const d = design.value
    if (!d || running.value || writeReason.value) return
    const bad = d.problems.flatMap(p => (p.key !== null && p.problem.level === 'error' ? [p.key] : []))
    markChecked(await run({ ...fresh(), feedback: without(d.feedback, bad) }, (x, o) => eng.prompts.series.fix(ed.ctx, ed.packId, x, o)))
  }
  /** 最後一次跑的結果：一句白話，其餘收在細節 */
  /** （AI 沒有開、沒有來源是面板的 DesignAiGate 說的，這裡不重複） */
  const outcome = computed<{ head: string; more: string[] } | null>(() => {
    const d = design.value
    if (!d || runningHere.value) return null
    if (d.outcome === 'cancelled') return { head: d.plan || d.person ? '取消了，之前的稿還在。' : '取消了。', more: [] }
    if (d.outcome !== 'failed') return null
    const b = designerErrorBrief(d.error)
    const lost = step.value === 2 ? d.errors[SERIES_PERSON_KEY] ?? [] : d.plan ? [] : d.planErrors // 重新整理之後細節只剩這些
    return { head: b.head, more: [...new Set([...b.more, ...lost])] }
  })

  // ---- 第三、四步：改大綱、改稿（全是引擎的純函式） ----
  const problems = computed<string[]>(() => (design.value?.plan ? planProblems(design.value) : []))
  const pending = computed<string[]>(() => (design.value ? pendingItems(design.value) : []))
  /** 建議重寫、而且已經有稿的 */
  const staleKeys = computed<string[]>(() => (design.value?.plan?.items ?? []).filter(x => design.value!.stale[x.key]?.length && statusOf(x.key) === 'done').map(x => x.key))
  const statusOf = (key: string): SeriesItemStatus => itemStatus(design.value!, key)
  function change(f: (d: SeriesDesign) => SeriesDesign): void {
    if (!row.value?.design || runningHere.value) return
    put(row.value.id, { design: f(row.value.design) })
  }
  const edit = (e: SeriesPlanEdit): void => change(d => editPlan(d, e))
  /** 改人物卡 */
  const editPerson = (p: SeriesPerson): void => change(d => putPerson(ed.view, d, p, runState()))
  /** 加一件空白的，放在最後；回傳它的代號 */
  function addItem(kind: SeriesPlanItem['kind']): string {
    const d = design.value
    if (!d?.plan) return ''
    // 刪掉過的、放進世界包過的代號不再用
    const taken = new Set([...d.plan.items.map(x => x.key), ...d.unused.map(u => u.item.key), ...Object.keys(d.ids?.items ?? {})])
    const key = uniqueId(kind === 'quest' ? 'new_quest' : 'new_event', taken)
    edit({ op: 'add', item: { key, kind, title: '', gist: '', moment: kind === 'event' ? 'street' : '', block: kind === 'event' ? d.catalog.blocks[0]?.id ?? '' : '', facility: '', after: [], on: 'any', affinity: 0, who: d.settings.person ? [d.settings.person] : [] } })
    return key
  }
  /** 大綱上的順序（備忘錄照它排；先後條件看「接在誰後面」，不跟著變） */
  const move = (key: string, by: -1 | 1): void => edit({ op: 'move', key, by })
  const restore = (index: number, key: string): void => change(d => restoreDraft(d, index, key))
  /** 改寫好的字（不跑 AI；引擎會拿掉那一件的建議重寫） */
  const editDraft = (key: string, draft: QuestDesign | SeriesEventDraft): void => change(d => editItem(d, key, draft))
  const editQuest = (key: string, q: QuestDesign): void => editDraft(key, q)
  const editEvent = (key: string, e: SeriesEventDraft): void => editDraft(key, e)

  // ---- 第五步：放進世界包 ----
  /** 檢查過的那一份稿與那時候的世界（同一個物件才算） */
  let checked: { design: SeriesDesign | null; ctx: unknown } | null = null
  const markChecked = (d: SeriesDesign | null): void => { checked = { design: d, ctx: ed.ctx } }
  function check(): void {
    if (!row.value?.design?.plan || runningHere.value || (checked?.design === row.value.design && checked.ctx === ed.ctx)) return
    const d = checkSeries(ed.ctx, ed.packId, recut(row.value.design, form.value))
    put(row.value.id, { design: d })
    markChecked(d)
  }
  const toggle = (key: string): void => { const r = row.value; if (r) put(r.id, { off: r.off.includes(key) ? r.off.filter(k => k !== key) : [...r.off, key] }) }
  /** 取消勾選的當成還沒寫：接線會照剩下的那幾件算 */
  const built = computed(() => {
    const r = row.value, d = r?.design
    if (!r || !d?.plan) return null
    return assembleSeries(ed.view, { ...d, quests: without(d.quests, r.off), events: without(d.events, r.off), links: without(d.links, r.off) })
  })
  const inPack = (kind: string, id: string): ContentEntry | undefined => ed.pack.content?.[kind]?.find(e => e.id === id)
  const packRows = computed<SeriesPackRow[]>(() => (built.value?.entries ?? []).map(({ kind, key, entry }: SeriesPackEntry) => {
    const now = inPack(kind, entry.id), was = row.value!.placed[at(kind, entry.id)]
    return { kind, id: entry.id, key, title: titleOf(entry), state: packState(now, entry, was), entry }
  }))
  /** 上次放過、這次沒有，還在包裡的 */
  const gone = computed<Array<{ kind: string; id: string; title: string }>>(() => {
    const now = new Set(packRows.value.map(r => at(r.kind, r.id)))
    return Object.keys(row.value?.placed ?? {}).filter(k => !now.has(k)).flatMap((k) => {
      const kind = k.slice(0, k.indexOf('/')), id = k.slice(k.indexOf('/') + 1)
      const e = inPack(kind, id)
      return e ? [{ kind, id, title: titleOf(e) }] : []
    })
  })
  /** 玩家對改過的、要拿掉的那幾筆的決定：take 蓋掉或拿掉、keep 留著 */
  const answers = ref<Record<string, SeriesAnswer>>({})
  const answerOf = (kind: string, id: string): SeriesAnswer | null => answers.value[at(kind, id)] ?? null
  function answer(kind: string, id: string, a: SeriesAnswer): void { answers.value = { ...answers.value, [at(kind, id)]: a } }
  const undecided = computed(() => [...packRows.value.filter(r => r.state === 'edited'), ...gone.value].filter(r => !answerOf(r.kind, r.id)).length)
  const placeReason = computed<string | null>(() => busyReason.value
    ?? (packRows.value.length === 0 ? '還沒有寫好的任務或事件。' : undecided.value > 0 ? `還有 ${undecided.value} 筆要先選怎麼辦。` : null))
  const issuesOf = (key: string | null): SeriesProblem[] => (design.value?.problems ?? []).filter(p => p.key === key && !(key !== null && row.value?.off.includes(key)))
  const errorCount = computed(() => (design.value?.problems ?? []).filter(p => p.problem.level === 'error' && !(p.key !== null && row.value?.off.includes(p.key))).length)
  /** 放進世界包（寫進去、存起來）。還有沒決定的就不放 */
  function place(): boolean {
    const r = row.value, b = built.value
    if (!r?.design || !b || placeReason.value) return false
    const put1 = packRows.value.filter(x => x.state !== 'same' && !(x.state === 'edited' && answerOf(x.kind, x.id) === 'keep'))
    const drop = gone.value.filter(x => answerOf(x.kind, x.id) === 'take')
    const forget = gone.value.map(x => at(x.kind, x.id))
    const placed = { ...without(r.placed, forget), ...Object.fromEntries([...put1, ...packRows.value.filter(x => x.state === 'same')].map(x => [at(x.kind, x.id), x.entry])) }
    ed.applyEntries(put1, drop)
    const d = { ...r.design, ids: b.ids }
    const wasChecked = checked?.design === r.design
    put(r.id, { design: d, placed })
    if (wasChecked) markChecked(d)
    answers.value = {}
    return true
  }

  // 從清單的按鈕進來時，面板掛上才建立這個 store：那時已經是開著的，上面的 watch 不會響
  if (ed.seriesOpen) void load()

  return {
    rows, row, form, design, step, note, unread, open, flush, add, pick, remove, dropUnread, setForm, districts, wishReason, personReason, formReason, isNew, person, personProblems, personNotes, personText, editPerson, stepReason, go,
    running, runningHere, progress, busyReason, writeReason, cancel, asking, writePerson, writePlan, writeItems, rewriteStage, fix, outcome,
    problems, pending, staleKeys, statusOf, edit, addItem, move, restore, editQuest, editEvent,
    check, toggle, packRows, gone, answerOf, answer, placeReason, issuesOf, errorCount, place,
  }
})
