// 驗收：dev/work/M7-deferred-entry.md（cpp-ui）。推遲功能補接的入口：戰鬥外的預備技能與姿態、感官擂台，與追加的六項（編輯器空白值、誰會擲、計數器、
// 世界包載入報告、開新局帶 packs、鏈的名字）。引擎用真的（AI 關著），內容是示意世界包（開局的倉庫區有擂台的報名處）。
// 畫面用 Vue 的伺服器端渲染轉成 HTML 檢查（沒有瀏覽器）；「點按鈕」就是呼叫 store 的動作（元件的 onclick 只是接上它們）。

import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import { createSSRApp } from 'vue'
import type { Component } from 'vue'
import { renderToString } from 'vue/server-renderer'
import type { WorldPack } from '@engine/src'
import { blankField, buildUsage, previewWorld } from '@engine/src'
import { CORE_PACK } from '@engine/data'
import { FIELD_TABLES } from '@engine/data/schemas'
import { allFeatures } from '@engine/src/features'
import { oddsOf } from '@engine/src/features/arena'
import { useEngine } from '../../src/stores/engine'
import { useEditor } from '../../src/stores/editor'
import { memoryStorage } from '../../src/lib/packStore'
import { counterRows } from '../../src/lib/counterView'
import { DRAFT } from '../commission/fixtures'
import { demoPack, demoStartFeature, DEMO_PACK_ID } from '../../src/data/demo'
import OutOfFight from '../../src/components/abilities/OutOfFight.vue'
import ArenaDialog from '../../src/dialogs/ArenaDialog.vue'
import SkillTreeDialog from '../../src/dialogs/SkillTreeDialog.vue'
import FieldRow from '../../src/components/editor/FieldRow.vue'
import NpcLifeReach from '../../src/components/editor/NpcLifeReach.vue'
import mainSrc from '../../src/screens/MainScreen.vue?raw'
import skillTreeSrc from '../../src/dialogs/SkillTreeDialog.vue?raw'
import fieldRowSrc from '../../src/components/editor/FieldRow.vue?raw'
import { mountHeadless } from '../helpers/headlessMount'

vi.mock('../../src/router', () => ({ FULL_PAGES: [{ path: '/', name: '主畫面' }], router: {} }))

type Eng = ReturnType<typeof useEngine>
type Rec = Record<string, unknown>

const router = () => createRouter({ history: createMemoryHistory(), routes: [{ path: '/:rest(.*)*', component: { render: () => null } }] })
async function render(pinia: ReturnType<typeof createPinia>, comp: Component, props: Rec = {}): Promise<string> {
  const r = router()
  await r.push('/')
  await r.isReady()
  const app = createSSRApp(comp, { entryId: 1, ...props })
  app.use(pinia)
  app.use(r)
  return (await renderToString(app)).replace(/<!--[\s\S]*?-->/g, '')
}
const text = (h: string) => h.replace(/<[^>]+>/g, '')
/** 帶某個屬性的那個標籤 */
const tagOf = (html: string, attr: string): string => html.match(new RegExp(`<[^>]*${attr}(?![\\w-])[^>]*>`))?.[0] ?? ''

/** 開一局（示意世界包、真的建角）；回傳引擎的 store 與 pinia */
function start(o: { rules?: object } = {}): { e: Eng; pinia: ReturnType<typeof createPinia> } {
  const pinia = createPinia()
  setActivePinia(pinia)
  const e = useEngine()
  expect(e.newGame({ seed: 7, draft: DRAFT as never, ...(o.rules ? { rules: o.rules } : {}) })).toEqual([])
  e.setAi({ useAi: false })
  return { e, pinia }
}
/** 把技能放進主角的「學會了」與「裝著」（不經學習與換配置：它們是別的功能的測試） */
function give(e: Eng, ids: string[], equip = ids): void {
  const pc = e.state.pc!
  const mine = e.skills.mine()
  e.ledger([{ op: 'actor.ext', id: pc, key: 'abilities', value: { ...mine, learned: [...new Set([...mine.learned, ...ids])], equipped: [...new Set([...mine.equipped, ...equip])] } } as never])
}
/** 倉庫區的擂台：示意包裡設施種類是 fac_arena 的那一格 */
function arenaSpot(): { block: string; marker: string } {
  const blk = ((demoPack().content as Rec).block as Array<{ id: string; facilities?: Record<string, { type: string }> }>).find(b => Object.values(b.facilities ?? {}).some(f => f.type === 'fac_arena'))!
  return { block: blk.id, marker: Object.entries(blk.facilities!).find(([, f]) => f.type === 'fac_arena')![0] }
}
/** 今天的對手（引擎照存檔的種子抽；站在擂台上才有） */
const foesToday = (e: Eng): string[] => e.arena.view({ stake: 0 })!.today.map(t => t.foe)
async function toArena(e: Eng): Promise<void> {
  const s = arenaSpot()
  expect((await e.world.arrive(s.block, s.marker)).status).toBe('applied')
}
const lastAction = (e: Eng): string | undefined => e.state.reports.filter(r => r.action !== 'text.fill').at(-1)?.action

beforeEach(() => setActivePinia(createPinia()))

describe('1 預備技能', () => {
  it('技能樹對話框的過時註解改掉了，最上面是戰鬥外的預備與姿態', () => {
    expect(skillTreeSrc).not.toContain('預備引擎還沒有')
    expect(skillTreeSrc).toContain('OutOfFight')
  })

  it('沒學預備也沒學姿態：這一塊不出現', async () => {
    const { pinia } = start()
    expect(await render(pinia, OutOfFight)).not.toContain('data-out-panel')
  })

  it('學會了的預備列出來；沒裝上灰掉、原因逐字是引擎的 prepBlock；裝上之後可以準備', async () => {
    const { e, pinia } = start()
    give(e, ['sk_fixer_prep'], [])
    expect(e.abilities.prep.list().map(a => a.id)).toEqual(['sk_fixer_prep'])
    const why = e.abilities.prep.block('sk_fixer_prep')
    expect(why).toContain('要先裝上')
    let h = await render(pinia, OutOfFight)
    const btn = tagOf(h, 'data-act="prep:sk_fixer_prep"')
    expect(btn).toContain('aria-disabled="true"')
    expect(btn).toContain(`title="${why}"`)
    expect(text(h)).toContain(why!)
    // 裝上：按鈕亮起、沒有原因
    give(e, ['sk_fixer_prep'])
    expect(e.abilities.prep.block('sk_fixer_prep')).toBeNull()
    h = await render(pinia, OutOfFight)
    expect(tagOf(h, 'data-act="prep:sk_fixer_prep"')).not.toContain('aria-disabled')
    expect(h).not.toContain('data-prep-why')
  })

  it('準備：走 abilities.prep.do，報告 ability.prep 進紀錄，現在準備好的列出它（範圍照引擎記的）', async () => {
    const { e, pinia } = start()
    give(e, ['sk_fixer_prep'])
    expect(await render(pinia, OutOfFight)).toContain('data-prepared-none')
    const n = e.state.reports.length
    const r = e.abilities.prep.do('sk_fixer_prep')
    expect(r.why).toBeNull()
    expect(r.result).toBe('prepared')
    expect(e.state.reports.length).toBe(n + 1)
    expect(lastAction(e)).toBe('ability.prep')
    expect(e.skills.mine().prepared).toEqual([expect.objectContaining({ id: 'sk_fixer_prep', scope: 'next_battle' })])
    expect(e.abilities.prep.prepared().map(p => p.id)).toEqual(['sk_fixer_prep'])
    const h = await render(pinia, OutOfFight)
    expect(h).toContain('data-prepared="sk_fixer_prep"')
    expect(h).not.toContain('data-prepared-none')
    expect(text(h)).toContain('下一場現實戰鬥用掉')
  })

  it('每件委託的次數：沒有進行中的委託，引擎擋下並說要先指定委託（原因逐字顯示）', async () => {
    const { e, pinia } = start()
    give(e, ['sk_fixer_intel_net'])
    const why = e.abilities.prep.block('sk_fixer_intel_net')
    expect(why).toContain('委託')
    expect(e.abilities.prep.do('sk_fixer_intel_net').why).toBe(why)
    expect(text(await render(pinia, OutOfFight))).toContain(why!)
  })

  it('SkillTreeDialog 把這一塊放在樹的上面（學會了才有）', async () => {
    const { e, pinia } = start()
    give(e, ['sk_fixer_prep'])
    const h = await render(pinia, SkillTreeDialog)
    expect(h.indexOf('data-out-panel')).toBeGreaterThan(-1)
    expect(h.indexOf('data-out-panel')).toBeLessThan(h.indexOf('class="stv"'))
  })
})

describe('2 戰鬥外的姿態', () => {
  it('偽裝：進入、顯示目前的姿態、再按收起；報告 ability.stance', async () => {
    const { e, pinia } = start()
    give(e, ['sk_demo_disguise'])
    expect(e.abilities.stance.current()).toBeNull()
    expect(e.abilities.stance.block('sk_demo_disguise')).toBeNull()
    let h = await render(pinia, OutOfFight)
    expect(h).toContain('data-stance="sk_demo_disguise"')
    expect(text(tagOf(h, 'data-stance-now') + h.slice(h.indexOf('data-stance-now'), h.indexOf('data-stance-now') + 120))).toContain('沒有')
    expect(e.abilities.stance.set('sk_demo_disguise')).toBeNull()
    expect(lastAction(e)).toBe('ability.stance')
    expect(e.abilities.stance.current()).toBe('sk_demo_disguise')
    h = await render(pinia, OutOfFight)
    expect(h).toContain('data-stance-on')
    expect(text(h)).toContain('收起姿態')
    expect(text(h.slice(h.indexOf('data-stance-now'), h.indexOf('data-stance-now') + 120))).toContain('偽裝')
    expect(e.abilities.stance.set('sk_demo_disguise')).toBeNull()
    expect(e.abilities.stance.current()).toBeNull()
  })

  it('沒裝上、或只能在戰鬥裡開的姿態：灰掉，原因逐字是引擎的 stanceBlock', async () => {
    const { e, pinia } = start()
    give(e, ['sk_demo_disguise', 'sk_gunner_suppress_stance'], ['sk_gunner_suppress_stance'])
    const noEquip = e.abilities.stance.block('sk_demo_disguise')
    expect(noEquip).toContain('要先裝上')
    const inFight = e.abilities.stance.block('sk_gunner_suppress_stance')
    expect(inFight).toContain('只能在戰鬥裡開')
    expect(e.abilities.stance.set('sk_gunner_suppress_stance')).toBe(inFight)
    expect(e.abilities.stance.current()).toBeNull()
    const h = await render(pinia, OutOfFight)
    expect(tagOf(h, 'data-act="stance:sk_demo_disguise"')).toContain(`title="${noEquip}"`)
    expect(tagOf(h, 'data-act="stance:sk_gunner_suppress_stance"')).toContain('aria-disabled="true"')
    expect(text(h)).toContain(inFight!)
  })
})

describe('3 感官擂台', () => {
  it('入口：不在擂台的格子上 options.name 是 null、對話框說這裡不是擂台；主畫面的「這裡」在擂台上多一項', async () => {
    const { e, pinia } = start()
    expect(e.arena.options()!.name).toBeNull()
    expect(text(await render(pinia, ArenaDialog))).toContain('這裡不是感官擂台')
    expect(mainSrc).toContain("ui.openRoot('arena')")
    expect(mainSrc).toContain('e.arena.options()')
    await toArena(e)
    expect(e.arena.options()!.name).toBe('感官擂台')
  })

  it('對話框：規矩、戰績、級別、押多少、每個對手的賠率與贏了拿多少都等於引擎的報價', async () => {
    const { e, pinia } = start()
    await toArena(e)
    e.ledger([{ op: 'ext', key: 'arena', value: { wins: 3, losses: 1, announce: null } } as never])
    const opt = e.arena.options()!
    expect(opt.open).toBe(true)
    expect(opt.wins).toBe(3)
    const h = await render(pinia, ArenaDialog)
    expect(text(tagOf(h, 'data-record') + h.slice(h.indexOf('data-record'), h.indexOf('data-record') + 60))).toContain('3 勝 1 敗')
    expect(h).toContain('data-stake-max')
    for (const g of opt.grades) expect(h).toContain(`data-grade="${g}"`)
    expect(h.match(/data-foe-id=/g)).toHaveLength(foesToday(e).length)
    const view = e.arena.view({ stake: 0 })!
    for (const row of view.rows) {
      expect(row.block).toBeNull()
      const card = h.slice(h.indexOf(`data-foe-id="${row.foe}"`))
      const odds = /data-foe-odds[^>]*>×([\d.]+)</.exec(card)![1]
      expect(Number(odds)).toBe(row.quote!.odds)
      // 賠率就是引擎的 oddsOf（雙方感載上限）
      expect(row.quote!.odds).toBe(oddsOf(opt.rules, row.quote!.mine.cap, row.quote!.theirs.cap))
      expect(card).toContain(`data-enter="${row.foe}"`)
    }
    // 不同的對手賠率不同（感載上限不同）
    expect(new Set(view.rows.map(r => r.quote!.odds)).size).toBeGreaterThan(1)
  })

  it('押的上限照規則：超過一場最多押、超過現金都被引擎擋下，原因逐字顯示在按鈕上', async () => {
    const { e, pinia } = start()
    await toArena(e)
    e.ledger([{ op: 'cash', delta: 5000 - e.money.cash }])
    const max = e.arena.options()!.stake_max!
    expect(e.arena.problem({ foe: foesToday(e)[0]!, stake: max })).toBeNull()
    const over = e.arena.problem({ foe: foesToday(e)[0]!, stake: max + 1 })
    expect(over).toContain('最多押')
    // 對話框的 stake 是元件自己的狀態：直接用 store 問報價（元件讀的就是這一份）
    const view = e.arena.view({ stake: max + 1 })!
    expect(view.rows[0]!.block).toBe(over)
    expect(e.arena.enter({ foe: foesToday(e)[0]!, stake: max + 1 })).toBe(over)
    expect(e.inBattle).toBe(false)
    // 現金不夠
    e.ledger([{ op: 'cash', delta: -e.money.cash + 50 }])
    expect(e.arena.problem({ foe: foesToday(e)[0]!, stake: 100 })).toContain('現金不夠')
    expect(await render(pinia, ArenaDialog)).toContain('data-enter=')
  })

  it('報名開打：走 enterDraft，開一場現實戰場的一對一（只有主角與對手），報告 arena.enter，沒有報名就沒有戰鬥', async () => {
    const { e } = start()
    await toArena(e)
    expect(e.inBattle).toBe(false)
    e.ledger([{ op: 'cash', delta: 5000 - e.money.cash }])
    const foe = foesToday(e)[0]!
    const quote = e.arena.quote({ foe, stake: 200 })!
    expect(quote.payout).toBe(Math.floor(200 * quote.odds))
    expect(e.arena.block()).toBeNull()
    expect(e.arena.enter({ foe, stake: 200 })).toBeNull()
    expect(e.state.reports.some(r => r.action === 'arena.enter')).toBe(true)
    expect(e.inBattle).toBe(true)
    // 開打之後別的報名被擋下（原因是引擎的）
    expect(e.arena.block()).toContain('戰鬥中')
    expect(e.arena.enter({ foe, stake: 0 })).toContain('戰鬥中')
  })

  it('不在擂台、沒有橋：報名被擋下，原因是引擎的', async () => {
    const { e } = start()
    expect(e.arena.block()).toContain('不是感官擂台')
    expect(e.arena.enter({ foe: 'en_rouge_thug', stake: 0 })).toContain('不是感官擂台')
    expect(e.inBattle).toBe(false)
  })

  it('stores/engine.ts 只加了三組轉呼叫：abilities.prep、abilities.stance、arena', () => {
    const { e } = start()
    expect(Object.keys(e.abilities).sort()).toEqual(['prep', 'stance'])
    expect(Object.keys(e.arena).sort()).toEqual(['block', 'enter', 'odds', 'options', 'problem', 'problems', 'quote', 'view'])
  })
})

describe('4 編輯器的空白值用引擎的 blankField', () => {
  it('FieldRow 不再用介面自己的 blankFor（檔案刪了）；清單「加一筆」放進去的就是 blankField 的結果', () => {
    expect(fieldRowSrc).toContain('blankField')
    expect(fieldRowSrc).not.toContain('blankFor')
    const pinia = createPinia()
    setActivePinia(pinia)
    const ed = useEditor()
    ed.useStorage(memoryStorage())
    // 找一個有「清單」欄位的種類
    let found: { kind: string; key: string } | null = null
    const tabs = ed.allTabs
    outer: for (const t of tabs) {
      for (const k of t.kinds) {
        const table = FIELD_TABLES[k.kind]
        if (!table) continue
        ed.setCategory(t.id)
        ed.setKind(k.kind)
        const f = ed.model?.fields.find(x => x.widget === 'list' && x.item)
        if (f) { found = { kind: k.kind, key: f.key }; break outer }
      }
    }
    expect(found).not.toBeNull()
    ed.add()
    const f = ed.model!.fields.find(x => x.key === found!.key)!
    const m = mountHeadless(FieldRow, { field: f, at: [f.key], value: [], parent: ed.draft! }, [pinia])
    m.setup().addItem()
    const added = (ed.draft as Rec)[f.key] as unknown[]
    expect(added).toHaveLength(1)
    expect(added[0]).toEqual(blankField(ed.table!, f.item!))
    m.unmount()
  })
})

describe('5 誰會擲用引擎的 lifeRowReach', () => {
  it('身分類展開成世界裡的人、世界裡沒有的 id 列出來、沒寫 who 是所有人、寫了空的是誰都不擲', async () => {
    const pinia = createPinia()
    setActivePinia(pinia)
    const ed = useEditor()
    ed.useStorage(memoryStorage())
    ed.setCategory(ed.tabs.find(t => t.kinds.some(k => k.kind === 'npc_life'))!.category)
    ed.setKind('npc_life')
    ed.select('npc_life', ed.view.kinds.npc_life![0]!.id)
    ed.setField(['who'], undefined)
    expect(await render(pinia, NpcLifeReach)).toContain('data-reach-all')
    ed.setField(['who'], [])
    expect(await render(pinia, NpcLifeReach)).toContain('data-reach-none')
    ed.setField(['who'], ['runner', 'npc_nobody_here'])
    const h = await render(pinia, NpcLifeReach)
    expect(h).toContain('data-reach-class')
    expect(h).toContain('data-reach-missing')
    expect(text(h)).toContain('npc_nobody_here')
    // 展開的人就是世界裡 kind 是 runner 的（至少列得出一位，且都能點過去）
    const runners = ed.view.kinds.npc!.filter(n => (n.layers.at(-1)!.entry as Rec).kind === 'runner')
    expect(h.match(/data-reach-class-npc/g)?.length ?? 0).toBe(runners.length)
  })
})

describe('6 計數器：沒宣告的讀引擎的 undeclaredCounters', () => {
  it('counterRows 的「沒宣告」就是引擎的清單，帶引擎給的提醒；介面沒有自己的差集', () => {
    const pinia = createPinia()
    setActivePinia(pinia)
    const ed = useEditor()
    ed.useStorage(memoryStorage())
    const idx = ed.usageIndex
    const rows = counterRows(idx)
    expect(rows.filter(r => !r.declared).map(r => r.id)).toEqual(idx.undeclaredCounters.map(u => u.name))
    for (const u of idx.undeclaredCounters) expect(rows.find(r => r.id === u.name)!.note).toBe(u.msg)
    // 自己編一個：有人讀、沒宣告
    const view = ed.view
    const fake = buildUsage({ ...view, kinds: { ...view.kinds, counter: [] } }, FIELD_TABLES)
    const row2 = counterRows(fake)
    expect(row2.filter(r => !r.declared).map(r => r.id)).toEqual(fake.undeclaredCounters.map(u => u.name))
  })
})

const item = (id: string) => ({ id, name: '小東西', desc: '測試用。', category: 'consumable', grade: 1, size: 0, legal: 'free', price: 5, tags: [] })
const pack = (id: string): WorldPack => ({ format: 'cpp-worldpack', id, name: `包 ${id}`, version: 1, role: 'player', content: { item: [item(`it_${id}_a`)] } } as WorldPack)

describe('7 載入報告用 previewWorld', () => {
  it('previewPacks 的報告等於引擎 previewWorld 的，不動進行中的局', () => {
    const { e } = start()
    const before = JSON.stringify(e.state)
    const rep = e.previewPacks([pack('p1')]).report!
    expect(rep.packs.some(r => r.id === 'p1')).toBe(true)
    const direct = previewWorld([pack('p1')], { features: [...allFeatures(), demoStartFeature()], content: [CORE_PACK, demoPack()] }).report
    expect(rep.packs.map(r => `${r.id}:${r.status}:${r.applied}`)).toEqual(direct.packs.map(r => `${r.id}:${r.status}:${r.applied}`))
    expect(rep.packs.map(r => r.id)).toContain(DEMO_PACK_ID)
    expect(JSON.stringify(e.state)).toBe(before)
    expect(e.report.packs.some(r => r.id === 'p1')).toBe(false)
  })
})

describe('8 開新局帶 packs', () => {
  it('newGame({ packs })：世界包跟著開局一起套上，載入報告換成新的', () => {
    const { e } = start()
    expect(e.report.packs.some(r => r.id === 'p1')).toBe(false)
    expect(e.newGame({ seed: 3, draft: DRAFT as never, packs: [pack('p1')] })).toEqual([])
    expect(e.report.packs.some(r => r.id === 'p1' && r.status === 'ok')).toBe(true)
    expect(e.state.packs?.map(p => p.id)).toEqual(['p1'])
  })

  it('建角被擋下：進行中的局、載入報告、套上的包完全不動（連開局次數都不加）', () => {
    const { e } = start()
    const before = JSON.stringify(e.state)
    const report = e.report
    const seq = e.newGameSeq
    const blocked = e.newGame({ seed: 3, draft: { ...DRAFT, name: '' } as never, packs: [pack('p1')] })
    expect(blocked.length).toBeGreaterThan(0)
    expect(JSON.stringify(e.state)).toBe(before)
    expect(e.report).toBe(report)
    expect(e.report.packs.some(r => r.id === 'p1')).toBe(false)
    expect(e.newGameSeq).toBe(seq)
    // 之後不帶 packs 照現在的世界開
    expect(e.newGame({ seed: 4, draft: DRAFT as never })).toEqual([])
    expect(e.report.packs.some(r => r.id === 'p1')).toBe(false)
  })

  it('換了世界（kernel）之後，綁在 kernel 上的設定（成人場景的模式）重新套上', () => {
    const { e } = start()
    e.scene.setMode('full')
    expect(e.scene.modeOfEngine()).toBe('full')
    expect(e.newGame({ seed: 5, draft: DRAFT as never, packs: [pack('p1')] })).toEqual([])
    expect(e.scene.modeOfEngine()).toBe('full')
    e.scene.setMode('simple')
    expect(e.newGame({ seed: 6, draft: DRAFT as never, packs: [] })).toEqual([])
    expect(e.scene.modeOfEngine()).toBe('simple')
  })
})
