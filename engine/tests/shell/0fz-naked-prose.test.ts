// 0fz（dev/work/0fz-naked-prose.md；待修 0fz，測試 session 的 0ei 重驗 ✘5、✘11）：全裸時正文還寫衣服。
// 根因：0ei 的「現在穿著」只列穿著的東西，什麼都沒穿時整行省略（「不寫沒穿：沒有資料不等於沒穿」）。AI 看到的主角只有外觀、沒有任何穿著的事實，
// 就依「百褶裙、外套、襪子、樂福鞋」這種常見的穿法補上去（全裸 4/4）；判定（理由與轉折）請求根本沒帶穿著，穿很少／全裸時 6/7 編出外套或袖口，正文再跟著理由寫。
// 修法：沒穿的也寫成事實句，放在同一行「現在穿著」裡（不是「禁止寫衣服」這種規則句）：
//   全裸            現在穿著：全裸，身上沒有穿任何衣物（只戴飾品時：項圈（頸）；全裸，身上沒有穿任何衣物）
//   穿了一些        現在穿著：…穿著的…；沒穿上衣、下裝、鞋（看得到的地方少了哪幾樣；穿齊了沒有這一段）
//   判定的請求      judge 的配方帶 pc 的 wear（和寫正文同一份）
// 來源是裝備功能的 bareOf（features/gear/bare.ts）；只有「知道有沒有穿」才寫：主角一律算，夥伴要有自己的裝備紀錄（ext.gear），沒裝裝備功能時沒有這一行。
// 不變式 2991：全裸、只穿內衣、只有一件等各種情況，請求裡的穿著句正確；2992：判定的請求帶同一份穿著；2993：只有知道的才寫（沒有資料不等於沒穿）、字數、網內。
// 內容一律用測試自帶的最小假資料；真的裝備功能，假的服務商。

import { describe, expect, it } from 'vitest'
import type { AiRequest, ContentPack, Feature, ItemStack, ReportDraft } from '../../src'
import { PROMPT_DEFAULTS } from '../../data'
import { characterFeature } from '../../src/features/character'
import { bareOf, equip, gearFeature, unequip } from '../../src/features/gear'
import { FakeProvider } from '../../src/shell/ai/fakeProvider'
import { PC_WEAR_FIELD, PERSON_WEAR_MAX, WEAR_NAKED, profileFor, wearFor } from '../../src/shell/ai/people'
import { makeActor, makeGame } from '../../src/testkit'

type Rec = Record<string, any>

const bp = (id: string, name: string, covers: string[], more: Rec = {}): Rec => ({
  id, kind: 'armor', name, desc: `${name}。`, brand: 'starbelle', grade: 1, legal: 'free', price: 100, size: 1, weight: 1, require: [{ type: 'fiber' }], optional: [],
  armor: 0, covers, weight_class: 'light', ...more,
})
const BLUEPRINTS = [
  bp('bp_sailor', '男娘水手服上衣', ['upper']),
  bp('bp_pleats', '櫻町百褶裙', ['lower']),
  bp('bp_jacket', '夾克・街', ['outer']),
  bp('bp_long', '長風衣', ['outer'], { long: true }),
  bp('bp_loafers', '樂福鞋', ['shoes']),
  bp('bp_bra', '蕾絲內衣', ['underwear_top']),
  bp('bp_panty', '蕾絲內褲', ['underwear_bottom']),
  bp('bp_dress', '連身裙', ['upper', 'lower']),
]
const PARTS = [{ id: 'pt_fiber0', name: '纖維', type: 'fiber', material: 'mech', brand: 'starbelle', grade: 1, price: 100, legal: 'free', cells: 1, stats: {}, weight: 0, size: 1, state: 'new' }]
const ITEMS = [{ id: 'it_choker', name: '項圈', desc: '一條項圈。', category: 'accessory', grade: 1, size: 0, legal: 'free', tags: ['acc:neck'], weight: 0 }]
const PACK: ContentPack = { id: 'fz_naked', content: { blueprint: BLUEPRINTS, part: PARTS, item: ITEMS } as unknown as ContentPack['content'] }
const made = (uid: string, blueprint: string): ItemStack => ({ id: blueprint, qty: 1, data: { uid, parts: { fiber: 'pt_fiber0' } } })
const INVENTORY = (): ItemStack[] => [
  ...['sailor', 'pleats', 'jacket', 'long', 'loafers', 'bra', 'panty', 'dress'].map((x) => made(x, `bp_${x}`)), made('sailor2', 'bp_sailor'), { id: 'it_choker', qty: 1 },
]
const LOOK = { body: { bust_size: '中', thigh_size: '粗' } }

interface Rig { fake?: boolean; features?: Feature[]; companion?: 'gear' | 'nogear'; gear?: boolean }
function rig(o: Rig = {}) {
  const { game, fake } = makeGame({
    features: [characterFeature, ...(o.gear === false ? [] : [gearFeature]), ...(o.features ?? [])], content: [PACK], promptDefaults: PROMPT_DEFAULTS,
    pc: { ext: { profile: { look: LOOK } } } as never,
    actors: o.companion ? [makeActor({ id: 'cp_mio', name: '澪', role: 'companion', gender: 'female', ext: { profile: { look: LOOK } } })] : [],
    patch: { inventory: INVENTORY(), time: { day: 3, hour: 10, minute: 0 } } as never,
    ...(o.fake ? { fake: new FakeProvider() } : {}),
  } as never)
  return { game, fake: fake as FakeProvider | undefined }
}
type G = ReturnType<typeof rig>['game']

const wear = (g: G, actor: string, ...uids: string[]): void => { for (const uid of uids) g.commit(equip(g.k, g.state, actor, uid)) }
const off = (g: G, actor: string, ...uids: string[]): void => { for (const uid of uids) g.commit(unequip(g.k, g.state, actor, uid)) }
const step = (changes: ReportDraft['changes']): ReportDraft => ({ kind: 'action', action: 'test.step', location: { district: 'test' }, party: [], timeline: [], changes, outcome: { result: 'ok', summary: '測試' } } as ReportDraft)
const coat = (g: G, how: 'open' | 'closed'): void => { g.commit(step([{ op: 'gear.coat', id: 'pc', coat: how } as never])) }

const personOf = (req: AiRequest, id: string): string[] | null => {
  const user = req.messages.filter((m) => m.role === 'user').map((m) => m.content).join('\n')
  const m = new RegExp(`<person id="${id}" name="[^"]*">\\n([\\s\\S]*?)\\n</person>`).exec(user)
  return m ? m[1]!.split('\n') : null
}
const wearLine = (lines: string[] | null): string | undefined => lines?.find((l) => l.startsWith(`${PC_WEAR_FIELD}：`))
const askFree = async (g: G, _fake: FakeProvider, text = '低頭看看自己今天穿成什麼樣子'): Promise<void> => { await g.act({ kind: 'free', text }); await g.textIdle() }
/** 這一次自由行動，某一種任務最後一份請求裡主角那一塊的「現在穿著」那一行。 */
async function wearIn(g: G, fake: FakeProvider, task: string, text?: string): Promise<string | undefined> {
  const before = fake.requestsFor(task).length
  await askFree(g, fake, text)
  const reqs = fake.requestsFor(task)
  expect(reqs.length, `${task} 要問 AI`).toBeGreaterThan(before)
  return wearLine(personOf(reqs.at(-1)!, 'pc'))
}
/** pc 描述那一欄 wear（場景層用的那一份）。 */
const descWear = (g: G, id: string, adult = false): string | undefined =>
  g.k.prompts.desc.get('pc')!.read(g.state, id, { task: 'narrate', target: 'narrate', adult })?.fields.find(([f]) => f === 'wear')?.[1] as string | undefined

// =================================================================================================================================
describe('不變式 2991：沒穿的也是事實，請求裡的穿著句正確（全裸、只穿內衣、只有一件、少了鞋……）', () => {
  it('全裸（使用者重驗的情形：脫光再自由行動）：寫正文的請求寫「現在穿著：全裸，身上沒有穿任何衣物」，不是整行省略；穿回東西之後換成穿著的清單', async () => {
    const { game, fake } = rig({ fake: true })
    wear(game, 'pc', 'sailor', 'pleats', 'jacket', 'loafers')
    off(game, 'pc', 'sailor', 'pleats', 'jacket', 'loafers')
    expect(await wearIn(game, fake!, 'narrate')).toBe(`${PC_WEAR_FIELD}：${WEAR_NAKED}`)
    expect(WEAR_NAKED).toBe('全裸，身上沒有穿任何衣物')
    wear(game, 'pc', 'sailor', 'pleats', 'loafers')
    expect(await wearIn(game, fake!, 'narrate', '再看一次')).toBe(`${PC_WEAR_FIELD}：男娘水手服上衣（上身）、櫻町百褶裙（下身）、樂福鞋（鞋）`)
  })

  it('從來沒穿過東西的主角也是全裸（裝備紀錄是空的就是沒穿）；整塊還有外觀', async () => {
    const { game, fake } = rig({ fake: true })
    await askFree(game, fake!)
    const lines = personOf(fake!.requestsFor('narrate').at(-1)!, 'pc')!
    expect(lines[0]).toMatch(/^外觀：/)
    expect(lines[1]).toBe('現在穿著：全裸，身上沒有穿任何衣物')
  })

  it('只穿內衣褲（上衣、下裝、鞋沒穿）：列出內衣與內褲，再接「沒穿上衣、下裝、鞋」；不寫外套、袖子', () => {
    const { game } = rig()
    wear(game, 'pc', 'bra', 'panty')
    expect(descWear(game, 'pc')).toBe('蕾絲內衣（內衣）、蕾絲內褲（內褲）；沒穿上衣、下裝、鞋')
  })

  it('只有一件（水手服上衣）：下身連內褲都沒有，寫「沒穿下裝與內褲、鞋」；只有一件內衣時上衣那一半寫「沒穿上衣」', () => {
    const { game } = rig()
    wear(game, 'pc', 'sailor')
    expect(descWear(game, 'pc')).toBe('男娘水手服上衣（上身）；沒穿下裝與內褲、鞋')
    off(game, 'pc', 'sailor')
    wear(game, 'pc', 'panty')
    expect(descWear(game, 'pc')).toBe('蕾絲內褲（內褲）；沒穿上衣與內衣、下裝、鞋')
    off(game, 'pc', 'panty')
    wear(game, 'pc', 'pleats')
    expect(descWear(game, 'pc')).toBe('櫻町百褶裙（下身）；沒穿上衣與內衣、鞋')
  })

  it('只有鞋沒穿：穿齊上下身，其餘都有時只接「沒穿鞋」；連鞋也穿了就沒有這一段（穿齊了照舊，沒有多出來的句子）', () => {
    const { game } = rig()
    wear(game, 'pc', 'sailor', 'pleats')
    expect(descWear(game, 'pc')).toBe('男娘水手服上衣（上身）、櫻町百褶裙（下身）；沒穿鞋')
    wear(game, 'pc', 'loafers')
    expect(descWear(game, 'pc')).toBe('男娘水手服上衣（上身）、櫻町百褶裙（下身）、樂福鞋（鞋）')
  })

  it('外套敞開、裡面什麼都沒穿：列外套，再接沒穿的（不編裡面的衣服）；扣上時被蓋住的上身不提（看不到）；長外套連下身也不提', () => {
    const { game } = rig()
    wear(game, 'pc', 'jacket', 'loafers')
    // 0ge：穿著外套時，穿著後面接外套現在的樣子（敞開、已經扣上）
    expect(descWear(game, 'pc')).toBe('夾克・街（外套）、樂福鞋（鞋）；外套敞開，沒有拉上或扣上；沒穿上衣與內衣、下裝與內褲')
    coat(game, 'closed')
    expect(descWear(game, 'pc')).toBe('夾克・街（外套）、樂福鞋（鞋）；外套已經扣上；沒穿下裝與內褲')
    off(game, 'pc', 'jacket')
    coat(game, 'open')
    wear(game, 'pc', 'long', 'loafers')
    coat(game, 'closed')
    expect(descWear(game, 'pc')).toBe('長風衣（外套）、樂福鞋（鞋）；外套已經扣上')
  })

  it('連身類佔著上身與下身：不算沒穿上衣或下裝', () => {
    const { game } = rig()
    wear(game, 'pc', 'dress', 'loafers')
    expect(descWear(game, 'pc')).toBe('連身裙（上身）、樂福鞋（鞋）')
  })

  it('只戴飾品（頸）也是全裸：飾品列在前面，用「；」接「全裸，身上沒有穿任何衣物」', () => {
    const { game } = rig()
    wear(game, 'pc', 'it_choker')
    expect(descWear(game, 'pc')).toBe('項圈（頸）；全裸，身上沒有穿任何衣物')
    expect(bareOf(game.k, game.state, 'pc')).toEqual({ naked: true, bare: [] })
  })

  it('bareOf：穿了一些時看得到的地方沒穿的，照「上衣、下裝、鞋」的順序；全裸 naked 為真', () => {
    const { game } = rig()
    expect(bareOf(game.k, game.state, 'pc')).toEqual({ naked: true, bare: [] })
    wear(game, 'pc', 'bra', 'pleats')
    expect(bareOf(game.k, game.state, 'pc')).toEqual({ naked: false, bare: ['上衣', '鞋'] })
  })

  it('夥伴：有自己的裝備紀錄（脫光過）時照寫；從來沒有裝備紀錄的夥伴（內容寫死穿著的人）不寫沒穿', () => {
    const withGear = rig({ companion: 'gear' })
    wear(withGear.game, 'cp_mio', 'sailor2')
    expect(descWear(withGear.game, 'cp_mio')).toBe('男娘水手服上衣（上身）；沒穿下裝與內褲、鞋')
    off(withGear.game, 'cp_mio', 'sailor2')
    expect(descWear(withGear.game, 'cp_mio')).toBe(WEAR_NAKED)
    const noGear = rig({ companion: 'nogear' })
    expect(descWear(noGear.game, 'cp_mio')).toBeUndefined()
    expect(profileFor(noGear.game.k, noGear.game.state, 'cp_mio').wear).toBeUndefined()
  })
})

// =================================================================================================================================
describe('不變式 2992：判定（理由與轉折）的請求帶同一份穿著，全裸時是事實句', () => {
  it('判定的請求裡主角那一塊有「現在穿著」，和寫正文同一份：全裸寫全裸、穿很少寫沒穿的、穿整套照穿著', async () => {
    const { game, fake } = rig({ fake: true })
    expect(await wearIn(game, fake!, 'judge')).toBe(`${PC_WEAR_FIELD}：${WEAR_NAKED}`)
    wear(game, 'pc', 'bra', 'panty')
    expect(await wearIn(game, fake!, 'judge', '再看一次')).toBe(`${PC_WEAR_FIELD}：蕾絲內衣（內衣）、蕾絲內褲（內褲）；沒穿上衣、下裝、鞋`)
    wear(game, 'pc', 'sailor', 'pleats', 'loafers')
    const dressed = `${PC_WEAR_FIELD}：男娘水手服上衣（上身）、櫻町百褶裙（下身）、樂福鞋（鞋）`
    expect(await wearIn(game, fake!, 'judge', '再看一次')).toBe(dressed)
    expect(await wearIn(game, fake!, 'narrate', '再看一次')).toBe(dressed)
  })

  it('判定的主角那一塊只有穿著（沒有外觀）；NPC 的欄位照舊', async () => {
    const { game, fake } = rig({ fake: true })
    await askFree(game, fake!)
    expect(personOf(fake!.requestsFor('judge').at(-1)!, 'pc')).toEqual([`${PC_WEAR_FIELD}：${WEAR_NAKED}`, '隨身武器：沒有帶武器，空手'])
  })

  it('判定的配方資料：person_desc 的 pc 是 wear；提示詞 0.3.20 以上', async () => {
    const { readFileSync } = await import('node:fs')
    const { fileURLToPath } = await import('node:url')
    const judge = JSON.parse(readFileSync(fileURLToPath(new URL('../../data/prompts/tasks/judge.json', import.meta.url)), 'utf8')) as { recipe: Rec[] }
    expect(judge.recipe.find((r) => r.kind === 'person_desc')!.fields.pc).toEqual(['wear', 'hold'])
    const [a, b, c] = PROMPT_DEFAULTS.version.split('.').map(Number) as [number, number, number]
    expect(a * 1_000_000 + b * 1_000 + c).toBeGreaterThanOrEqual(3_020)
  })
})

// =================================================================================================================================
describe('不變式 2993：只有知道的才寫沒穿；字數；網內', () => {
  it('沒裝裝備功能：沒有人回答穿著，也不寫全裸（沒有資料不等於沒穿）', () => {
    const { game } = rig({ gear: false })
    expect(descWear(game, 'pc')).toBeUndefined()
    expect(wearFor(game.k, game.state, 'pc')).toBe('')
  })

  it('字數：穿著放不下時整件整件地少放，「沒穿…」那一段一定留下；穿著與外觀兩行合起來不超過上限', () => {
    const { game } = rig()
    wear(game, 'pc', 'sailor')
    const w = wearFor(game.k, game.state, 'pc')
    expect(Array.from(w).length).toBeLessThanOrEqual(PERSON_WEAR_MAX)
    expect(w.endsWith('；沒穿下裝與內褲、鞋')).toBe(true)
  })

  it('主角在網內（掛點 ai.net 回了地點）：全裸也沒有這一欄（網內看到的是化身）；回到現實又有', () => {
    let inNet = true
    const net: Feature = { id: 'fz_net', install: (k) => k.hooks.on('ai.net', 'fz_net', () => (inNet ? { place: { rank: 10, name: '測試的淺灘' } } : undefined)) }
    const { game } = rig({ features: [net] })
    expect(descWear(game, 'pc')).toBeUndefined()
    inNet = false
    expect(descWear(game, 'pc')).toBe(WEAR_NAKED)
  })
})
