// 0ge（dev/work/0ge-dress-rule.md；使用者 2026-12-11 裁決；0fz 重驗）：玩家要主角穿衣時，正文與判定的理由不能讓主角穿上衣服。
// 根因：寫正文的 WEAR_RULE 只說「衣著的變化只寫 <results>、<story>、上一段的結尾裡有的」，沒說這一步不會改變穿著；玩家寫「整理一下儀容，準備出門」時，
// AI 把「準備出門」讀成要穿衣服，從衣櫃拿衣服穿上（全裸 3/6），裝備狀態沒有變。判定的 system 根本沒有講穿著的句子（0.3.20 只在請求裡帶「現在穿著」）。
// 順手查到的同一類（請求裡缺的事實）：
//   夾克敞開，正文寫「拉鍊拉好」：「現在穿著」只有「夾克・街（外套）」，沒有外套是敞開還是扣上 → 後面接「外套敞開，沒有拉上或扣上」／「外套已經扣上」。
//   判定的理由用「他」：判定請求沒有主角的外觀，只能猜 → <input> 的 actor 多 pronoun（建角選的人稱代名詞，有才有），判定多一句 JUDGE_PRONOUN_RULE。
//   人在家裡，正文寫在商店街被圍觀：請求的場景層只有區與街區的描述，沒有人在室內的事實 → 注入資料 here 最前面多「在家裡：…」。
//   08:15 寫成「傍晚的風」：請求只有第幾天、沒有時刻 → here 多「時間：第 N 天 HH:MM，時段」。
//   日誌最上面多「你在家待了好一陣子。」：在家待滿 3 小時的報告（home.stay）接在行動結果後面提交 → 畫面不畫它（ui/tests/log/0ge-stay-hidden.test.ts）。
// 不變式 3010～3014：①穿著只照裝備狀態，寫正文與判定的 system 都有一句；②「現在穿著」帶外套的樣子；③判定的 actor 帶 pronoun；④here 帶時間與人在不在家；⑤提示詞 0.3.22。
// 內容一律用測試自帶的最小假資料（人在家裡那一組用正式包）；真的裝備功能，假的服務商。

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import type { AiRequest, ContentPack, Feature, ItemStack, ReportDraft } from '../../src'
import { Game } from '../../src'
import { PROMPT_DEFAULTS, RULES_PACK } from '../../data'
import { allFeatures } from '../../src/features'
import { buildCreationReport, creationLimits } from '../../src/features/creation'
import type { CreationDraft } from '../../src/features/creation'
import { characterFeature } from '../../src/features/character'
import { equip, gearFeature, unequip } from '../../src/features/gear'
import { FakeProvider, inputOf, requestReport } from '../../src/shell/ai/fakeProvider'
import { JUDGE_PRONOUN_RULE, JUDGE_WEAR_RULE, WEAR_RULE } from '../../src/shell/ai/freeAction'
import { HERE_HOME_ROW, hereTimeRow } from '../../src/shell/ai/promptData'
import { PC_WEAR_FIELD, WEAR_COAT_CLOSED, WEAR_COAT_OPEN, WEAR_NAKED, pronounOf, wearFor } from '../../src/shell/ai/people'
import { makeGame } from '../../src/testkit'
import { leaveHome } from '../helpers/leaveHome'

type Rec = Record<string, any>

const readJson = (rel: string): Rec => JSON.parse(readFileSync(fileURLToPath(new URL(`../../data/prompts/${rel}`, import.meta.url)), 'utf8')) as Rec
const NARRATE_JSON = readJson('tasks/narrate.json')
const JUDGE_JSON = readJson('tasks/judge.json')
const VERSION = (readJson('version.json').version as string)

const bp = (id: string, name: string, covers: string[], more: Rec = {}): Rec => ({
  id, kind: 'armor', name, desc: `${name}。`, brand: 'starbelle', grade: 1, legal: 'free', price: 100, size: 1, weight: 1, require: [{ type: 'fiber' }], optional: [],
  armor: 0, covers, weight_class: 'light', ...more,
})
const BLUEPRINTS = [bp('bp_sailor', '男娘水手服上衣', ['upper']), bp('bp_jacket', '夾克・街', ['outer']), bp('bp_long', '長風衣', ['outer'], { long: true }), bp('bp_loafers', '樂福鞋', ['shoes'])]
const PARTS = [{ id: 'pt_fiber0', name: '纖維', type: 'fiber', material: 'mech', brand: 'starbelle', grade: 1, price: 100, legal: 'free', cells: 1, stats: {}, weight: 0, size: 1, state: 'new' }]
const PACK: ContentPack = { id: 'ge_dress', content: { blueprint: BLUEPRINTS, part: PARTS } as unknown as ContentPack['content'] }
const made = (uid: string, blueprint: string): ItemStack => ({ id: blueprint, qty: 1, data: { uid, parts: { fiber: 'pt_fiber0' } } })
const INVENTORY = (): ItemStack[] => ['sailor', 'jacket', 'long', 'loafers'].map((x) => made(x, `bp_${x}`))

function rig(o: { fake?: boolean; features?: Feature[]; profile?: Rec } = {}) {
  const { game, fake } = makeGame({
    features: [characterFeature, gearFeature, ...(o.features ?? [])], content: [PACK], promptDefaults: PROMPT_DEFAULTS,
    pc: { ext: { profile: { look: { body: { bust_size: '中' } }, ...(o.profile ?? {}) } } } as never,
    patch: { inventory: INVENTORY(), time: { day: 3, hour: 10, minute: 15 } } as never,
    ...(o.fake ? { fake: new FakeProvider() } : {}),
  } as never)
  return { game, fake: fake as FakeProvider | undefined }
}
type G = ReturnType<typeof rig>['game']

const wear = (g: G, ...uids: string[]): void => { for (const uid of uids) g.commit(equip(g.k, g.state, 'pc', uid)) }
const off = (g: G, ...uids: string[]): void => { for (const uid of uids) g.commit(unequip(g.k, g.state, 'pc', uid)) }
const step = (changes: ReportDraft['changes']): ReportDraft => ({ kind: 'action', action: 'test.step', location: { district: 'test' }, party: [], timeline: [], changes, outcome: { result: 'ok', summary: '測試' } } as ReportDraft)
const coat = (g: G, how: 'open' | 'closed'): void => { g.commit(step([{ op: 'gear.coat', id: 'pc', coat: how } as never])) }

const userText = (req: AiRequest): string => req.messages.filter((m) => m.role === 'user').map((m) => m.content).join('\n')
const personLines = (req: AiRequest, id: string): string[] | null => {
  const m = new RegExp(`<person id="${id}" name="[^"]*">\\n([\\s\\S]*?)\\n</person>`).exec(userText(req))
  return m ? m[1]!.split('\n') : null
}
const hereBlock = (req: AiRequest): string[] => {
  const m = /<here>\n([\s\S]*?)\n<\/here>/.exec(userText(req))
  return m ? m[1]!.split('\n') : []
}
const askFree = async (g: G, text: string): Promise<void> => { await g.act({ kind: 'free', text }); await g.textIdle() }

// =================================================================================================================================
describe('不變式 3010：穿著只照裝備狀態，這一步不會改變它（寫正文與判定都有這一句）', () => {
  it('寫正文的 WEAR_RULE：穿著只照裝備狀態、這一步的正文不會改變它；玩家要穿衣時只寫拿起、找到、拿在手上，穿上要到裝備頁；變化只寫 <results>／<story>／上一段結尾裡有的', () => {
    expect(WEAR_RULE).toContain('穿著只照裝備狀態')
    expect(WEAR_RULE).toContain('這一步的正文不會改變它')
    expect(WEAR_RULE).toContain('玩家要主角穿衣、整理衣著時，衣物只寫到拿起、找到、拿在手上為止，穿上要玩家自己到裝備頁操作')
    expect(WEAR_RULE).toContain('只寫 <results>、<story> 與上一段的結尾裡有的')
    expect(WEAR_RULE).toContain('「外套敞開」「外套已經扣上」')
  })

  it('判定的 JUDGE_WEAR_RULE：穿著只照裝備狀態、這一步不會改變它；理由與轉折提到衣物只寫到拿起、找到、拿在手上；提到穿著照「現在穿著」', () => {
    expect(JUDGE_WEAR_RULE).toContain('穿著只照裝備狀態，這一步不會改變它')
    expect(JUDGE_WEAR_RULE).toContain('理由與轉折提到衣物時，只寫到拿起、找到、拿在手上為止，穿上要玩家自己到裝備頁操作')
    expect(JUDGE_WEAR_RULE).toContain('照「現在穿著」寫，沒穿的就是沒穿')
  })

  it('預設資料：narrate.json 的 wear 和程式的 WEAR_RULE 一字不差；judge.json 的 wear、pronoun 和程式一字不差；版本 0.3.26', () => {
    expect(NARRATE_JSON.sections.wear).toBe(WEAR_RULE)
    expect(JUDGE_JSON.sections.wear).toBe(JUDGE_WEAR_RULE)
    expect(JUDGE_JSON.sections.pronoun).toBe(JUDGE_PRONOUN_RULE)
    expect(['0.3.26', '0.3.27', '0.3.28', '0.3.29', '0.3.30', '0.3.31', '0.3.32', '0.3.33', '0.3.34']).toContain(VERSION)
    expect(['0.3.26', '0.3.27', '0.3.28', '0.3.29', '0.3.30', '0.3.31', '0.3.32', '0.3.33', '0.3.34']).toContain(PROMPT_DEFAULTS.version)
  })

  it('全裸打「整理一下儀容，準備出門」：寫正文與判定的 system 都帶這一句，請求裡主角那一塊寫「全裸」（事實與規則同時在）', async () => {
    const { game, fake } = rig({ fake: true })
    await askFree(game, '整理一下儀容，準備出門')
    const judge = fake!.requestsFor('judge').at(-1)!
    const narrate = fake!.requestsFor('narrate').at(-1)!
    expect(judge.system).toContain(JUDGE_WEAR_RULE)
    expect(judge.system).toContain(JUDGE_PRONOUN_RULE)
    expect(narrate.system).toContain(WEAR_RULE)
    for (const req of [judge, narrate]) expect(personLines(req, 'pc')!.find((l) => l.startsWith(`${PC_WEAR_FIELD}：`))).toBe(`${PC_WEAR_FIELD}：${WEAR_NAKED}`)
    // 算回報、算關係的 system 沒有這兩句（只有看得到主角穿著的兩個任務有）
    for (const t of ['reward', 'relate']) for (const r of fake!.requestsFor(t)) { expect(r.system).not.toContain(JUDGE_WEAR_RULE); expect(r.system).not.toContain(WEAR_RULE) }
  })
})

describe('不變式 3011：「現在穿著」帶外套現在的樣子（夾克敞開，正文不再寫「拉鍊拉好」）', () => {
  it('穿著外套：敞開寫「外套敞開，沒有拉上或扣上」、扣上寫「外套已經扣上」，接在穿著後面、沒穿那一段前面', () => {
    const { game } = rig()
    wear(game, 'jacket', 'loafers')
    expect(wearFor(game.k, game.state, 'pc')).toBe(`夾克・街（外套）、樂福鞋（鞋）；${WEAR_COAT_OPEN}；沒穿上衣與內衣、下裝與內褲`)
    coat(game, 'closed')
    expect(wearFor(game.k, game.state, 'pc')).toBe(`夾克・街（外套）、樂福鞋（鞋）；${WEAR_COAT_CLOSED}；沒穿下裝與內褲`)
    expect(WEAR_COAT_OPEN).toBe('外套敞開，沒有拉上或扣上')
    expect(WEAR_COAT_CLOSED).toBe('外套已經扣上')
  })

  it('穿齊（上身、外套、鞋）時也有外套那一段；外套扣上後被蓋住的上身與下身不列，只剩外套與它的樣子', () => {
    const { game } = rig()
    wear(game, 'sailor', 'jacket', 'loafers')
    expect(wearFor(game.k, game.state, 'pc')).toBe(`男娘水手服上衣（上身）、夾克・街（外套）、樂福鞋（鞋）；${WEAR_COAT_OPEN}；沒穿下裝與內褲`)
    off(game, 'jacket')
    wear(game, 'long')
    coat(game, 'closed')
    expect(wearFor(game.k, game.state, 'pc')).toBe(`長風衣（外套）、樂福鞋（鞋）；${WEAR_COAT_CLOSED}`)
  })

  it('沒穿外套（外套那一格空著）：沒有外套的句子，就算裝備紀錄的 coat 是 closed；全裸一樣只有全裸那句', () => {
    const { game } = rig()
    wear(game, 'sailor', 'loafers')
    coat(game, 'closed')
    expect(wearFor(game.k, game.state, 'pc')).toBe('男娘水手服上衣（上身）、樂福鞋（鞋）；沒穿下裝與內褲')
    off(game, 'sailor', 'loafers')
    expect(wearFor(game.k, game.state, 'pc')).toBe(WEAR_NAKED)
  })

  it('外套那一段先留字數：穿著整件整件地放在剩下的字裡，結果不超過 200 字', () => {
    const { game } = rig()
    wear(game, 'sailor', 'jacket', 'loafers')
    expect(Array.from(wearFor(game.k, game.state, 'pc')).length).toBeLessThanOrEqual(200)
  })
})

describe('不變式 3012：判定的 <input> 的 actor 帶 pronoun（建角選的人稱代名詞）', () => {
  it('pronounOf：她、他、祂照原樣；沒選、選「自訂」、空字串、不是角色是 undefined', () => {
    for (const p of ['她', '他', '祂']) expect(pronounOf(rig({ profile: { pronoun: p } }).game.state, 'pc')).toBe(p)
    expect(pronounOf(rig().game.state, 'pc')).toBeUndefined()
    expect(pronounOf(rig({ profile: { pronoun: '自訂' } }).game.state, 'pc')).toBeUndefined()
    expect(pronounOf(rig({ profile: { pronoun: '  ' } }).game.state, 'pc')).toBeUndefined()
    expect(pronounOf(rig().game.state, 'nobody')).toBeUndefined()
  })

  it('判定的請求：選了「她」就帶 pronoun；沒選或自訂沒有這個鍵（請求和以前相同）；寫正文的 <input> 與 <report> 不帶', async () => {
    const a = rig({ fake: true, profile: { pronoun: '她' } })
    await askFree(a.game, '看看四周')
    const input = inputOf<{ actor: Rec }>(a.fake!.requestsFor('judge').at(-1)!)
    expect(input.actor.pronoun).toBe('她')
    expect(input.actor.name).toBeDefined()
    const last = a.fake!.requestsFor('narrate').at(-1)!
    expect(JSON.stringify([inputOf(last), requestReport(last)])).not.toContain('pronoun')
    for (const profile of [undefined, { pronoun: '自訂' }]) {
      const b = rig({ fake: true, ...(profile ? { profile } : {}) })
      await askFree(b.game, '看看四周')
      expect(inputOf<{ actor: Rec }>(b.fake!.requestsFor('judge').at(-1)!).actor).not.toHaveProperty('pronoun')
    }
  })
})

describe('不變式 3013：注入資料 here 最前面帶時間；人在自己家裡時再帶「在家裡」', () => {
  it('hereTimeRow：第 N 天 HH:MM，時段；沒有時間（預覽的範例狀態）沒有這一行', () => {
    const { game } = rig()
    expect(hereTimeRow(game.state)).toBe('時間：第 3 天 10:15，上午')
    expect(hereTimeRow({ ...game.state, time: { day: 1, hour: 8, minute: 15 } })).toBe('時間：第 1 天 08:15，上午')
    expect(hereTimeRow({ ...game.state, time: { day: 5, hour: 19, minute: 0 } })).toBe('時間：第 5 天 19:00，黃金時段')
    expect(hereTimeRow({ ...game.state, time: undefined } as never)).toBeUndefined()
  })

  it('自由行動的判定與寫正文：here 第一行是時間（沒裝 home 功能時沒有「在家裡」）', async () => {
    const { game, fake } = rig({ fake: true })
    await askFree(game, '看看四周')
    for (const t of ['judge', 'narrate']) {
      const rows = hereBlock(fake!.requestsFor(t).at(-1)!)
      expect(rows[0], t).toBe('時間：第 3 天 10:15，上午')
      expect(rows.some((r) => r.startsWith('在家裡：')), t).toBe(false)
    }
  })

  it('正式包：開局人在自己家裡 → 判定與寫正文的 here 有「在家裡」；出門之後沒有，時間照走', async () => {
    const FORMAL = JSON.parse(readFileSync(fileURLToPath(new URL('../../packs/base/pack.json', import.meta.url)), 'utf8')) as { content: Record<string, Rec[]> }
    const fake = new FakeProvider()
    let tick = 0
    const g = new Game({
      features: allFeatures(), content: [{ id: 'rules', content: RULES_PACK.content }, { id: 'base', content: FORMAL.content }] as never, strict: true,
      ai: { ai: 1 }, fakeProvider: fake, promptDefaults: PROMPT_DEFAULTS, now: () => (tick += 10), idleTimeoutMs: 200,
    } as never)
    g.newGame({
      seed: 5, setup: (state, k) => {
        const lim = creationLimits(k, state)
        const arr = [...lim.attrArray].sort((a, b) => b - a)
        const attrs = ['body', 'reflex', 'intellect', 'charm', 'resolve', 'tech'] as const
        const attrPick: CreationDraft['attrPick'] = {}
        attrs.forEach((a, i) => { attrPick[a] = arr[i] ?? 0 })
        const attrBonus: CreationDraft['attrBonus'] = {}
        let free = lim.attrFree
        for (let i = 0; free > 0 && i < 60; i++) { const a = attrs[i % attrs.length]!; if ((attrPick[a] ?? 0) + (attrBonus[a] ?? 0) + 1 > lim.attrMax) continue; attrBonus[a] = (attrBonus[a] ?? 0) + 1; free-- }
        const o = k.content.get('origin', 'hive') as { favor?: { choose_one?: string[] } } | undefined
        const favor = o?.favor?.choose_one?.[0]
        return buildCreationReport(k, state, { name: '露', gender: 'female', pronoun: '她', age: 24, origin: 'hive', ...(favor ? { originChoice: { favor } } : {}), attrPick, attrBonus, skills: {}, perks: [] } as CreationDraft)
      },
    })
    fake.requests.length = 0
    await g.act({ kind: 'free', text: '整理一下儀容，準備出門' } as never)
    await g.textIdle()
    for (const t of ['judge', 'narrate']) {
      const rows = hereBlock(fake.requestsFor(t).at(-1)!)
      expect(rows[0], t).toMatch(/^時間：第 1 天 \d\d:\d\d，/)
      expect(rows[1], t).toBe(HERE_HOME_ROW)
    }
    // 判定的 actor 帶建角時選的「她」
    expect(inputOf<{ actor: Rec }>(fake.requestsFor('judge').at(-1)!).actor.pronoun).toBe('她')
    // 出門以後：沒有「在家裡」
    expect(leaveHome(g)).toBe(true)
    fake.requests.length = 0
    await g.act({ kind: 'free', text: '看看街上' } as never)
    await g.textIdle()
    for (const t of ['judge', 'narrate']) {
      const rows = hereBlock(fake.requestsFor(t).at(-1)!)
      expect(rows[0], t).toMatch(/^時間：/)
      expect(rows.some((r) => r.startsWith('在家裡：')), t).toBe(false)
    }
  })
})
