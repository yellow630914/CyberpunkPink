// 驗收測試：dev/work/M5-ui-opinion.md（cpp-ui）。輿論戰的畫面接引擎：開戰前的準備（編輯台、帶料、開場、外包）、棋盤、手牌、右欄、技能（links、block、when、姿態）、
// 待扣、收買與找上門、結算卡、副本（選面、準備、三選一、重來、被帶走的戰敗入口）、素材與頻道的入口、舊 Demo 的檔案拿掉。
// 引擎用真的（allFeatures 的 opinion、media、commission、fixer、defeat）；內容是測試自帶的最小內容（bare；0cy 2C-b 之後不再用示意世界包，三階段的輿論委託與它的議題、對手也是這個檔自己帶的）。
// 畫面用 Vue 的伺服器端渲染轉成 HTML 檢查（沒有瀏覽器）；「點按鈕」就是呼叫 store 的 opinion 動作（元件的 onclick 只是接上它們）。

import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import { createSSRApp } from 'vue'
import type { Component } from 'vue'
import { renderToString } from 'vue/server-renderer'
import { Game, FakeProvider, toMinutes } from '@engine/src'
import type { ContentPack, Feature, Kernel } from '@engine/src'
import { CORE_PACK } from '@engine/data'
import { allFeatures } from '@engine/src/features'
import { DEFAULT_OPINION_RULES, bringOptions, opinionView, outsourceChance, playCard, readWar } from '@engine/src/features/opinion'
import { slotNameAt } from '@engine/src/features/opinion/model'
import { makeActor } from '@engine/src/testkit'
import { useUi } from '../../src/stores/ui'
import { defeatView } from '@engine/src/features/defeat'
import { useEngine } from '../../src/stores/engine'
import { DRAFT, PACK } from '../commission/fixtures'
import OpBoard from '../../src/components/opinion/OpBoard.vue'
import OpHand from '../../src/components/opinion/OpHand.vue'
import OpSide from '../../src/components/opinion/OpSide.vue'
import OpBribe from '../../src/components/opinion/OpBribe.vue'
import OpVisit from '../../src/components/opinion/OpVisit.vue'
import OpLost from '../../src/components/opinion/OpLost.vue'
import OpEnd from '../../src/components/opinion/OpEnd.vue'
import OpLog from '../../src/components/opinion/OpLog.vue'
import PrepPanel from '../../src/components/opinion/PrepPanel.vue'
import SelfStart from '../../src/components/opinion/SelfStart.vue'
import { RunPage as RunTab } from '../commission/runPage'
import OpinionScreen from '../../src/screens/OpinionScreen.vue'
import mainSrc from '../../src/screens/MainScreen.vue?raw'
import { inRunMode } from '../../src/lib/runMode'
import { mountHeadless } from '../helpers/headlessMount'
import { emblemOf, returnTo, windPos } from '../../src/lib/opinionView'

vi.mock('../../src/router', () => ({ FULL_PAGES: [{ path: '/', name: '主畫面' }], router: {} }))

type Rec = Record<string, unknown>
/** 原始碼（掃描用；不用 node:fs，走 vite 的 raw 匯入） */
const SRC = import.meta.glob(['../../src/screens/OpinionScreen.vue', '../../src/components/opinion/*.vue'], { query: '?raw', import: 'default', eager: true }) as Record<string, string>
const readSrc = (name: string): string => SRC[`../../src/${name}`] ?? ''
type Eng = ReturnType<typeof useEngine>
type Pinia = ReturnType<typeof createPinia>

const routerOf = () => createRouter({ history: createMemoryHistory(), routes: [{ path: '/:rest(.*)*', component: { render: () => null } }] })
async function render(pinia: Pinia, comp: Component, props: Rec = {}, route = '/'): Promise<string> {
  const r = routerOf()
  await r.push(route)
  await r.isReady()
  const app = createSSRApp(comp, props)
  app.use(pinia)
  app.use(r)
  return (await renderToString(app)).replace(/<!--[\s\S]*?-->/g, '')
}
const text = (h: string): string => h.replace(/<[^>]+>/g, '')
const tagOf = (h: string, attr: string): string => h.match(new RegExp(`<[^>]*${attr}(?![\\w-])[^>]*>`))?.[0] ?? ''
const after = (h: string, attr: string, n = 400): string => { const i = h.indexOf(attr); return i < 0 ? '' : h.slice(i, i + n) }
/** 帶某個屬性的那個元素裡的字（到下一個標籤為止）；元素裡還有標籤時用 after + text */
const inner = (h: string, attr: string): string => h.match(new RegExp(`<[^>]*${attr}(?![\\w-])[^>]*>([^<]*)`))?.[1] ?? ''
const count = (h: string, re: RegExp): number => (h.match(re) ?? []).length

// ---- 測試自帶的最小內容（bare）：一個議題、幾個對手、幾個招 ----
const TOPIC = {
  id: 'tp_t', name: '測試議題', kind: 'ignite', grade: 2, scores: { kaleido: 3, sakura: 2, nightingale: 1, tape: 1, doujin: 1, fanclub: 1, whisper: 1, wall: 1, relay: 0 },
  involves: { factions: ['hizakura'], people: [], types: ['crime'] },
}
const foe = (id: string, extra: Rec = {}): Rec => ({ id, name: `對手${id}`, faction: 'hizakura', strength: 1, start: 'opposite', cell_priority: {}, actions: [{ do: 'release', when: 'always' }], ...extra })
const IDLE = foe('pr_idle', { actions: [{ do: 'release', when: 'round > 99' }] })
const BRIBER = foe('pr_bribe', { actions: [{ do: 'release', when: 'round > 99' }], once: [{ do: 'bribe', when: 'always', offer_per_grade: 1000 }] })
const VISITOR = foe('pr_visit', { capture: true, actions: [{ do: 'release', when: 'round > 99' }], once: [{ do: 'visit', when: 'always' }] })

/** 輿論戰的招與被動（測試用的 opinion.moves、opinion.passives 回答）：能用的、固定灰掉的、時機不對的、要選連動的、換姿態的 */
const MOVES: Feature = {
  id: 'ui_op_moves',
  install(k: Kernel) {
    const hooks = k.hooks as unknown as { on: (n: string, o: string, f: (p: { desk: string[] }) => unknown) => void }
    const base = (actor: string, id: string, name: string, cost: number, extra: Rec): Rec => ({ id, owner: 'ui_op_moves', actor, name, cost, effects: [{ kind: 'voice', amount: 2 }], ...extra })
    hooks.on('opinion.moves', 'ui_op_moves', ({ desk }) => {
      const a = desk[0]
      if (!a) return []
      return [
        base(a, 'm_voice', '加碼發稿', 1, { limit: { per: 'war', n: 2 } }),
        base(a, 'm_block', '請人情的招', 1, { block: '這一招要用人情。' }),
        base(a, 'm_when', '後半場的招', 1, { when: 'round >= 3' }),
        base(a, 'm_link', '再用一次連動', 1, { effects: [{ kind: 'link_voice', amount: 2, pick: true, else: { skill: 'd20', dc: 10, pass: 1, fail: 0 } }] }),
        base(a, 'stance:sk_loud', '換成高調姿態', 0, { effects: [{ kind: 'stance', id: 'sk_loud' }] }),
        base(a, 'm_pay', '花錢請水軍', 1, { effects: [{ kind: 'out', effect: { kind: 'cash', amount: -300 } }, { kind: 'voice', amount: 1 }] }),
      ]
    })
    hooks.on('opinion.passives', 'ui_op_moves', ({ desk }) => {
      const a = desk[0]
      if (!a) return []
      return [
        { id: 'p_calm', owner: 'ui_op_moves', actor: a, name: '穩健姿態', stance: 'sk_calm', open: true, mods: [] },
        { id: 'p_loud', owner: 'ui_op_moves', actor: a, name: '高調姿態', stance: 'sk_loud', mods: [] },
      ]
    })
  },
}

// ---- 一件三階段、主面是輿論的委託（從示意包搬來，這個檔自己帶）：一個議題、兩個公關對手（強度 1 的新手、強度 3 會追擊的老手），第一階段可以選現實或輿論 ----
const TOPIC3 = {
  id: 'tp_op3', name: '企業醜聞', kind: 'ignite', grade: 2,
  scores: { kaleido: 3, sakura: 2, nightingale: 1, tape: 1, doujin: 1, fanclub: 1, whisper: 1, wall: 1, relay: 0 },
  involves: { factions: ['hizakura'], people: [], types: ['醜聞', '罪證'] },
}
const JUNIOR = { id: 'pr_op3_junior', name: '小公司的公關', faction: 'hizakura', strength: 1, start: 'opposite', cell_priority: {}, actions: [{ do: 'release', when: 'always' }, { do: 'deny', when: 'round >= 2' }] }
const CHASER = {
  id: 'pr_op3_chaser', name: '老練的追擊手', faction: 'hizakura', strength: 3, start: 'opposite', cell_priority: {}, capture: true,
  actions: [{ do: 'chase', when: 'always' }, { do: 'release', when: 'always' }, { do: 'lawyer', when: 'round >= 3' }],
  once: [{ do: 'bribe', when: 'round >= 3', offer_per_grade: 800 }, { do: 'visit', when: 'round >= 5' }],
}
const OP3_PACK = { id: 'ui_op3_pack', content: { topic: [TOPIC3], pr_opponent: [JUNIOR, CHASER] } } as unknown as ContentPack
const opFace = (extra: Rec = {}): Rec => ({ rounds: 4, opponent: { strength: 1 }, branches: [{ id: 'assault', kind: 'assault' }, { id: 'talk', kind: 'talk', open: { voice: 1 } }], ...extra })
const OP3_COMMISSION = {
  id: 'cm_ui_op3', name: '企業醜聞的後帳', kind: 't_ui', main: 'opinion', scale: 'small', grade: 2, target_faction: 'hizakura', district: 'ui_d', conditions: [],
  opinion_setup: {
    topic: TOPIC3.id, opponent: { id: JUNIOR.id, strength: 1 }, base: { voice: 1 },
    from_links: [{ link: 'tip', voice: 2 }, { link: 'op_major', add_card: 'card_inside_scoop' }],
  },
  stages: [
    { name: '造勢', faces: { meat: { map: 'ui_room_a', encounter: [], goal: { kind: 'reach', at: 'T1' }, branches: [{ id: 'assault', kind: 'assault', entry: 'E1' }] }, opinion: opFace({ gives: 'tip' }) } },
    { name: '對質', faces: { opinion: opFace({ rounds: 4 }) } },
    { name: '決戰', faces: { opinion: opFace({ rounds: 6, opponent: { id: CHASER.id, strength: 3 } }) } },
  ],
  links: { tip: { type: 'open', name: '內線' } },
}
const OP3_OFFER_ID = 'of_ui_op3'
const OP3_OFFERS: Feature = {
  id: 'ui_op3_offers',
  install(k: Kernel) { k.hooks.on('fixer.offers', 'ui_op3_offers', ({ fixer }) => (fixer.id === 'fx_ui' ? structuredClone([{ id: OP3_OFFER_ID, title: '企業醜聞的後帳', brief: '把醜聞推上檯面。開打前可以把素材與片帶進牌庫，也可以把一場外包給名冊上的人。', reward: 1500, min_rep: 0, commission: OP3_COMMISSION, unknowns: [{ id: 'u_op_foe', cat: 'guard', text: '最後一場的對手是老練的追擊手。', reveal: { stage: 3 }, face: 'opinion' }] }]) as never : undefined)) },
}

let world: { packs: ContentPack[]; features: Feature[] } = { packs: [PACK], features: [] }
/** 一件三階段、全是輿論面的委託：對手會找上門、會抓人（整筆的對手資料寫在 opinion_setup） */
const VISIT_COMMISSION = {
  id: 'cm_ui_visit', name: '會抓人的對手', kind: 't_ui', main: 'opinion', scale: 'small', grade: 2, target_faction: 'hizakura', district: 'ui_d', conditions: [],
  opinion_setup: { topic: TOPIC, opponent: VISITOR },
  stages: ['甲', '乙', '丙'].map((name) => ({ name, faces: { opinion: { rounds: 4, branches: [{ id: 'assault', kind: 'assault' }] } } })),
  links: {},
}
const VISIT_OFFERS: Feature = {
  id: 'ui_visit_offers',
  install(k: Kernel) { k.hooks.on('fixer.offers', 'ui_visit_offers', ({ fixer }) => (fixer.id === 'fx_ui' ? structuredClone([{ id: 'of_ui_visit', title: '會抓人的對手', brief: '輿論。', reward: 500, commission: VISIT_COMMISSION, unknowns: [] }]) as never : undefined)) },
}

function bare(features: Feature[] = [], packs: ContentPack[] = []): { e: Eng; pinia: Pinia } {
  world = { packs: [PACK, ...packs], features }
  const pinia = createPinia()
  setActivePinia(pinia)
  const e = useEngine()
  e.newGame({ seed: 7, testContent: world.packs, testFeatures: features })
  expect(e.createCharacter(DRAFT)).toEqual([])
  e.ledger([{ op: 'cash', delta: 3000 - e.money.cash }])
  e.setAi({ useAi: false })
  return { e, pinia }
}
/** 另一個引擎實例讀同一份存檔：直接用引擎的函式算「正解」來和畫面比 */
function direct(e: Eng): Game {
  const g = new Game({ features: [...allFeatures(), ...world.features], content: [CORE_PACK, ...world.packs], fakeProvider: new FakeProvider() })
  expect(g.load(e.save())).toBeNull()
  return g
}
/** 直接放一段素材進素材庫（引擎的 media.make）；回傳它的編號 */
let seqN = 0
const footage = (e: Eng, o: Rec = {}): string => {
  const before = new Set(e.media.view().footage.map((f) => f.ref))
  seqN++
  expect(e.commit({
    summary: '素材',
    changes: [{
      op: 'media.make',
      footage: { title: `素材${seqN}`, text: '素材。', type: 'crime', quality: 3, authentic: 'real', exclusive: true, involves: { factions: ['hizakura'], people: [] }, uses: 3, made_at: toMinutes(e.state.time), origin: 'own', celebrity: false, self: false, adult: false, ...o },
    }] as never,
  })).toBeNull()
  return e.media.view().footage.find((f) => !before.has(f.ref))!.ref
}
const usesOf = (e: Eng, ref: string): number => e.media.view().footage.find((f) => f.ref === ref)!.uses
const SOLO = (extra: Rec = {}): never => ({ topic: TOPIC, foe: IDLE, ...extra }) as never
const start = async (e: Eng, extra: Rec = {}): Promise<void> => { expect((await e.opinion.start(SOLO(extra))).status).toBe('applied') }
const av = (e: Eng) => { const v = e.opinion.view(); if (!v.active) throw new Error('沒有戰役'); return v }
/** 打到分出勝負為止：每回合把能做的都做（出得起的牌、能佔就佔），結束回合；收買一律回絕、找上門直接結算 */
async function playAll(e: Eng, o: { capture?: boolean; cards?: boolean } = {}, limit = 40): Promise<void> {
  for (let i = 0; i < limit; i++) {
    const v = e.opinion.view()
    if (!v.active || v.turn === 'ended' || v.pending === 'lost') return
    if (v.pending === 'bribe') { await e.opinion.answerBribe(false); continue }
    if (v.pending === 'visit') { await e.opinion.resolveVisit(); continue }
    for (let n = 0; n < (o.cards === false ? 0 : 6); n++) {
      const cur = av(e)
      const idx = cur.hand.findIndex((h) => h.can && h.pick === null && h.kind !== 'means')
      if (idx < 0) break
      await e.opinion.play(idx)
    }
    if (o.capture !== false) for (const c of av(e).cells) if (c.can) { await e.opinion.capture(c.id); break }
    await e.opinion.endTurn()
  }
}

beforeEach(() => setActivePinia(createPinia()))

describe('1 開戰前的準備', () => {
  it('素材庫每一件進牌庫會是什麼牌、和議題的關係、不能進的原因：畫面寫的就是引擎的 bringOptions；假料沒有本事帶不進去（灰的、原因一樣）', async () => {
    const { e, pinia } = bare()
    const a = footage(e, { title: '碼頭的影片' })
    const half = footage(e, { title: '只有類型相同', involves: { factions: [], people: [] } })
    const fake = footage(e, { title: '假的料', authentic: 'forged' })
    const prep = e.opinion.prep(SOLO())
    expect(prep.block).toBeNull()
    expect(prep.topic!.name).toBe('測試議題')
    const want = bringOptions(direct(e).k, direct(e).state, { involves: TOPIC.involves })
    expect(want.length).toBe(3)
    const pick = { desk: [], bring: [], outsource: null }
    const h = await render(pinia, PrepPanel, { prep, pick })
    // 回合數旁邊寫整場要多久（v0.1.4 C1）；委託副本裡時間不走，不寫
    expect(text(after(h, 'data-whole-time', 60))).toContain(`打完約 ${prep.rounds * DEFAULT_OPINION_RULES.round_minutes / 60} 小時`)
    for (const o of want) {
      const row = after(h, `data-bring="${o.ref}"`, 900)
      expect(row).toContain(o.title)
      if (o.can) expect(text(row)).toContain(o.card!.name)
      else expect(text(row)).toContain(o.why!)
    }
    // 假料：灰的、原因是引擎的那一句
    const fo = want.find((o) => o.ref === fake)!
    expect(fo.can).toBe(false)
    expect(tagOf(h, `data-bring="${fake}"`)).toContain('aria-disabled="true"')
    expect(text(after(h, `data-bring="${fake}"`, 900))).toContain(fo.why!)
    expect(tagOf(h, `data-bring="${a}"`)).not.toContain('aria-disabled')
    // 和議題的關係：全額、減半；每件都寫「會扣 1 次」
    expect(text(after(h, `data-bring="${a}"`, 900))).toContain('全額')
    expect(text(after(h, `data-bring="${half}"`, 900))).toContain('減半')
    expect(count(h, /data-bring-uses/g)).toBe(3)
    expect(text(h)).toContain('會扣 1 次')
  })

  it('選兩件開戰：兩件各少一次、牌庫裡有它們；準備時（取消）不扣', async () => {
    const { e } = bare()
    const a = footage(e, { title: '甲' })
    const b = footage(e, { title: '乙' })
    // 準備（看牌、看預覽、選）是純函式：次數不變、沒有戰役
    e.opinion.prep(SOLO())
    e.opinion.bring(TOPIC)
    expect(usesOf(e, a)).toBe(3)
    expect(e.opinion.view().active).toBe(false)
    await start(e, { bring: [a, b] })
    expect(usesOf(e, a)).toBe(2)
    expect(usesOf(e, b)).toBe(2)
    const v = av(e)
    expect(v.brought.map((x) => x.name).sort()).toEqual(['乙', '甲'])
    const w = readWar(direct(e).state)!
    expect(w.brought.map((x) => x.ref).sort()).toEqual([a, b].sort())
  })

  it('誰坐編輯台：選項是引擎的 deskOptions（每人的編輯點與每一項）；選兩個人開戰，座位有兩個', async () => {
    const { e, pinia } = bare()
    const opts = e.opinion.desk()
    expect(opts.length).toBeGreaterThan(0)
    const pick = { desk: [], bring: [], outsource: null }
    const h = await render(pinia, PrepPanel, { prep: e.opinion.prep(SOLO()), pick })
    for (const o of opts) {
      expect(h).toContain(`data-desk="${o.actor}"`)
      expect(text(after(h, `data-desk="${o.actor}"`, 600))).toContain(`每回合編輯點 ${o.ep}`)
    }
    expect(opts[0]!.parts.map((x) => x.label)).toContain('基礎')
    await start(e)
    expect(av(e).seats.length).toBe(1)
  })

  it('編輯台人數：上限讀引擎的 deskOptions.max；選第三個人時沒有默默失敗，有原因；不直接改傳進來的 pick（改用 update:pick）', async () => {
    const { e, pinia } = bare()
    for (const id of ['m1', 'm2']) {
      expect(e.commit({ summary: '夥伴', changes: [{ op: 'actor.add', actor: makeActor({ id, name: `夥伴${id}`, role: 'companion', gender: 'female' }) }, { op: 'party', id }] as never })).toBeNull()
    }
    const opts = e.opinion.desk()
    expect(opts.length).toBe(3)
    const max = opts[0]!.max
    expect(max).toBe(2)
    const pick = { desk: [] as string[], bring: [] as string[], outsource: null as string | null }
    const frozen = JSON.stringify(pick)
    const r = routerOf()
    await r.push('/')
    await r.isReady()
    const updates: Array<typeof pick> = []
    const m = mountHeadless(PrepPanel, { prep: e.opinion.prep(SOLO()), pick, 'onUpdate:pick': (p: typeof pick) => { updates.push(p); Object.assign(pick, p) } }, [pinia, r])
    const ui = useUi()
    const toast = vi.spyOn(ui, 'toast')
    try {
      m.setup().toggleDesk(opts[0]!.actor)
      m.setup().toggleDesk(opts[1]!.actor)
      expect(pick.desk).toEqual([opts[0]!.actor, opts[1]!.actor])
      expect(toast).not.toHaveBeenCalled()
      m.setup().toggleDesk(opts[2]!.actor)
      expect(pick.desk).toHaveLength(max)
      expect(toast).toHaveBeenCalledTimes(1)
      expect(toast.mock.calls[0]![0]).toContain(String(max))
      expect(updates).toHaveLength(2)
      expect(JSON.stringify(updates[0])).not.toBe(frozen)
    } finally { m.unmount(); toast.mockRestore() }
  })

  it('帶料的上限退路：沒有素材庫時 store 的 bringMax 等於引擎預設的 bring_max', () => {
    const { e } = bare()
    expect(e.opinion.bringMax()).toBe(e.opinion.rules().bring_max)
    expect(DEFAULT_OPINION_RULES.bring_max).toBe(e.opinion.rules().bring_max)
  })

  it('自己發起的入口：議題類型與目標勢力是引擎的清單；嫁禍多一個指定的格子；準備畫面有開戰鈕', async () => {
    const { pinia, e } = bare()
    expect(e.opinion.kinds().map((k) => k.id)).toEqual(['ignite', 'smear', 'douse', 'whitewash', 'frame'])
    expect(e.opinion.kinds().find((k) => k.id === 'frame')!.needsTarget).toBe(true)
    expect(e.opinion.factions().length).toBeGreaterThan(3)
    const h = await render(pinia, SelfStart)
    expect(h).toContain('data-self-kind')
    expect(h).toContain('data-self-faction')
    expect(h).toContain('data-self-start')
    expect(h).toContain('data-prep-desk')
  })

  it('一件料帶進輿論戰（素材的入口）與獨家直接開戰（頻道的入口）：引擎的 scoopSetup 決定；料先勾好', async () => {
    const { e, pinia } = bare()
    const ref = footage(e)
    expect(e.opinion.scoopBlock(ref)).toBeNull()
    const s = e.opinion.scoop(ref)
    expect(s.block).toBeNull()
    expect(s.setup!.bring).toEqual([ref])
    expect((s.setup!.topic as Rec).kind).toBe('ignite')
    const h = await render(pinia, SelfStart, { bring: ref, scoop: true })
    expect(h).toContain('data-self-bring-note')
    // 沒有這件料：引擎的原因
    expect(e.opinion.scoopBlock('ft_nope')).toContain('素材庫裡沒有')
  })
})

describe('2 棋盤、手牌、右欄', () => {
  it('棋盤九格的分數、擁有者、防守等於 opinionView；萬華鏡在正中央；對手的格子畫它勢力的徽記', async () => {
    const { e, pinia } = bare()
    await start(e)
    const v = av(e)
    const h = await render(pinia, OpBoard, { v, live: true, focus: 0, pick: null })
    expect(count(h, /data-cell=/g)).toBe(9)
    const order = [...h.matchAll(/data-cell="([^"]+)"/g)].map((m) => m[1])
    expect(order[4]).toBe('kaleido')
    for (const c of v.cells) {
      const row = after(h, `data-cell="${c.id}"`, 1400)
      expect(row).toContain(`data-owner="${c.owner ?? 'none'}"`)
      expect(row).toContain(`data-can="${c.can ? '1' : '0'}"`)
      expect(text(after(row, 'data-score', 40))).toContain(String(c.score))
      if (c.need !== null) expect(text(after(row, 'data-need', 60))).toContain(`要 ${c.need} 聲量`)
    }
    expect(emblemOf('tape', 'foe', 'hizakura')).toBe('em-hizakura')
    expect(h).toContain('emblems-sprite.svg#em-hizakura')
    expect(h).toContain('data-emblem="em-whisper"')
  })

  it('不相鄰的格子點了沒有送出任何報告（引擎擋、說原因）；格子上的「?」寫原因', async () => {
    const { e, pinia } = bare()
    await start(e)
    const before = e.state.reports.length
    const far = av(e).cells.find((c) => c.owner === null && !c.can)!
    expect(far.reason).toBeTruthy()
    const r = await e.opinion.capture(far.id)
    expect(r.status).toBe('refused')
    expect(r.reason).toBe(far.reason ?? r.reason)
    expect(e.state.reports.length).toBe(before)
    const h = await render(pinia, OpBoard, { v: av(e), live: true, focus: 0, pick: null })
    expect(tagOf(h, `data-cell="${far.id}"`)).toContain('data-can="0"')
    expect(tagOf(h, `data-cell="${far.id}"`)).toContain(`title="${far.reason}"`)
  })

  it('出一張料：聲量等於引擎的（另一個引擎實例出同一張）；編輯點不夠的牌是灰的並寫原因', async () => {
    const { e, pinia } = bare()
    await start(e)
    const v0 = av(e)
    const i = v0.hand.findIndex((h) => h.kind === 'fuel' && h.can)
    expect(i).toBeGreaterThanOrEqual(0)
    const g = direct(e)
    g.commit(playCard(g.k, g.state, { index: i }))
    const want = readWar(g.state)!.voice.you
    expect((await e.opinion.play(i)).status).toBe('applied')
    expect(av(e).voice.you).toBe(want)
    expect(av(e).voice.you).toBeGreaterThan(v0.voice.you)
    // 把編輯點花完：剩下的牌都灰
    for (let n = 0; n < 4; n++) { const k = av(e).hand.findIndex((h) => h.can); if (k >= 0) await e.opinion.play(k) }
    const v = av(e)
    expect(v.ep).toBe(0)
    const h = await render(pinia, OpHand, { v, live: true, selected: null })
    for (const c of v.hand) {
      expect(tagOf(h, `data-card="${c.index}"`)).toContain('data-can="0"')
      expect(tagOf(h, `data-card="${c.index}"`)).toContain('aria-disabled="true"')
      expect(text(after(h, `data-card="${c.index}"`, 700))).toContain(c.reason!)
    }
    expect(h).toContain('data-cost')
  })

  it('鍵盤：掛上 OpinionScreen 之後，對 window 按 1 出第一張手牌、按空白鍵結束回合（引擎的報告多了出牌、手牌少一張、回合前進）', async () => {
    const { e, pinia } = bare()
    await start(e)
    const first = av(e).hand[0]!
    expect(first.can, '測試局的第一張手牌要出得起').toBe(true)
    const handBefore = av(e).hand.length
    const r = routerOf()
    await r.push('/')
    await r.isReady()
    const m = mountHeadless(OpinionScreen, {}, [pinia, r])
    try {
      const settle = async (cond: () => boolean): Promise<void> => { for (let i = 0; i < 50 && !cond(); i++) await new Promise((res) => setTimeout(res, 0)) }
      const logBefore = e.opinion.log().length
      expect(m.key('1').defaultPrevented).toBe(true)
      await settle(() => av(e).hand.length < handBefore)
      expect(av(e).hand.length).toBe(handBefore - 1)
      expect(e.opinion.log().length).toBeGreaterThan(logBefore)
      const round = av(e).round
      expect(m.key(' ').defaultPrevented).toBe(true)
      await settle(() => av(e).round !== round)
      expect(av(e).round).toBe(round + 1)
      // 打字的時候（目標是輸入框）不攔
      const input = { closest: (sel: string) => (sel.includes('input') ? input : null) }
      const ev = Object.assign(new Event('keydown', { cancelable: true }), { key: '1' })
      Object.defineProperty(ev, 'target', { value: input })
      m.win.dispatchEvent(ev)
      expect(ev.defaultPrevented).toBe(false)
    } finally { m.unmount() }
  })

  it('結束回合那一步丟了程式錯誤之後，忙碌旗標放開：再按一次，引擎收到第二次呼叫', async () => {
    const { e, pinia } = bare()
    await start(e)
    const spy = vi.spyOn(e.opinion, 'endTurn')
    spy.mockRejectedValueOnce(new Error('程式錯誤'))
    const r = routerOf()
    await r.push('/')
    await r.isReady()
    const m = mountHeadless(OpinionScreen, {}, [pinia, r])
    const settle = async (): Promise<void> => { for (let i = 0; i < 20; i++) await new Promise((res) => setTimeout(res, 0)) }
    try {
      await expect(m.setup().endTurn()).rejects.toThrow('程式錯誤')
      expect(spy).toHaveBeenCalledTimes(1)
      const round = av(e).round
      await m.setup().endTurn()
      await settle()
      expect(spy).toHaveBeenCalledTimes(2)
      expect(av(e).round).toBe(round + 1)
    } finally { m.unmount(); spy.mockRestore() }
  })

  it('結束回合之後，紀錄裡有對手這一回合做的每一步（等於那一份報告的 timeline）', async () => {
    const { e, pinia } = bare()
    await start(e, { foe: foe('pr_busy', { actions: [{ do: 'release', when: 'always' }, { do: 'deny', when: 'always' }] }) })
    expect((await e.opinion.endTurn()).status).toBe('applied')
    const rep = [...e.state.reports].reverse().find((r) => r.action === 'opinion.turn')!
    const texts = rep.timeline.map((b) => b.text)
    expect(texts.length).toBeGreaterThan(1)
    const log = e.opinion.log().map((l) => l.text)
    for (const t of texts) expect(log).toContain(t)
    const h = await render(pinia, OpLog, { lines: e.opinion.log() })
    for (const t of texts) expect(text(h)).toContain(t)
    // 對手上一步也在右欄
    expect(av(e).foe.last.length).toBeGreaterThan(0)
  })

  it('右欄：分數、聲量、風向、對手聲量、每個座位的編輯點、對手的強度與公關點，全是 opinionView 的數字', async () => {
    const { e, pinia } = bare()
    await start(e)
    await e.opinion.play(av(e).hand.findIndex((h) => h.can && h.kind === 'fuel'))
    const v = av(e)
    const h = await render(pinia, OpSide, { v, live: true, reserve: [], capturing: false, mode: null, pending: [], actor: null })
    expect(inner(h, 'data-score-you')).toBe(String(v.score.you))
    expect(inner(h, 'data-score-foe')).toBe(String(v.score.foe))
    expect(inner(h, 'data-voice-you')).toBe(String(v.voice.you))
    expect(inner(h, 'data-voice-foe')).toBe(String(v.voice.foe))
    expect(inner(h, 'data-ep')).toBe(`${v.seats[0]!.ep}／${v.seats[0]!.ep_max}`)
    expect(inner(h, 'data-foe-strength')).toBe(`強度 ${v.foe.strength}`)
    expect(inner(h, 'data-foe-pr')).toBe(`公關點 ${v.foe.pr}`)
    expect(windPos(0, 5)).toBe(50)
    expect(windPos(5, 5)).toBe(100)
    expect(windPos(-9, 5)).toBe(0)
  })
})

describe('3 技能：links、block、when、姿態、待扣', () => {
  it('技能的名字、花費、剩幾次、灰掉的原因（block、when）是引擎的 movesView', async () => {
    const { e, pinia } = bare([MOVES])
    await start(e, { links: ['lk_tip'] })
    const v = av(e)
    const m = (id: string) => v.moves.find((x) => x.id === id)!
    expect(m('m_voice').can).toBe(true)
    expect(m('m_block').reason).toBe('這一招要用人情。')
    expect(m('m_when').reason).toContain('第 3 回合起才能用')
    const h = await render(pinia, OpSide, { v, live: true, reserve: [], capturing: false, mode: null, pending: [], actor: null })
    expect(tagOf(h, 'data-move="m_voice"')).toContain('data-can="1"')
    expect(text(after(h, 'data-move="m_voice"', 500))).toContain('剩 2／2（每場）')
    expect(tagOf(h, 'data-move="m_block"')).toContain('aria-disabled="true"')
    expect(tagOf(h, 'data-move="m_block"')).toContain('這一招要用人情。')
    expect(tagOf(h, 'data-move="m_when"')).toContain('aria-disabled="true"')
    // 用一次，次數少一
    expect((await e.opinion.move({ id: 'm_voice' })).status).toBe('applied')
    expect(av(e).moves.find((x) => x.id === 'm_voice')!.limit!.left).toBe(1)
    // 灰掉的招點了是引擎的原因
    const r = await e.opinion.move({ id: 'm_block' })
    expect(r.status).toBe('refused')
    expect(r.reason).toContain('這一招要用人情。')
  })

  it('有連動可以選的招：MoveView.links 列出前面階段拿到的連動；選一個之後那個連動這一場不能再選', async () => {
    const { e } = bare([MOVES])
    await start(e, { links: ['lk_a', 'lk_b'] })
    const m = av(e).moves.find((x) => x.id === 'm_link')!
    expect(m.links).toEqual(['lk_a', 'lk_b'])
    expect(m.link_names).toHaveLength(2)
    expect((await e.opinion.move({ id: 'm_link' })).status).toBe('refused')
    expect((await e.opinion.move({ id: 'm_link', link: 'lk_b' })).status).toBe('applied')
    expect(av(e).moves.find((x) => x.id === 'm_link')!.links).toEqual(['lk_a'])
    // 兩個的畫面都有「選連動」的入口：存在 OpinionScreen 的連動列
    expect(readSrc('screens/OpinionScreen.vue')).toContain('data-link-pick')
  })

  it('姿態：換姿態的招 stance:<技能>；換過之後同一回合不能再換（引擎的原因）；技能列標「姿態」', async () => {
    const { e, pinia } = bare([MOVES])
    await start(e)
    const m = av(e).moves.find((x) => x.id === 'stance:sk_loud')!
    expect(m.can).toBe(true)
    expect(m.cost).toBe(0)
    const h = await render(pinia, OpSide, { v: av(e), live: true, reserve: [], capturing: false, mode: null, pending: [], actor: null })
    expect(text(after(h, 'data-move="stance:sk_loud"', 400))).toContain('姿態')
    expect((await e.opinion.move({ id: 'stance:sk_loud' })).status).toBe('applied')
    expect(readWar(direct(e).state)!.stances).toEqual({ pc: 'sk_loud' })
    expect(av(e).moves.find((x) => x.id === 'stance:sk_loud')!.reason).toContain('已經開著了')
  })

  it('花錢與人情的招結算才扣：出招之後畫面寫「待扣」（引擎記的 out）；現金在戰役結束時才變', async () => {
    const { e, pinia } = bare([MOVES])
    await start(e)
    const cash = e.money.cash
    expect(e.opinion.pending()).toEqual([])
    expect((await e.opinion.move({ id: 'm_pay' })).status).toBe('applied')
    expect(e.money.cash).toBe(cash)
    const p = e.opinion.pending()
    expect(p.length).toBe(1)
    expect(p[0]).toContain('300')
    const h = await render(pinia, OpSide, { v: av(e), live: true, reserve: [], capturing: false, mode: null, pending: p, actor: null })
    expect(text(after(h, 'data-pending', 300))).toContain('待扣')
    expect(text(after(h, 'data-pending-line', 120))).toContain('300')
    // 認輸結算之後才扣
    expect((await e.opinion.concede()).status).toBe('applied')
    expect(e.money.cash).toBe(cash - 300)
    expect(e.opinion.view().active).toBe(false)
    expect(e.opinion.ended()!.changes.join('')).toContain('300')
  })

  it('兩個人坐編輯台：技能列有「先選誰出」', async () => {
    const { e, pinia } = bare([MOVES])
    const v = { ...(await (async () => { await start(e); return av(e) })()) }
    const two = { ...v, seats: [...v.seats, { actor: 'ann', ep: 2, ep_max: 2 }] }
    const h = await render(pinia, OpSide, { v: two, live: true, reserve: [], capturing: false, mode: null, pending: [], actor: null })
    expect(h).toContain('data-who')
    expect(count(h, /data-who="/g)).toBe(2)
  })
})

describe('4 收買、找上門', () => {
  it('對手開價：卡上有價錢與接受會怎樣；卡開著時別的操作都被擋；拒絕之後繼續', async () => {
    const { e, pinia } = bare()
    await start(e, { foe: BRIBER })
    expect((await e.opinion.endTurn()).status).toBe('applied')
    const v = av(e)
    expect(v.pending).toBe('bribe')
    expect(v.offer).toBe(2000)
    const h = await render(pinia, OpBribe, { v, busy: false })
    expect(text(after(h, 'data-bribe-price', 900))).toContain('2,000')
    expect(inner(h, 'data-bribe-effect')).toContain('公信力 −5')
    expect(h).not.toContain('data-bribe-fail')
    // 別的操作都點不了
    const before = e.state.reports.length
    for (const r of [await e.opinion.play(0), await e.opinion.endTurn(), await e.opinion.capture('wall'), await e.opinion.settle()]) expect(r.status).toBe('refused')
    expect(e.state.reports.length).toBe(before)
    expect(av(e).end_turn).toContain('開了價')
    // 整頁：棋盤區被鎖住
    const page = await render(pinia, OpinionScreen, {}, '/opinion')
    expect(page).toMatch(/class="[^"]*\blocked\b[^"]*" data-main/)
    expect(page).toContain('data-bribe')
    // 拒絕之後繼續
    expect((await e.opinion.answerBribe(false)).status).toBe('applied')
    expect(av(e).pending).toBeNull()
    expect((await e.opinion.endTurn()).status).toBe('applied')
  })

  it('接受：拿錢、這一場算敗、結算卡寫收買；收買的後果（錢與公信力）是引擎報告的變更', async () => {
    const { e, pinia } = bare()
    await start(e, { foe: BRIBER })
    await e.opinion.endTurn()
    const cash = e.money.cash
    expect((await e.opinion.answerBribe(true)).status).toBe('applied')
    expect(e.money.cash).toBe(cash + 2000)
    const end = e.opinion.ended()!
    expect(end.action).toBe('opinion.bribe')
    expect(end.outcome).toBe('lost')
    const h = await render(pinia, OpEnd, { end, back: '主畫面' })
    expect(h).toContain('data-op-end')
    expect(text(after(h, 'data-end-title', 120))).toContain('敗')
    expect(text(after(h, 'data-end-title', 200))).toContain('你收下了對手的錢')
  })

  it('在委託裡收買的卡另有一行「這件委託會失敗」', async () => {
    const { e, pinia } = bare()
    await start(e, { foe: BRIBER })
    await e.opinion.endTurn()
    const v = { ...av(e), face: { commission: 'cm', stage: 1, decisive: false } }
    const h = await render(pinia, OpBribe, { v, busy: false })
    expect(inner(h, 'data-bribe-fail')).toContain('這件委託會失敗')
    expect(e.opinion.rules().bribe.cred).toBe(5)
  })

  it('找上門：等結算的卡有「結算」鈕；結算之後的結果卡寫擲了多少、對多少、擋住沒有（等於報告）', async () => {
    const { e, pinia } = bare()
    await start(e, { foe: foe('pr_visit2', { actions: [{ do: 'release', when: 'round > 99' }], once: [{ do: 'visit', when: 'always' }] }) })
    expect((await e.opinion.endTurn()).status).toBe('applied')
    let v = av(e)
    expect(v.pending).toBe('visit')
    let h = await render(pinia, OpVisit, { v, busy: false })
    expect(h).toContain('data-visit-resolve')
    expect(h).toContain('data-stay')
    expect((await e.opinion.endTurn()).status).toBe('refused')
    expect((await e.opinion.resolveVisit()).status).toBe('applied')
    v = av(e)
    expect(v.visit).not.toBeNull()
    const rep = [...e.state.reports].reverse().find((r) => r.action === 'opinion.visit')!
    const beat = rep.timeline[0]!.data as Rec
    expect(v.visit!.roll).toBe(beat.roll)
    expect(v.visit!.dc).toBe(beat.dc)
    h = await render(pinia, OpVisit, { v, busy: false })
    expect(h).toContain('data-visit-state="done"')
    expect(text(after(h, 'data-visit-roll', 120))).toContain(`擲 ${v.visit!.roll}，合計 ${v.visit!.total}，對 DC ${v.visit!.dc}`)
  })
})

describe('5 打完：結算卡', () => {
  it('打完六回合：結算的每一行等於結束那一份報告的變更；分數等於引擎的結果；結算卡有「回到」', async () => {
    const { e, pinia } = bare()
    await start(e)
    await playAll(e, { capture: false, cards: false })
    const v = av(e)
    expect(v.turn).toBe('ended')
    expect(v.round).toBe(6)
    expect(v.result).not.toBeNull()
    const result = v.result!
    expect((await e.opinion.settle()).status).toBe('applied')
    expect(e.opinion.view().active).toBe(false)
    const end = e.opinion.ended()!
    const rep = [...e.state.reports].reverse().find((r) => r.action === 'opinion.end')!
    const g = direct(e)
    // 0jz：變更晶片照引擎的字（簡稱），和事件結果句一致，不換全名
    expect(end.changes).toEqual(g.k.changes.describe(g.state, rep.changes).filter((l) => l.trim() !== ''))
    expect(end.outcome).toBe(result.outcome)
    const h = await render(pinia, OpEnd, { end, back: '主畫面' })
    expect(count(h, /data-end-change(?!s)/g)).toBe(end.changes.length)
    for (const c of end.changes) expect(text(h)).toContain(c)
    expect(text(after(h, 'data-end-score', 80))).toContain(`${result.you} 分`)
    expect(text(after(h, 'data-end-score', 120))).toContain(`${result.foe} 分`)
    expect(h).toContain('data-end-leave')
    // 沒有 from 的話回主畫面；在副本裡回副本頁；有 from 回 from
    expect(returnTo('', false)).toBe('/')
    expect(returnTo('', true)).toBe('/')
    expect(returnTo('/commission', false)).toBe('/commission')
    expect(returnTo('/opinion?x=1', false)).toBe('/')
    // 整頁：沒有戰役、有結算卡 → 畫的是結算卡，不是準備
    const page = await render(pinia, OpinionScreen, {}, '/opinion?from=/')
    expect(page).toContain('data-op-end')
    expect(page).not.toContain('data-self-start')
    e.opinion.dismissEnded()
    expect(await render(pinia, OpinionScreen, {}, '/opinion?from=/')).toContain('data-self-start')
  })

  it('帶進來的料各扣了一次的提醒寫在結算卡上', async () => {
    const { e, pinia } = bare()
    const a = footage(e, { title: '要用的料' })
    await start(e, { bring: [a] })
    await e.opinion.concede()
    const end = e.opinion.ended()!
    expect(end.war!.brought.map((b) => b.name)).toEqual(['要用的料'])
    const h = await render(pinia, OpEnd, { end, back: '主畫面' })
    expect(text(after(h, 'data-end-brought', 200))).toContain('各扣了 1 次')
  })

  it('整頁進行中：議題、時段、城市事件、佔領、結束回合、手牌都在；沒有戰役時才是準備', async () => {
    const { e, pinia } = bare()
    await start(e)
    const h = await render(pinia, OpinionScreen, {}, '/opinion?from=/')
    for (const k of ['data-topic', 'data-rounds', 'data-board', 'data-side', 'data-hand', 'data-cap', 'data-endturn', 'data-log']) expect(h).toContain(k)
    expect(count(h, /data-round="/g)).toBe(av(e).rounds)
    expect(text(after(h, 'data-topic', 80))).toContain('測試議題')
    expect(h).not.toContain('data-self-start')
  })

  it('0ew-7：紀錄區有「紀錄」「日誌」兩個分頁，預設停在紀錄；日誌分頁放主畫面同一份日誌（LogView 的 g.log）', async () => {
    const { e, pinia } = bare()
    await start(e)
    const h = await render(pinia, OpinionScreen, {}, '/opinion?from=/')
    expect(h).toContain('data-log-tabs')
    expect(h).toContain('data-log-tab="record"')
    expect(h).toContain('data-log')
    expect(h).not.toContain('data-journal')
    expect(text(after(h, 'data-log-tabs', 400))).toContain('日誌')
    const src = readSrc('screens/OpinionScreen.vue')
    expect(src).toMatch(/<LogView :entries="g\.log"/)
  })
})

describe('6 委託副本的輿論面', () => {
  /** 那件三階段輿論委託（這個檔自己帶的）：接下、出發 */
  async function depart(materials = 0): Promise<{ e: Eng; pinia: Pinia; refs: string[] }> {
    const s = bare([OP3_OFFERS], [OP3_PACK])
    const { e } = s
    const offer = e.fixer.board('fx_ui').offers.find((o) => o.id === OP3_OFFER_ID)!
    expect(offer).toBeTruthy()
    expect((await e.fixer.accept({ id: offer.id, fixer: 'fx_ui' }, 'cash')).status).toBe('applied')
    // 副本開了之後只能做副本裡的事：要帶的料先放進素材庫
    const refs = Array.from({ length: materials }, (_, i) => footage(e, { title: `副本的料${i + 1}` }))
    expect((await e.fixer.go(offer.id)).status).toBe('applied')
    return { ...s, refs }
  }

  it('輿論面的面卡可選（第一階段現實或輿論）；選輿論、選分支之後有準備：議題、對手、開場與外包都是引擎的 facePrep', async () => {
    const { e, pinia } = await depart()
    const v = e.commission.view()!
    expect(v.main).toBe('opinion')
    expect(v.stages).toBe(3)
    expect(v.faces.filter((f) => f.open).map((f) => f.face).sort()).toEqual(['meat', 'opinion'])
    expect((await e.commission.chooseFace('opinion')).status).toBe('applied')
    expect(e.commission.view()!.step).toBe('branch')
    const fp = e.opinion.facePrep('talk')
    expect(fp.prep.block).toBeNull()
    expect(fp.prep.topic!.name).toBe('企業醜聞')
    expect(fp.prep.foe!.name).toBe('小公司的公關')
    expect(fp.prep.foe!.strength).toBe(1)
    expect(fp.prep.rounds).toBe(4)
    // 開場：底子、沒拿到的連動、這條路的加成；各項是 faceStartPreview 的
    const items = fp.preview!.items
    expect(items.map((i) => i.source)).toEqual(['base', 'link', 'link', 'branch'])
    expect(items.find((i) => i.link === 'tip')!.got).toBe(false)
    const h = await render(pinia, PrepPanel, { prep: fp.prep, pick: { desk: [], bring: [], outsource: null }, face: { setup: fp.setup, preview: fp.preview } })
    expect(count(h, /data-open-item/g)).toBe(items.length)
    for (const it of items) expect(text(h)).toContain(it.line)
    expect(h).toContain('data-open-item data-got="0"')
    expect(h).toContain('data-prep-outsource')
    expect(h).not.toContain('data-whole-time')
    expect(h).not.toContain('data-decisive')
    // 副本畫面（0ew-6 起是 StageDialog）：選了分支之後準備就畫在進入這一段上面
    const tab = await render(pinia, RunTab, {}, '/commission')
    expect(tab).toContain('data-op-prep-wait')
  })

  it('外包：名冊上不在隊伍裡的人，勝算是引擎的 outsourceChance（四個結果加起來 100）；不能的原因是引擎的', async () => {
    const { e } = await depart()
    await e.commission.chooseFace('opinion')
    const fp = e.opinion.facePrep('assault')
    const list = e.opinion.outsourceList(fp.setup!)
    expect(list.length).toBeGreaterThan(0)
    const g = direct(e)
    for (const o of list) {
      expect(o.odds).not.toBeNull()
      expect(o.odds).toEqual(outsourceChance(g.k, g.state, fp.setup!, o.actor))
      const c = o.odds!.chance
      expect(c.major + c.minor + c.draw + c.lost).toBe(100)
    }
  })

  it('外包下去：不開棋盤，擲一次直接出結果；非決定性的階段直接交回、結算卡寫外包（骰面、合計、DC 是引擎報告的）', async () => {
    const { e, pinia } = await depart()
    await e.commission.chooseFace('opinion')
    const fp = e.opinion.facePrep('assault')
    const who = e.opinion.outsourceList(fp.setup!).find((o) => o.block === null)
    expect(who).toBeTruthy()
    expect((await e.commission.chooseBranch('assault', { outsource: who!.actor })).status).toBe('applied')
    expect(e.opinion.view().active).toBe(false)
    const end = e.opinion.ended()!
    expect(end.action).toBe('opinion.outsource')
    expect(['major', 'minor', 'draw', 'lost']).toContain(end.outcome)
    const rep = [...e.state.reports].reverse().find((r) => r.action === 'opinion.outsource')!
    const d = rep.timeline[0]!.data as Rec
    expect(end.beats.join('')).toContain(`骰 ${d.roll}`)
    expect(end.beats.join('')).toContain(`DC ${d.dc}`)
    expect(e.commission.view()!.opinion.map((o) => o.stage)).toEqual([1])
    const h = await render(pinia, OpEnd, { end, back: '委託' })
    expect(h).toContain('data-op-end')
  })

  it('選「強攻」進入：帶著選的編輯台與料；副本進入輿論戰，戰役是 face、有副本資訊；畫面換到輿論戰', async () => {
    const { e, pinia, refs } = await depart(1)
    const f = refs[0]!
    await e.commission.chooseFace('opinion')
    expect((await e.commission.chooseBranch('assault', { desk: ['pc'], bring: [f] })).status).toBe('applied')
    const v = av(e)
    expect(v.mode).toBe('face')
    expect(v.face).toEqual({ commission: 'cm_ui_op3', stage: 1, decisive: false })
    expect(v.rounds).toBe(4)
    expect(v.brought.map((b) => b.name)).toEqual(['副本的料1'])
    expect(usesOf(e, f)).toBe(2)
    // 0ew-6：戰役開著時不在主畫面的副本模式（輿論面在輿論戰頁玩）；回去的入口是主畫面工具列的「輿論」鈕（data-opinion-entry，戰役進行中亮成主色）
    expect(inRunMode(e.commission.view())).toBe(false)
    expect(mainSrc).toContain('data-opinion-entry')
    expect(mainSrc).toContain('e.opinion.view().active')
    // 輿論戰整頁上緣有階段與連動列
    const page = await render(pinia, OpinionScreen, {}, '/opinion?from=/commission')
    expect(text(after(page, 'data-stage-name', 100))).toContain('階段 1／3・造勢')
  })

  it('決定性的一場沒贏：三個按鈕都在、各一句話；回到這個階段開始之後副本停在選面、沒有戰役；階段的結果行寫輸贏與連動', async () => {
    const { e, pinia } = await depart()
    // 第一、第二階段：認輸也過（V38：非最後階段不論輸贏）
    for (const stage of [1, 2]) {
      expect(e.commission.view()!.stage).toBe(stage)
      expect((await e.commission.chooseFace('opinion')).status).toBe('applied')
      expect((await e.commission.chooseBranch('assault')).status).toBe('applied')
      expect(av(e).face!.decisive).toBe(false)
      expect((await e.opinion.concede()).status).toBe('applied')
      expect(e.opinion.view().active).toBe(false)
    }
    const cv = e.commission.view()!
    expect(cv.stage).toBe(3)
    expect(cv.opinion.map((o) => o.stage)).toEqual([1, 2])
    // 結果行
    const tab = await render(pinia, RunTab, {}, '/commission')
    expect(count(tab, /data-op-result(?!s)/g)).toBe(2)
    expect(text(after(tab, 'data-op-result ', 300))).toContain('第 1 階段・輿論：敗')
    // 第三階段：決定性，對手是老練的追擊手
    expect((await e.commission.chooseFace('opinion')).status).toBe('applied')
    expect((await e.commission.chooseBranch('assault')).status).toBe('applied')
    const v = av(e)
    expect(v.face!.decisive).toBe(true)
    expect(v.foe.name).toBe('老練的追擊手')
    expect(v.rounds).toBe(6)
    expect((await e.opinion.concede()).status).toBe('applied')
    const lost = av(e)
    expect(lost.pending).toBe('lost')
    expect(lost.choice).toEqual({ retry: null, back: null, accept: null })
    const h = await render(pinia, OpLost, { v: lost, busy: false })
    for (const k of ['data-lost-retry', 'data-lost-back', 'data-lost-accept']) expect(h).toContain(k)
    expect(text(after(h, 'data-lost-retry', 400))).toContain('回到開戰之前')
    expect(text(after(h, 'data-lost-back', 400))).toContain('回到選面之前')
    expect(text(after(h, 'data-lost-accept', 400))).toContain('委託失敗')
    // 戰役在等的時候別的操作都擋、原因是引擎的那一句
    expect((await e.opinion.endTurn()).status).toBe('refused')
    // 回到這個階段開始
    expect((await e.opinion.back()).status).toBe('applied')
    expect(e.opinion.view().active).toBe(false)
    const after3 = e.commission.view()!
    expect(after3.stage).toBe(3)
    expect(after3.step).toBe('face')
  })

  it('長局第二輪 L12 ⑫：在輿論戰頁按「回到這個階段開始」之後回到副本那一頁，不停在「自己發起」', async () => {
    const { e, pinia } = await depart()
    for (let stage = 1; stage <= 2; stage++) { await e.commission.chooseFace('opinion'); await e.commission.chooseBranch('assault'); await e.opinion.concede() }
    await e.commission.chooseFace('opinion')
    await e.commission.chooseBranch('assault')
    await e.opinion.concede()
    expect(av(e).pending).toBe('lost')
    const r = routerOf()
    await r.push('/opinion?from=/commission')
    await r.isReady()
    const m = mountHeadless(OpinionScreen, {}, [pinia, r])
    try {
      await m.setup().backToStage()
      for (let i = 0; i < 20; i++) await new Promise((res) => setTimeout(res, 0))
      expect(e.commission.view()).toMatchObject({ stage: 3, step: 'face' })
      expect(r.currentRoute.value.path).toBe('/commission')
    } finally { m.unmount() }
  })

  it('重來這一場：回到開戰前、副本的 replay 再開一次（新的一場、第一回合）；接受結果：委託失敗、結算卡寫敗', async () => {
    const { e } = await depart()
    for (let stage = 1; stage <= 2; stage++) { await e.commission.chooseFace('opinion'); await e.commission.chooseBranch('assault'); await e.opinion.concede() }
    await e.commission.chooseFace('opinion')
    await e.commission.chooseBranch('assault')
    await e.opinion.concede()
    expect(av(e).pending).toBe('lost')
    expect((await e.opinion.retry()).status).toBe('applied')
    const v = av(e)
    expect(v.pending).toBeNull()
    expect(v.round).toBe(1)
    expect(v.face!.decisive).toBe(true)
    await e.opinion.concede()
    expect((await e.opinion.accept()).status).toBe('applied')
    expect(e.opinion.view().active).toBe(false)
    expect(e.opinion.ended()!.action).toBe('opinion.accept')
    expect(e.opinion.ended()!.outcome).toBe('lost')
    // 委託失敗：回到入口（副本不再在決定性的一步上）
    expect(e.commission.view()?.step === 'play' && e.commission.view()?.stage === 3).toBe(false)
  })

  it('被帶走（找上門擋不住、對手會抓人）：先開戰敗事件；不從戰鬥來的戰敗，重來走引擎的 retryDefeat、回去之後輿論面再開一次', async () => {
    const { e } = bare([VISIT_OFFERS])
    expect((await e.fixer.accept({ id: 'of_ui_visit', fixer: 'fx_ui' }, 'cash')).status).toBe('applied')
    expect((await e.fixer.go('of_ui_visit')).status).toBe('applied')
    for (let stage = 1; stage <= 2; stage++) { await e.commission.chooseFace('opinion'); await e.commission.chooseBranch('assault'); await e.opinion.concede() }
    expect((await e.commission.chooseFace('opinion')).status).toBe('applied')
    expect((await e.commission.chooseBranch('assault')).status).toBe('applied')
    expect((await e.opinion.endTurn()).status).toBe('applied')
    // 沒有留守的人，擋不住、被帶走
    expect(av(e).pending).toBe('visit')
    expect(e.opinion.stay()).toEqual([])
    expect((await e.opinion.resolveVisit()).status).toBe('applied')
    expect(e.opinion.view().active).toBe(false)
    expect(e.opinion.ended()!.action).toBe('opinion.visit')
    expect(e.opinion.ended()!.launched).toBe(true)
    const g = direct(e)
    const dv = defeatView(g.k, g.state)
    expect(dv).not.toBeNull()
    expect(dv!.entry).not.toBeNull()
    expect(dv!.entry!.reason).toBe('opinion_captured')
    // 重來：走 retryDefeat（不是 Game.retryBattle），回去之後輿論面再開一次
    expect(e.retryBattle()).toBeNull()
    for (let i = 0; i < 40 && !e.opinion.view().active; i++) await new Promise((r) => setTimeout(r, 5))
    const v = av(e)
    expect(v.round).toBe(1)
    expect(v.face!.stage).toBe(3)
    expect(e.defeatFlow.view()).toBeNull()
  })
})

describe('7 舊 Demo 的檔案與入口', () => {
  it('舊的 Demo 檔案不存在、沒有任何檔 import 它們；OpinionScreen 沒有骰子、沒有自己算防守或分數的函式', () => {
    const lib = Object.keys(import.meta.glob(['../../src/lib/combat/opinion.ts', '../../src/lib/combat/field.ts', '../../src/lib/combat/rng.ts', '../../src/lib/combat/opinion4.test.ts', '../../src/lib/combat/combat.test.ts']))
    expect(lib).toEqual([])
    const src = import.meta.glob(['../../src/**/*.ts', '../../src/**/*.vue', '../../tests/**/*.ts'], { query: '?raw', import: 'default', eager: true }) as Record<string, string>
    for (const [path, code] of Object.entries(src)) {
      if (path.endsWith('M5-ui-opinion.test.ts') || path.includes('lib/combat/')) continue
      expect(code, path).not.toMatch(/combat\/(opinion|field|rng)\b/)
      expect(code, path).not.toMatch(/from '\.\/(opinion|field|rng)'.*OpinionWar/)
    }
    const screen = readSrc('screens/OpinionScreen.vue')
    expect(screen).not.toContain('d20(')
    expect(screen).not.toContain('Math.random')
    expect(screen).not.toMatch(/function (def|score|cellScore|defenseOf|scoreOf|cardReason|capReason)\b/)
    expect(screen).not.toMatch(/OpinionWar/)
    const comps = ['OpBoard', 'OpSide', 'OpHand', 'OpBribe', 'OpVisit', 'OpLost', 'OpEnd', 'PrepPanel', 'SelfStart'].map((n) => readSrc(`components/opinion/${n}.vue`)).join('\n')
    expect(comps).not.toContain('Math.random')
    expect(comps).not.toMatch(/\bd20\(/)
  })

  it('入口都接上了：主畫面的「輿論戰」、素材的「帶進輿論戰」、頻道的「直接開戰」、引擎開了戰役自動換頁；手機版有自己的排版', () => {
    const raw = import.meta.glob(['../../src/App.vue', '../../src/screens/MainScreen.vue', '../../src/components/channel/PreviewPanel.vue', '../../src/components/media/PublishPane.vue'], { query: '?raw', import: 'default', eager: true }) as Record<string, string>
    const get = (n: string): string => Object.entries(raw).find(([k]) => k.endsWith(n))?.[1] ?? ''
    expect(readSrc('screens/OpinionScreen.vue').length).toBeGreaterThan(1000)
    expect(get('App.vue')).toContain('eng.opinion.view().active')
    expect(get('App.vue')).toContain("path: '/opinion'")
    expect(get('MainScreen.vue')).toContain('data-opinion-entry')
    expect(get('PreviewPanel.vue')).toContain('scoopBlock')
    expect(get('PreviewPanel.vue')).toContain("path: '/opinion'")
    expect(get('PublishPane.vue')).toContain("path: '/opinion'")
    for (const n of ['OpBoard', 'OpSide', 'OpHand']) expect(readSrc(`components/opinion/${n}.vue`), n).toContain('@media (--bp-phone)')
    expect(readSrc('screens/OpinionScreen.vue')).toContain('@media (--bp-phone)')
  })

  it('顏色一律用設計代幣：輿論戰的元件裡沒有寫死的色碼', () => {
    const names = ['OpBoard', 'OpSide', 'OpHand', 'OpBribe', 'OpVisit', 'OpLost', 'OpEnd', 'OpLog', 'PrepPanel', 'SelfStart', 'OpEmblem']
    for (const n of names) expect(readSrc(`components/opinion/${n}.vue`), n).not.toMatch(/#[0-9a-fA-F]{3,8}\b/)
    expect(readSrc('screens/OpinionScreen.vue')).not.toMatch(/#[0-9a-fA-F]{3,8}\b/)
  })

  it('opinionView 沒有少給畫面要的東西：棋盤、手牌、技能、反應、被動、待結算都在（少的記在回報）', () => {
    const { e } = bare([MOVES])
    return start(e).then(() => {
      const v = opinionView(direct(e).k, direct(e).state)
      expect(v.active).toBe(true)
      if (v.active) for (const k of ['cells', 'hand', 'moves', 'reserve', 'passives', 'choice', 'visit', 'brought', 'face']) expect(k in v).toBe(true)
    })
  })
})

describe('0iu-C 輿論戰：時段名跟時鐘、分出勝負後結束回合灰掉、結算的後果只寫一次', () => {
  it('不變式（待編號）：回合圓點的時段名是引擎照開戰時刻算的（view.slots），結束回合的紀錄也寫這個名字', async () => {
    const { e, pinia } = bare()
    await start(e)
    const v = av(e)
    expect(v.slots.length).toBe(v.rounds)
    expect(v.slots[0]).toBe(v.slot)
    // 每回合 120 分鐘：相鄰兩個回合的時段名可以一樣（不再是固定的六個名字各一回合）
    const g = direct(e)
    const names = v.slots.map((_, i) => slotNameAt(g.k, g.state, i * DEFAULT_OPINION_RULES.round_minutes))
    expect(v.slots).toEqual(names)
    const h = await render(pinia, OpinionScreen, {}, '/opinion?from=/')
    expect(tagOf(h, 'data-round="1"')).toContain(`title="${v.slots[0]}"`)
    await e.opinion.endTurn()
    const note = e.opinion.log().map((l) => (typeof l === 'string' ? l : JSON.stringify(l))).join('\n')
    expect(note).toContain(`第 1 回合・${v.slots[0]}結束，過了 ${DEFAULT_OPINION_RULES.round_minutes} 分鐘`)
  })

  it('不變式（待編號）：分出勝負之後「結束回合」「認輸」是 aria-disabled（不用 disabled 屬性），原因是引擎的那一句', async () => {
    const { e, pinia } = bare()
    await start(e)
    await playAll(e, { capture: false, cards: false })
    expect(av(e).turn).toBe('ended')
    const h = await render(pinia, OpinionScreen, {}, '/opinion?from=/')
    for (const k of ['data-endturn', 'data-cap', 'data-concede']) {
      const t = tagOf(h, k)
      expect(t, k).toContain('aria-disabled="true"')
      expect(t, k).not.toMatch(/\sdisabled(=|\s|>)/)
    }
    expect(tagOf(h, 'data-endturn')).toContain('title="')
    // 不變式 3627：灰掉的原因說已經分出勝負、去結算，不是「現在不是你可以動的時候」
    expect(tagOf(h, 'data-endturn')).toContain('分出勝負')
    expect(tagOf(h, 'data-endturn')).not.toContain('不是你可以動')
    expect(tagOf(h, 'data-settle')).not.toContain('aria-disabled')
  })

  it('不變式（待編號）：結算卡同一句不寫兩遍（摘要等於每一拍接起來時不再多寫一行；「後果：」那一拍不重複），後果清單同一種數字只一行', async () => {
    const { e, pinia } = bare()
    await start(e)
    await playAll(e, { capture: true, cards: true })
    expect((await e.opinion.settle()).status).toBe('applied')
    const end = e.opinion.ended()!
    const h = await render(pinia, OpEnd, { end, back: '主畫面' })
    const t = text(h)
    if (end.summary && end.beats.join('') === end.summary) expect(h).not.toContain('data-end-summary')
    expect(count(h, /data-end-beat/g)).toBe(end.beats.filter((b) => !b.startsWith('後果：')).length)
    // 後果清單裡「公信力」「訂閱」這類同一種數字合成一行（引擎把結果那一列與格子加成的同類效果加總）
    const labels = end.changes.map((c) => c.split(/[：:\s]/)[0])
    expect(new Set(labels).size).toBe(labels.length)
    expect(t).toContain('後果')
  })
})
