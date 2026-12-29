// 驗收測試：dev/work/M7-ui-workshop-a.md（cpp-ui）。AI 工坊接引擎：任務頁、任務鏈、提示詞組（瀏覽器儲存、切換、匯入匯出）、和預設比較、預覽、變數字典與檢查；
// 假資料（data/workshop.ts）拿掉。引擎用真的（allFeatures、FakeProvider、PROMPT_DEFAULTS）；畫面用 Vue 的伺服器端渲染轉成 HTML 檢查（沒有瀏覽器）。
// 提示詞組存在記憶體版的 PromptsetStorage；「預設更新了」用自己湊的兩版預設（引擎的 PROMPT_HISTORY 現在是空的）。

import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import { createSSRApp } from 'vue'
import type { Component } from 'vue'
import { renderToString } from 'vue/server-renderer'
import { FakeProvider, SWITCHABLE_HARD, hasTarget, moveStyle, sanitizePromptDefaults, sanitizePromptset, styleRows, withStyle } from '@engine/src'
import type { PromptTargetInfo } from '@engine/src'
import { PROMPT_DEFAULTS } from '@engine/data'
import { useEngine } from '../../src/stores/engine'
import { useSettings } from '../../src/stores/settings'
import { useWorkshop } from '../../src/stores/workshop'
import { memoryPromptsets } from '../../src/lib/promptStore'
import { sectionText, withBuiltinRegex, withClean, withCustom, withHard, withNewCustom, withNewRegex, withNewStyle, withPrePost, withRegex, withSection, withShared, withoutTask, regexRows, cleanRows } from '../../src/lib/promptEdit'
import { chainLayout, stepsOf, usedIn } from '../../src/lib/chainView'
import { exportFileName, jumpOf, treeGroups } from '../../src/lib/workshopView'
import { DRAFT, PACK } from '../commission/fixtures'
import AiWorkshopScreen from '../../src/screens/AiWorkshopScreen.vue'
import TaskPage from '../../src/components/workshop/TaskPage.vue'
import TaskTree from '../../src/components/workshop/TaskTree.vue'
import ChainsPage from '../../src/components/workshop/ChainsPage.vue'
import ComparePage from '../../src/components/workshop/ComparePage.vue'
import SetsPage from '../../src/components/workshop/SetsPage.vue'
import PreviewPane from '../../src/components/workshop/PreviewPane.vue'
import VarsPane from '../../src/components/workshop/VarsPane.vue'
import CheckPane from '../../src/components/workshop/CheckPane.vue'
import SharedPage from '../../src/components/workshop/SharedPage.vue'

vi.mock('../../src/router', () => ({ FULL_PAGES: [{ path: '/', name: '主畫面' }], router: {} }))

/** 原始碼（掃描用；不用 node:fs，走 vite 的 raw 匯入） */
const ALL = import.meta.glob(['../../src/**/*.{ts,vue}', './*.ts'], { query: '?raw', import: 'default', eager: true }) as Record<string, string>
const MINE = Object.entries(ALL).filter(([p]) => p.startsWith('../../src/components/workshop/'))
type Rec = Record<string, unknown>
type Pinia = ReturnType<typeof createPinia>

const routerOf = () => createRouter({ history: createMemoryHistory(), routes: [{ path: '/:rest(.*)*', component: { render: () => null } }] })
async function render(pinia: Pinia, comp: Component, props: Rec = {}): Promise<string> {
  const r = routerOf()
  await r.push('/')
  await r.isReady()
  const app = createSSRApp(comp, props)
  app.use(pinia)
  app.use(r)
  return (await renderToString(app)).replace(/<!--[\s\S]*?-->/g, '')
}
const count = (h: string, re: RegExp): number => (h.match(re) ?? []).length

/** 引擎加上 AI 工坊的 store；跑過一次自由行動，所以預覽有最近的輸入。 */
async function setup(o: { act?: boolean; patchCtx?: (ctx: ReturnType<ReturnType<typeof useEngine>['prompts']['ctx']>) => Rec } = {}) {
  const pinia = createPinia()
  setActivePinia(pinia)
  const e = useEngine()
  e.newGame({ seed: 7, testContent: [PACK], testProvider: new FakeProvider() })
  expect(e.createCharacter(DRAFT)).toEqual([])
  e.setAi({ useAi: true })
  if (o.act !== false) expect((await e.act({ kind: 'free', text: '我看看四周的霓虹招牌' })).status).toBe('applied')
  if (o.patchCtx) {
    const real = e.prompts.ctx
    e.prompts.ctx = () => ({ ...real(), ...o.patchCtx!(real()) }) as never
  }
  const ws = useWorkshop()
  ws.useStorage(memoryPromptsets())
  await ws.load()
  return { e, ws, pinia }
}

beforeEach(() => {
  setActivePinia(createPinia())
  // 設定的 store 會寫 document.documentElement（沒有瀏覽器時用假的）
  vi.stubGlobal('document', { documentElement: { dataset: {} } })
})

// ---- 兩版自己湊的預設：舊的（現在的 PROMPT_DEFAULTS）與新的（narrate 的 framework 改了、execution 改了、judge 的 role 沒動） ----
const D1 = sanitizePromptDefaults(PROMPT_DEFAULTS)
const D2 = (() => {
  const d = JSON.parse(JSON.stringify(D1)) as typeof D1
  d.version = '0.2.0'
  d.tasks.narrate!.sections.framework = '新的框架：這一版預設改過。'
  d.tasks.narrate!.sections.execution = '新的執行：這一版預設也改過。'
  return d
})()
const twoVersions = (): Rec => ({ defaults: D2, defaultsAt: (v: string) => (v.replace('defaults@', '') === '0.1.0' ? D1 : v.replace('defaults@', '') === '0.2.0' ? D2 : null) })

// =============================================================================================
describe('0 假資料拿掉', () => {
  it('ui/src/data/workshop.ts 不存在，也沒有人 import 它；舊的假檔與測試一起換掉', () => {
    expect(Object.keys(ALL)).not.toContain('../../src/data/workshop.ts')
    expect(Object.keys(ALL)).not.toContain('../../src/lib/chains.test.ts')
    for (const [f, src] of Object.entries(ALL)) {
      if (f.endsWith('M7-ui-workshop-a.test.ts')) continue
      expect(src, f).not.toMatch(/data\/workshop['"]/)
    }
  })
  it('元件與樣式不寫死色碼（顏色一律用設計代幣）', () => {
    expect(MINE.length).toBeGreaterThan(10)
    for (const [f, src] of [...MINE, ['screen', ALL['../../src/screens/AiWorkshopScreen.vue']!]] as Array<[string, string]>) {
      expect(src, f).not.toMatch(/#[0-9a-fA-F]{3,8}\b/)
    }
  })
  it('元件只編排：沒有命中、價格、DC 這類規則的字眼', () => {
    for (const [f, src] of [...MINE, ['store', ALL['../../src/stores/workshop.ts']!]] as Array<[string, string]>) {
      expect(src, f).not.toMatch(/computeDegree|hitChance|successRate|dcOf/)
    }
  })
})

describe('1 載入、任務樹', () => {
  it('第一次進來建一組全部照預設的提示詞組，交給引擎，設定記名字；樹照引擎登記的任務、文字槽、判讀分組', async () => {
    const { e, ws } = await setup({ act: false })
    expect(ws.sets).toHaveLength(1)
    expect(ws.draft.name).toBe('預設組')
    expect(ws.draft.basedOn).toBe(`defaults@${PROMPT_DEFAULTS.version}`)
    expect(e.prompts.current()?.name).toBe('預設組')
    expect(useSettings().s.promptSet).toBe('預設組')
    expect(ws.dirty).toBe(false)
    const g = Object.fromEntries(ws.groups.map((x) => [x.name, x.keys]))
    expect(g['每一回合']).toEqual(expect.arrayContaining(['judge', 'narrate', 'reward', 'relate']))
    expect(g['成人場景']).toEqual(expect.arrayContaining(['scene_gate', 'sink']))
    expect(g['文字槽']!.length).toBeGreaterThan(0)
    expect(g['判讀']!.length).toBeGreaterThan(0)
    expect(g['文字槽']![0]!.startsWith('text:')).toBe(true)
    // 每個鍵都是引擎認得的目標；通用的 text、intent 兩個任務本身不列
    const ctx = e.prompts.ctx()
    for (const k of ws.groups.flatMap((x) => x.keys)) expect(hasTarget(ctx, k), k).toBe(true)
    expect(ws.groups.flatMap((x) => x.keys)).not.toContain('text')
  })
  it('樹的畫面：每個鍵一列；改過的有點', async () => {
    const { ws, pinia } = await setup({ act: false })
    ws.edit((s) => withSection(s, 'narrate', 'role', '我改的'))
    ws.setAdvanced(true) // 其餘的任務收在「進階」（v0.1.9 E3）
    const h = await render(pinia, TaskTree)
    ws.setAdvanced(false)
    expect(h).toContain('data-key="narrate"')
    expect(count(h, /data-key="/g)).toBe(ws.groups.flatMap((x) => x.keys).length)
    expect(h).toContain('data-changed-dot')
  })
})

describe('2 任務頁', () => {
  it('每一段一個編輯框（看得到預設與我改的）；硬規則開關沒有 H5，只有一行「全員成年」；前段與後段自訂', async () => {
    const { ws, pinia } = await setup({ act: false })
    ws.edit((s) => withPrePost(withSection(s, 'narrate', 'role', '我改的'), 'narrate', 'pre', '前段')) // 改過才打開（v0.1.9 E3）
    const h = await render(pinia, TaskPage, { tkey: 'narrate' })
    for (const sec of ['role', 'framework', 'direction', 'execution', 'negative']) expect(h).toContain(`data-section="${sec}"`)
    expect(h).toContain('我改的')
    expect(h).toContain('data-section-compare') // 要比對才打開預設
    expect(count(h, /data-hard-id="/g)).toBe(SWITCHABLE_HARD.length)
    expect(h).not.toContain('data-hard-id="H5"')
    expect(h).toMatch(/data-h5[^>]*>.*全員成年.*沒有開關/)
    expect(h).toContain('data-fix="pre"')
    expect(h).toContain('data-fix="post"')
    expect(h).toContain('data-reset-task')
    expect(h).toContain('data-compare-task')
    expect(ws.draft.hard).toEqual({})
  })
  it('文字槽與判讀也是一頁；用在哪列出用到它的鏈', async () => {
    const { e, pinia } = await setup({ act: false })
    const h = await render(pinia, TaskPage, { tkey: 'narrate' })
    expect(h).toContain('data-used')
    expect(usedIn(e.prompts.chains(), 'narrate').length).toBeGreaterThan(0)
    const slot = (await render(pinia, TaskPage, { tkey: useWorkshop().groups.find((g) => g.name === '文字槽')!.keys[0]! }))
    expect(slot).toContain('data-task-page')
  })
  it('編一段：寫進提示詞組的差異；改成和預設一樣就拿掉；恢復預設；整個任務恢復預設', async () => {
    const { ws } = await setup({ act: false })
    const def = D1.tasks.narrate!.sections.role
    ws.edit((s) => withSection(s, 'narrate', 'role', '新的角色'))
    expect(sectionText(ws.draft, 'narrate', 'role')).toBe('新的角色')
    expect(ws.dirty).toBe(true)
    expect(ws.changedKeys.has('narrate')).toBe(true)
    ws.edit((s) => withSection(s, 'narrate', 'role', null))
    expect(ws.draft.tasks.narrate).toBeUndefined()
    ws.edit((s) => withPrePost(withSection(s, 'narrate', 'execution', '甲'), 'narrate', 'post', '乙'))
    expect(ws.draft.tasks.narrate).toMatchObject({ post: '乙' })
    ws.edit((s) => withoutTask(s, 'narrate'))
    expect(ws.draft.tasks.narrate).toBeUndefined()
    expect(def).toBeTruthy()
  })
  it('硬規則：關掉就是寫 false、打開拿掉那一格；H5 沒有這一格，引擎收到也丟掉', async () => {
    const { e, ws } = await setup({ act: false })
    ws.edit((s) => withHard(s, 'H16', false))
    expect(ws.draft.hard).toEqual({ H16: false })
    expect(ws.problems.some((p) => p.code === 'hard_off')).toBe(true)
    ws.edit((s) => withHard(s, 'H16', true))
    expect(ws.draft.hard).toEqual({})
    const notes = e.prompts.use({ format: 'cpp-promptset', version: 1, name: 'x', hard: { H5: false, H3: false }, tasks: {}, styles: [], custom: [], shared: {}, vars: {}, regex: [], keys: null })
    expect(notes.join('\n')).toContain('H5')
    expect(e.prompts.current()!.hard).toEqual({ H3: false })
  })
})

describe('3 共用的提示詞：文風、共用區塊、自訂條目、正則與清理', () => {
  it('文風：開關、順序、內容、新增、刪除；預設的只寫被改的欄位', async () => {
    const { ws } = await setup({ act: false })
    const defs = ws.ctx.defaults
    const first = styleRows(ws.draft, defs)
    expect(first.length).toBe(defs.styles.length)
    const id = first[0]!.id
    ws.edit((s) => withStyle(s, defs, id, { on: !first[0]!.on }))
    expect(ws.draft.styles).toEqual([{ id, on: !first[0]!.on }])
    ws.edit((s) => withStyle(s, defs, id, { on: first[0]!.on }))
    expect(ws.draft.styles[0]).toEqual({ id })
    ws.edit((s) => moveStyle(s, defs, id, 1))
    expect(styleRows(ws.draft, defs)[1]!.id).toBe(id)
    const added = withNewStyle(ws.draft, defs)
    ws.edit(() => added.set)
    expect(styleRows(ws.draft, defs).find((r) => r.id === added.id)!.mine).toBe(true)
  })
  it('共用區塊、自訂條目、正則、清理', async () => {
    const { ws } = await setup({ act: false })
    ws.edit((s) => withShared(s, 'city', '我的城市'))
    expect(ws.draft.shared.city).toBe('我的城市')
    ws.edit((s) => withShared(s, 'city', null))
    expect(ws.draft.shared).toEqual({})
    const c = withNewCustom(ws.draft, { text: '一句話', tasks: ['narrate'], position: 'end' })
    ws.edit(() => c.set)
    expect(ws.draft.custom[0]).toMatchObject({ id: c.id, tasks: ['narrate'], position: 'end', on: true })
    ws.edit((s) => withCustom(s, c.id, { position: 'system', adult: true }))
    expect(ws.draft.custom[0]).toMatchObject({ position: 'system', adult: true })
    // 內建的兩條只能停用
    expect(regexRows(ws.draft).filter((r) => r.builtin)).toHaveLength(2)
    ws.edit((s) => withBuiltinRegex(s, 'think', false))
    expect(regexRows(ws.draft).find((r) => r.builtin === 'think')!.on).toBe(false)
    expect(ws.problems.some((p) => p.path.startsWith('regex['))).toBe(false) // 停用內建的只算提醒或沒有；不擋
    const r = withNewRegex(ws.draft)
    ws.edit(() => r.set)
    ws.edit((s) => withRegex(s, r.id, { find: '(a+)+$', replace: 'x' }))
    expect(ws.problems.some((p) => p.code === 'regex_slow')).toBe(true)
    // 清理：和預設一樣就拿掉整份
    const list = cleanRows(ws.draft, ws.ctx.defaults)
    ws.edit((s) => withClean(s, ws.ctx.defaults, [...list, { tag: 'extra', mode: 'strip', on: true }]))
    expect(ws.draft.clean).toHaveLength(list.length + 1)
    ws.edit((s) => withClean(s, ws.ctx.defaults, list))
    expect(ws.draft.clean).toBeUndefined()
  })
  it('畫面：五個分頁都畫得出來', async () => {
    const { ws, pinia } = await setup({ act: false })
    for (const sub of ['hard', 'style', 'blocks', 'custom', 'regex'] as const) {
      ws.sub = sub
      const h = await render(pinia, SharedPage)
      expect(h).toContain('data-shared-page')
      expect(h).toContain({ hard: 'data-hard', style: 'data-styles', blocks: 'data-blocks', custom: 'data-custom', regex: 'data-regex' }[sub])
    }
  })
})

describe('4 任務鏈', () => {
  it('照引擎登記的鏈：每一步的種類、依賴、用到的任務；點 AI 步驟到任務頁', async () => {
    const { e, ws, pinia } = await setup({ act: false })
    const ts = e.prompts.chains()
    expect(ts.map((t) => t.chain)).toEqual(expect.arrayContaining(['free_action', 'narrated']))
    const free = ts.find((t) => t.chain === 'free_action')!
    const steps = stepsOf(free)
    expect(steps).toHaveLength(free.steps.length)
    expect(steps.at(-1)!.kind).toBe('apply')
    steps.forEach((s, i) => s.deps.forEach((d) => expect(d, s.id).toBeLessThanOrEqual(i)))
    expect(steps.find((s) => s.task === 'narrate')).toBeTruthy()
    expect(chainLayout(steps).cols).toBeGreaterThan(1)
    ws.chainId = 'free_action'
    const h = await render(pinia, ChainsPage)
    expect(h).not.toMatch(/Agent|只開查詢|每天的上限/) // 還沒做的功能不列出來（使用者 2026-12-23）
    expect(h).toContain('data-chain="free_action"')
    expect(h).toContain('data-to-task="narrate"')
    // 點進去
    ws.cat = 'chains'
    ws.selectTask('narrate')
    expect(ws.cat).toBe('task')
    expect(ws.taskKey).toBe('narrate')
  })
})

describe('5 提示詞組：存在瀏覽器、新增、複製、改名、切換、刪除、匯入、匯出', () => {
  it('存下來才進引擎與瀏覽器；有沒存的改動就不讓切換、新增、匯入，說原因', async () => {
    const { e, ws } = await setup({ act: false })
    ws.edit((s) => withSection(s, 'narrate', 'role', '我的角色'))
    expect(e.prompts.current()!.tasks.narrate).toBeUndefined() // 還沒存
    expect(ws.leaveBlock()).toContain('存下來')
    expect(await ws.create()).toContain('存下來')
    expect(await ws.importText('{}')).toContain('存下來')
    ws.save()
    await ws.flush()
    expect(e.prompts.current()!.tasks.narrate!.rules.diff[0]!.replace).toBe('我的角色')
    expect(ws.dirty).toBe(false)
    expect(ws.sets[0]!.set.tasks.narrate).toBeTruthy()
    // 放掉改動
    ws.edit((s) => withSection(s, 'narrate', 'role', '又改了'))
    ws.revert()
    expect(sectionText(ws.draft, 'narrate', 'role')).toBe('我的角色')
  })
  it('新增、複製、改名、切換、刪除；切換時 game.prompts.use 換了；名字不重複；至少留一組', async () => {
    const { e, ws } = await setup({ act: false })
    const a = ws.activeId
    ws.edit((s) => withSection(s, 'judge', 'role', '甲組的判定'))
    ws.save()
    expect(await ws.duplicate(a)).toBeNull()
    expect(ws.sets).toHaveLength(2)
    expect(ws.draft.name).toBe('預設組 的複本')
    const b = ws.activeId
    expect(b).not.toBe(a)
    expect(sectionText(ws.draft, 'judge', 'role')).toBe('甲組的判定')
    expect(await ws.rename(b, '預設組')).toContain('同名')
    expect(await ws.rename(b, '  ')).toContain('空')
    expect(await ws.rename(b, '乙組')).toBeNull()
    expect(e.prompts.current()!.name).toBe('乙組')
    expect(useSettings().s.promptSet).toBe('乙組')
    expect(await ws.create('丙組')).toBeNull()
    expect(ws.draft.tasks).toEqual({})
    expect(e.prompts.current()!.name).toBe('丙組')
    expect(ws.switchTo(a)).toBeNull()
    expect(e.prompts.current()!.name).toBe('預設組')
    expect(e.prompts.current()!.tasks.judge).toBeTruthy()
    expect(await ws.remove(b)).toBeNull()
    expect(ws.sets).toHaveLength(2)
    // 刪掉正在用的：改用剩下的
    expect(await ws.remove(a)).toBeNull()
    expect(ws.sets).toHaveLength(1)
    expect(ws.activeId).not.toBe(a)
    expect(await ws.remove(ws.activeId)).toContain('至少')
    await ws.flush()
  })
  it('讀回來：換一個 store 讀同一個儲存，內容在、接上用的那一組', async () => {
    const { ws } = await setup({ act: false })
    ws.edit((s) => withPrePost(s, 'narrate', 'post', '留下來的後段'))
    ws.save()
    await ws.flush()
    const store = memoryPromptsets()
    for (const r of ws.sets) await store.put(r.id, r.set)
    setActivePinia(createPinia())
    const e2 = useEngine()
    e2.newGame({ seed: 1, testContent: [PACK], testProvider: new FakeProvider() })
    const ws2 = useWorkshop()
    ws2.useStorage(store)
    await ws2.load()
    expect(ws2.draft.tasks.narrate!.post).toBe('留下來的後段')
    expect(e2.prompts.current()!.tasks.narrate!.post).toBe('留下來的後段')
  })
  it('開新局之後引擎還是用這一組（記在 store 裡，重建 Game 時帶進去）', async () => {
    const { e, ws } = await setup({ act: false })
    ws.edit((s) => withPrePost(s, 'narrate', 'pre', '開新局也在'))
    ws.save()
    e.newGame({ seed: 3, testContent: [PACK], testProvider: new FakeProvider() })
    // testContent 走另一條建法；用示意世界的新局驗證
    e.newGame({ seed: 3 })
    expect(e.prompts.current()?.tasks.narrate?.pre).toBe('開新局也在')
  })
  it('匯出：金鑰與私人網址拿掉、keys 是 null；匯入：照原樣用、只清結構，報告跑一次檢查、只提醒', async () => {
    const { e, ws } = await setup({ act: false })
    ws.edit((s) => ({ ...withHard(s, 'H13', false), routing: { sources: [{ name: 'a', apiKey: 'SECRET', baseUrl: 'https://x.example', headers: { a: 'b' }, model: 'm' }] } }))
    ws.save()
    const text = ws.exportText()!
    expect(text).not.toContain('SECRET')
    expect(text).not.toContain('baseUrl')
    expect(text).not.toContain('headers')
    expect(text).toContain('"model": "m"')
    expect(JSON.parse(text).keys).toBeNull()
    expect(exportFileName('我的 組/1')).toBe('我的_組_1.cpp-promptset.json')
    // 匯入（含 H5 與壞格式的欄位）：清掉、列提醒，其餘照原樣
    const raw = { ...JSON.parse(text), name: '匯入的', hard: { H5: false, H13: false }, tasks: { narrate: { rules: { diff: [{ at: 'role', replace: 'x {{nope}}' }] } } } }
    ws.revert()
    expect(await ws.importText(JSON.stringify(raw))).toBeNull()
    expect(ws.draft.name).toBe('匯入的')
    expect(ws.draft.hard).toEqual({ H13: false })
    const rep = ws.importReport!
    expect(rep.notes.join('\n')).toContain('H5')
    expect(rep.counts.error).toBeGreaterThan(0) // {{nope}} 不在字典裡
    expect(rep.hardOff).toBe(1)
    expect(e.prompts.current()!.name).toBe('匯入的')
    expect(await ws.importText('不是 JSON')).toContain('JSON')
    // 同名再匯入：換名字，不蓋掉
    expect(await ws.importText(JSON.stringify(raw))).toBeNull()
    expect(ws.draft.name).toBe('匯入的 (2)')
  })
  it('畫面：提示詞組清單、切換與刪除的原因、匯入匯出的入口', async () => {
    const { ws, pinia } = await setup({ act: false })
    await ws.create('第二組')
    ws.edit((s) => withHard(s, 'H1', false))
    const h = await render(pinia, SetsPage)
    expect(count(h, /data-set="/g)).toBe(2)
    expect(h).toContain('data-new-set')
    expect(h).toContain('data-import-file')
    expect(h).toContain('data-export=')
    expect(h).toContain('data-dirty')
    expect(ws.leaveBlock()).toBeTruthy()
  })
})

describe('6 和預設比較', () => {
  const scenario = async () => {
    const r = await setup({ act: false, patchCtx: twoVersions })
    // 玩家照 0.1.0 改的：role 改了（預設沒變）、execution 改了（預設也改，衝突）
    r.ws.edit((s) => ({ ...withSection(withSection(s, 'narrate', 'role', '玩家的角色'), 'narrate', 'execution', '玩家的執行'), basedOn: 'defaults@0.1.0' }))
    return r
  }
  it('逐列四種狀態；衝突逐列選；沒選的先保留我的；樹上標黃點', async () => {
    const { ws, pinia } = await scenario()
    const rows = ws.compare.rows
    expect(rows.find((r) => r.key === 'tasks.narrate.section.role')!.status).toBe('player')
    expect(rows.find((r) => r.key === 'tasks.narrate.section.framework')!.status).toBe('default')
    const exec = rows.find((r) => r.key === 'tasks.narrate.section.execution')!
    expect(exec.status).toBe('both')
    expect(exec.conflict).toBe(true)
    expect(exec.resolution).toBe('open')
    expect(ws.compare.counts.open).toBe(1)
    expect(ws.conflictKeys.has('narrate')).toBe(true)
    expect(await render(pinia, TaskTree)).toContain('data-conflict-dot')
    const h = await render(pinia, ComparePage)
    expect(h).toContain('data-status="player"')
    expect(h).toContain('data-status="default"')
    expect(h).toContain('data-status="both"')
    expect(h).toContain('data-pick-mine="tasks.narrate.section.execution"')
    expect(h).toContain('data-pick-theirs="tasks.narrate.section.execution"')
    expect(h).toContain('還沒選')
    // 只看一個任務
    ws.cmpTask = 'narrate'
    expect(count(await render(pinia, ComparePage), /data-row="/g)).toBeGreaterThanOrEqual(3)
    ws.cmpTask = 'judge'
    expect(await render(pinia, ComparePage)).toContain('data-cmp-empty')
  })
  it('套用新預設、保留我的：沒改過的換新、改過的保留、衝突照選；全選完才把 basedOn 換成新版', async () => {
    const { ws } = await scenario()
    const key = 'tasks.narrate.section.execution'
    // 沒選：衝突保留我的、basedOn 不動
    let r = ws.applyMerge()
    expect(r.open).toBe(1)
    expect(ws.draft.basedOn).toBe('defaults@0.1.0')
    expect(sectionText(ws.draft, 'narrate', 'execution')).toBe('玩家的執行')
    expect(sectionText(ws.draft, 'narrate', 'role')).toBe('玩家的角色')
    // 選「新的」
    ws.choose(key, 'theirs')
    r = ws.applyMerge()
    expect(r.open).toBe(0)
    expect(r.applied).toBeGreaterThan(0)
    expect(sectionText(ws.draft, 'narrate', 'execution')).toBeUndefined() // 跟著新預設
    expect(sectionText(ws.draft, 'narrate', 'role')).toBe('玩家的角色')
    expect(ws.draft.basedOn).toBe('defaults@0.2.0')
    expect(ws.compare.counts.open).toBe(0)
    expect(ws.conflictKeys.size).toBe(0)
  })
  it('選「我的」：保留；單列恢復預設（和引擎的比較同一個結果）', async () => {
    const { ws } = await scenario()
    const key = 'tasks.narrate.section.execution'
    ws.choose(key, 'mine')
    ws.applyMerge()
    expect(sectionText(ws.draft, 'narrate', 'execution')).toBe('玩家的執行')
    expect(ws.draft.basedOn).toBe('defaults@0.2.0')
    const row = ws.compare.rows.find((x) => x.key === 'tasks.narrate.section.role')!
    expect(row.restorable).toBe(true)
    ws.edit((s) => row.restore(s))
    expect(sectionText(ws.draft, 'narrate', 'role')).toBeUndefined()
    expect(ws.compare.rows.find((x) => x.key === row.key)!.status).toBe('unchanged')
  })
  it('找不到照的那一版：只列「我改了」', async () => {
    const { ws, pinia } = await setup({ act: false })
    ws.edit((s) => ({ ...withSection(s, 'judge', 'role', '我的'), basedOn: 'defaults@9.9.9' }))
    expect(ws.compare.baseMissing).toBe(true)
    expect(ws.compare.counts.default).toBe(0)
    const h = await render(pinia, ComparePage)
    expect(h).toContain('data-base-missing')
    expect(h).toContain('data-n-player')
  })
})

describe('7 預覽', () => {
  it('用草稿把請求排出來：每一塊的位置、來源、字數、快取斷點、成人區塊；世界書；預算條；改一個字立刻重排', async () => {
    const { ws, pinia } = await setup()
    ws.selectTask('narrate')
    const p = ws.preview
    expect(p.ok).toBe(true)
    if (!p.ok) return
    const v = p.view
    expect(v.rows.length).toBeGreaterThan(3)
    expect(v.rows.some((r) => r.cache)).toBe(true)
    expect(v.rows.every((r) => r.chars === r.text.length)).toBe(true)
    expect(v.budgets.map((b) => b.id)).toEqual(['city', 'lore_constant', 'lore_triggered', 'lore_adult', 'lore_total'])
    expect(v.target).toBe('narrate')
    // 改一個字：草稿，沒存
    ws.edit((s) => withSection(s, 'narrate', 'role', '預覽要看到我改的這句話'))
    const p2 = ws.preview
    expect(p2.ok && p2.view.rows.map((r) => r.text).join('\n')).toContain('預覽要看到我改的這句話')
    expect(p2.ok && p2.view.rows.find((r) => r.id === 'rules.role')?.source).toBe('promptset')
    // 畫面
    const h = await render(pinia, PreviewPane)
    expect(h).toContain('data-cache-mark')
    expect(h).toContain('data-budget="city"')
    expect(h).toContain('data-block="rules.role"')
    expect(h).toContain('你的提示詞組')
    expect(h).toContain('data-route="adult"')
  })
  it('切一般／成人路由：成人區塊只在成人路由有', async () => {
    const { ws } = await setup()
    ws.selectTask('narrate')
    const normal = ws.preview
    ws.adult = true
    const adult = ws.preview
    expect(normal.ok && adult.ok).toBe(true)
    if (!normal.ok || !adult.ok) return
    expect(normal.view.adult).toBe(false)
    expect(adult.view.adult).toBe(true)
    expect(normal.view.rows.some((r) => r.adult)).toBe(false)
  })
  it('沒有最近的輸入：說原因，不丟錯', async () => {
    const { ws, pinia } = await setup({ act: false })
    ws.selectTask('prompt_review') // 沒有紀錄、也沒有樣本的任務（有樣本的用樣本排，v0.1.9 E3）
    expect(ws.preview.ok).toBe(false)
    const h = await render(pinia, PreviewPane)
    expect(h).toContain('data-preview-empty')
    expect(h).toContain('排不出預覽')
  })
})

describe('8 變數字典與檢查', () => {
  it('變數字典：每個變數現在的值；字典外的變數列在最上面，點一條跳到那一段', async () => {
    const { ws, pinia } = await setup()
    ws.selectTask('narrate')
    ws.edit((s) => withPrePost(s, 'narrate', 'pre', '前段用了 {{nope}} 和 {{time}}'))
    expect(ws.vars.rows.map((r) => r.id)).toEqual(expect.arrayContaining(['city', 'currency', 'language', 'time', 'hard_rules']))
    expect(ws.vars.rows.find((r) => r.id === 'city')!.value).not.toBe('')
    expect(ws.vars.outside.map((o) => o.id)).toEqual(['nope'])
    const h = await render(pinia, VarsPane)
    expect(h).toContain('data-outside')
    expect(h).toContain('data-var="city"')
    ws.jumpTo(ws.vars.outside[0]!)
    expect(ws.cat).toBe('task')
    expect(ws.taskKey).toBe('narrate')
    expect(ws.focus).toBe('pre-narrate')
  })
  it('檢查：錯誤、警告、提醒各有位置；點一條跳到那一段；只提醒、不擋存下來', async () => {
    const { ws, pinia } = await setup()
    ws.edit((s) => withHard(withPrePost(s, 'narrate', 'pre', '{{nope}} {{time}}'), 'H16', false))
    const codes = ws.problems.map((p) => p.code)
    expect(codes).toEqual(expect.arrayContaining(['unknown_var', 'volatile_in_pre', 'hard_off']))
    expect(ws.counts.error).toBeGreaterThan(0)
    const h = await render(pinia, CheckPane)
    expect(h).toContain('data-code="unknown_var"')
    // 點一條
    const v = ws.problems.find((p) => p.code === 'volatile_in_pre')!
    ws.jumpTo(v)
    expect(ws.taskKey).toBe('narrate')
    expect(ws.focus).toBe('pre-narrate')
    ws.jumpTo(ws.problems.find((p) => p.code === 'hard_off')!)
    expect(ws.cat).toBe('shared')
    expect(ws.sub).toBe('hard')
    // 不擋
    ws.save()
    expect(ws.dirty).toBe(false)
    expect(ws.counts.error).toBeGreaterThan(0)
  })
  it('檢查的位置對應：文風、共用區塊、自訂條目、正則、清理、預覽預算', async () => {
    const { ws } = await setup({ act: false })
    const jc = (path: string, extra: Rec = {}) => jumpOf({ path, ...extra }, ws.draft, ws.ctx)
    expect(jc('styles[0].applies', { section: 'neon_noir' })).toMatchObject({ cat: 'shared', sub: 'style', focus: 'style-neon_noir' })
    expect(jc('shared.city', { section: 'city' })).toMatchObject({ cat: 'shared', sub: 'blocks', focus: 'shared-city' })
    expect(jc('custom[0].tasks', { section: 'custom_1' })).toMatchObject({ cat: 'shared', sub: 'custom', focus: 'custom-custom_1' })
    expect(jc('clean[0]')).toMatchObject({ cat: 'shared', sub: 'regex', focus: 'clean-list' })
    expect(jc('preview.city')).toMatchObject({ cat: 'task', side: 'preview' })
    expect(jc('basedOn')).toEqual({ cat: 'compare' })
    expect(jc('tasks.narrate.rules.diff[0]', { task: 'narrate', section: 'role' })).toMatchObject({ cat: 'task', key: 'narrate', focus: 'sec-narrate-role' })
  })
})

describe('9 整頁', () => {
  it('三欄的殼：左樹、中編輯、右預覽；三個分頁；手機的三個頁簽', async () => {
    const { ws, pinia } = await setup({ act: false })
    const h = await render(pinia, AiWorkshopScreen)
    expect(h).toContain('data-set-name')
    expect(h).toContain('預設組')
    expect(h).toContain('data-task-page')
    expect(h).toContain('c-tree')
    expect(h).toContain('c-side')
    expect(h).toContain('和預設比較')
    expect(h).toContain('提示詞組與匯入')
    expect(h).toContain('清單')
    expect(h).not.toContain('data-head-counts') // 沒有錯就不寫（v0.1.9 E3）
    ws.top = 'compare'
    expect(await render(pinia, AiWorkshopScreen)).toContain('data-compare-page')
    ws.top = 'sets'
    expect(await render(pinia, AiWorkshopScreen)).toContain('data-sets')
    ws.top = 'shop'
    ws.cat = 'chains'
    expect(await render(pinia, AiWorkshopScreen)).toContain('data-chains')
    ws.cat = 'route'
    expect(await render(pinia, AiWorkshopScreen)).toContain('data-route-pane')
  })
  it('手機版面：窄螢幕改成「清單／編輯／預覽與檢查」三個頁簽，桌機是三欄', async () => {
    const { pinia } = await setup({ act: false })
    const h = await render(pinia, AiWorkshopScreen)
    expect(h).toContain('class="panes"')
    for (const t of ['清單', '編輯', '預覽與檢查']) expect(h).toContain(t)
    expect(count(h, /class="[^"]*\bc-(tree|edit|side)\b/g)).toBe(3)
  })
  it('treeGroups 只列引擎有的；text 與 intent 在沒有登記時不列槽', () => {
    const t = (key: string, group: PromptTargetInfo['group'], groupName: string): [string, PromptTargetInfo] => [key, { key, task: key.split(':')[0]!, name: key, group, groupName, owner: 'x', size: null }]
    expect(treeGroups({ targets: new Map([t('narrate', 'turn', '每一回合'), t('text:a', 'text', '文字槽'), t('intent:b', 'intent', '判讀')]) })).toEqual([{ name: '每一回合', keys: ['narrate'] }])
  })
})

describe('10 只收被引擎認得的', () => {
  it('sanitizePromptset 的清理就是切換時的提醒（不擋）', () => {
    const r = sanitizePromptset({ format: 'cpp-promptset', hard: { H5: false }, tasks: {} })
    expect(r.notes.length).toBeGreaterThan(0)
  })
})
