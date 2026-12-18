// 驗收測試：dev/work/0ks-engine.md（繁簡轉換的引擎那一半；dev/adr/0129）的介面這一半。
// 1. 比對鍵 textKey：逐字轉簡體、長度不變、沒有中文的原樣；建 Game 時注入（GameOptions.textFold）。
// 2. 世界編輯器的 ⌘K 與任務設計師找人：輸入簡體找得到繁體的資料（同一把比對鍵）。
// 3. AI 工坊的預覽與試跑：輸出簡體時看到的是實際送出的（轉過的）請求；引擎排出來的那一份不動。
// 引擎用真的；store 照 QD-8、M7-ui-workshop 的做法建。

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { FakeProvider, designerPeopleGroups } from '@engine/src'
import type { PreviewView, PromptPreview, TrialResult } from '@engine/src'
import { textKey } from '../../src/i18n/script'
import { setOutputLanguage, toOutputPreview, toOutputTrial } from '../../src/i18n/outputScript'
import { useEngine } from '../../src/stores/engine'
import { useEditor } from '../../src/stores/editor'
import { useSettings } from '../../src/stores/settings'
import { useWorkshop } from '../../src/stores/workshop'
import { memoryPromptsets } from '../../src/lib/promptStore'
import { memoryUsage } from '../../src/lib/usageStore'
import { DRAFT, PACK } from '../commission/fixtures'

vi.mock('../../src/router', () => ({ FULL_PAGES: [{ path: '/', name: '主畫面' }], router: {} }))
vi.setConfig({ testTimeout: 300_000 })

const SRC = import.meta.glob(['../../src/stores/engine.ts'], { query: '?raw', import: 'default', eager: true }) as Record<string, string>

beforeEach(() => {
  setActivePinia(createPinia())
  vi.stubGlobal('document', { documentElement: { dataset: {} } })
})
afterEach(() => setOutputLanguage('zh-Hant'))

async function setup(o: { act?: boolean } = {}) {
  const pinia = createPinia()
  setActivePinia(pinia)
  const e = useEngine()
  e.newGame({ seed: 7, testContent: [PACK], testProvider: new FakeProvider() })
  expect(e.createCharacter(DRAFT)).toEqual([])
  e.setAi({ useAi: true })
  if (o.act) {
    expect((await e.act({ kind: 'free', text: '我看看四周的霓虹招牌' })).status).toBe('applied')
    await e.textIdle()
  }
  const ws = useWorkshop()
  ws.useStorage(memoryPromptsets())
  ws.useUsageStorage(memoryUsage())
  await ws.load()
  return { e, ws, ed: useEditor(), settings: useSettings(), pinia }
}

describe('比對鍵 textKey', () => {
  it('逐字轉簡體、長度不變；沒有中文的原樣傳回', () => {
    expect(textKey('鳴鐘藥局的販賣機')).toBe('鸣钟药局的贩卖机')
    for (const s of ['乾哥', '幹巷', '後勁十足', '頭髮與發財', '霓虹東街 3 號']) expect(textKey(s).length).toBe(s.length)
    expect(textKey('npc_fengfeng')).toBe('npc_fengfeng')
    expect(textKey('')).toBe('')
    // 已經是簡體的：再轉一次一樣（比對兩邊都轉）
    expect(textKey(textKey('縫縫'))).toBe(textKey('縫縫'))
  })
  it('建 Game 時注入（不分 AI 的輸出語言一律給）', () => {
    const src = SRC['../../src/stores/engine.ts']!
    expect(src).toMatch(/new Game\(\{[^\n]*textFold: textKey/)
  })
})

describe('世界編輯器 ⌘K 與任務設計師找人：繁簡不分', () => {
  it('⌘K 輸入簡體找得到繁體的人；輸入繁體照舊', async () => {
    const { ed } = await setup()
    ed.query = '缝缝'
    expect(ed.hits.some(h => h.kind === 'npc' && h.id === 'npc_fengfeng')).toBe(true)
    ed.query = '縫縫'
    expect(ed.hits.some(h => h.kind === 'npc' && h.id === 'npc_fengfeng')).toBe(true)
    ed.query = 'zzzz_no_one'
    expect(ed.hits).toEqual([])
  })
  it('任務設計師找人：簡體的名字、本業都找得到（傳同一把比對鍵）；不傳照舊只比原文', async () => {
    const { ed } = await setup()
    const byName = designerPeopleGroups(ed.view, [], '缝缝', textKey).flatMap(g => g.rows)
    expect(byName.some(r => r.id === 'npc_fengfeng')).toBe(true)
    const byJob = designerPeopleGroups(ed.view, [], '无照改造', textKey).flatMap(g => g.rows)
    expect(byJob.some(r => r.id === 'npc_fengfeng')).toBe(true)
    expect(designerPeopleGroups(ed.view, [], '缝缝').flatMap(g => g.rows).some(r => r.id === 'npc_fengfeng')).toBe(false)
  })
})

describe('AI 工坊：預覽與試跑看到的是實際送出的寫法', () => {
  const VIEW = {
    task: 'narrate', target: 'narrate', adult: false,
    rows: [{ id: 'rules.role', text: '你是說書人，用繁體中文寫。', chars: 13 }],
    preview: { request: { task: 'narrate', system: '規則：正文用繁體中文寫。', messages: [{ role: 'user', content: '本次要求：寫霓虹東街' }] } },
  } as unknown as PreviewView & { preview: PromptPreview }
  const TRIAL = {
    task: 'narrate', status: 'done',
    request: { system: '規則：正文用繁體中文寫。', user: '寫霓虹東街', rows: [{ id: 'rules.role', text: '說書人' }] },
    answer: { raw: '霓虹燈還亮著。' },
  } as unknown as TrialResult

  it('輸出繁體：原物傳回', () => {
    expect(toOutputPreview(VIEW, 'zh-Hant')).toBe(VIEW)
    expect(toOutputTrial(TRIAL, 'zh-Hant')).toBe(TRIAL)
  })
  it('輸出簡體：每一塊、請求、試跑送的 system／user 都轉；回答照原樣；原物不動', () => {
    const v = toOutputPreview(VIEW, 'zh-Hans')
    expect(v.rows[0]!.text).toBe('你是说书人，用简体中文写。')
    expect(v.preview.request.system).toBe('规则：正文用简体中文写。')
    expect(v.preview.request.messages[0]!.content).toBe('本次要求：写霓虹东街')
    expect(VIEW.rows[0]!.text).toBe('你是說書人，用繁體中文寫。')
    const t = toOutputTrial(TRIAL, 'zh-Hans')
    expect(t.request!.system).toBe('规则：正文用简体中文写。')
    expect(t.request!.user).toBe('写霓虹东街')
    expect(t.request!.rows[0]!.text).toBe('说书人')
    expect(t.answer.raw).toBe('霓虹燈還亮著。')
    expect(TRIAL.request!.user).toBe('寫霓虹東街')
    // 沒有請求（輸入不合）：原物傳回
    const none = { ...TRIAL, request: null } as TrialResult
    expect(toOutputTrial(none, 'zh-Hans')).toBe(none)
  })
  it('store：設定改成簡體，預覽的每一塊與請求跟著變；改回繁體回到原樣', async () => {
    const { ws, settings } = await setup({ act: true })
    ws.selectTask('narrate')
    const hant = ws.preview
    expect(hant.ok).toBe(true)
    if (!hant.ok) return
    const text = (p: ReturnType<typeof useWorkshop>['preview']): string => p.ok ? p.view.rows.map(r => r.text).join('\n') + p.view.preview.request.system : ''
    expect(text(hant)).toContain('繁體')
    settings.s.language = 'zh-Hans'
    const hans = ws.preview
    expect(hans.ok).toBe(true)
    if (!hans.ok) return
    expect(text(hans)).not.toContain('繁體')
    expect(text(hans)).toContain('简体')
    expect(hans.view.rows.length).toBe(hant.view.rows.length)
    expect(hans.view.rows.map(r => r.text.length)).toEqual(hant.view.rows.map(r => r.text.length))
    settings.s.language = 'zh-Hant'
    expect(text(ws.preview)).toBe(text(hant))
  })
  it('store：輸出簡體時試跑，畫面上的「這一次送的請求」是簡體；回傳給呼叫的人的原物不動', async () => {
    const { ws, settings } = await setup()
    settings.s.language = 'zh-Hans'
    const sample = ws.trialSourceList('narrate').find(s => s.kind === 'sample')!
    const r = await ws.runTrialNow(sample)
    expect(r?.status).toBe('done')
    const shown = ws.trialState.result!
    expect(shown.request!.system).toBe(textKey(r!.request!.system.split('繁體中文').join('簡體中文')))
    expect(shown.request!.system).not.toBe(r!.request!.system)
    expect(shown.request!.rows.map(x => x.text.length)).toEqual(r!.request!.rows.map(x => x.text.length))
  })
})
