// 0ei（dev/work/0ei-pc-outfit-in-prose.md；dev/adr/0108；待修 0ei，使用者瀏覽器回報：主角穿著男娘水手服上衣、櫻町百褶裙、夾克・街、防彈衣 M1……，
// 喝試劑的自由行動正文卻寫「連工裝褲布料磨過豐腴大腿」——寫正文的主角描述只有身體、沒有穿著，AI 自己編衣服）。
// 寫正文的場景層 <person>（外殼內建的 pc 描述：主角與夥伴）多一欄「現在穿著」：
//   - 來源是核心的 seenWear（掛點 image.subject 的 gear.* 事實；別人看不到的不算，誰看得到照 EQUIPMENT 第 5 節：裝備功能的 slotSeen 標 hidden——
//     被外套蓋住的、外面那一格穿著東西的內衣褲、外套扣上時標了 under_coat 的通用飾品；和成人場景的開場交代 features/scene/intro.ts 同一份）；
//   - 一件一個「名字（格位）」，用「、」接，最多 PERSON_WEAR_MAX 字（整件整件地截）；外觀讓出位子，兩行合起來在 PERSON_LOOK_MAX 以內；
//   - 什麼都沒穿、沒有人回答、主角在網內時沒有這一欄；
//   - 成人的過濾照現有的規則：標 adult 的事實只在成人路由而且「身體的私密描寫」開著時算；裝備的事實（含內衣、內褲）都不標：
//     內衣褲看得到時（外面那一格空著）兩個路由都列，穿在裡面時兩個路由都不列。
// 寫正文的 system 多一段 wear（WEAR_RULE，一直都在）；narrate 的 recipe 的 person_desc 的 pc 從 look 改成 look、wear；提示詞 0.3.19。
// 不變式：2957～2959（見工作紀錄第四節）。
// 內容一律用測試自帶的最小假資料（衣服的名字照使用者回報的那一套）；真的裝備功能回答掛點；假的服務商。

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import type { AiRequest, ContentPack, Feature, ItemStack, ReportDraft } from '../../src'
import { seenWear, seenWearOf } from '../../src'
import { PROMPT_DEFAULTS } from '../../data'
import { characterFeature } from '../../src/features/character'
import { equip, gearFeature, unequip } from '../../src/features/gear'
import { lewdFeature } from '../../src/features/lewd'
import { sceneFeature, sceneRawOf } from '../../src/features/scene'
import { FakeProvider } from '../../src/shell/ai/fakeProvider'
import { NARRATE_PROMPT, WEAR_RULE } from '../../src/shell/ai/freeAction'
import { PC_WEAR_FIELD, PERSON_LOOK_MAX, PERSON_WEAR_MAX, profileFor, wearFor } from '../../src/shell/ai/people'
import { METER_CONTENT, makeActor, makeGame, meterFeature, testMeter } from '../../src/testkit'

type Rec = Record<string, any>

const NARRATE_JSON = JSON.parse(readFileSync(fileURLToPath(new URL('../../data/prompts/tasks/narrate.json', import.meta.url)), 'utf8')) as { sections: Record<string, unknown>; recipe: Rec[] }

// ---- 假資料：使用者回報的那一套（名字原樣，夾克・街 的名字自己有「・」）----

const bp = (id: string, name: string, covers: string[], more: Rec = {}): Rec => ({
  id, kind: 'armor', name, desc: `${name}。`, brand: 'starbelle', grade: 1, legal: 'free', price: 100, size: 1, weight: 1, require: [{ type: 'fiber' }], optional: [],
  armor: 0, covers, weight_class: 'light', ...more,
})
const BLUEPRINTS = [
  bp('bp_sailor', '男娘水手服上衣', ['upper']),
  bp('bp_pleats', '櫻町百褶裙', ['lower']),
  bp('bp_cargo', '工裝褲', ['lower']),
  bp('bp_jacket', '夾克・街', ['outer']),
  bp('bp_vest', '防彈衣 M1', ['armor'], { armor: 1, weight_class: 'medium', weight: 2 }),
  bp('bp_loafers', '樂福鞋', ['shoes']),
  bp('bp_bra', '蕾絲內衣', ['underwear_top']),
  bp('bp_panty', '蕾絲內褲', ['underwear_bottom']),
  // 名字很長的五件（字數上限用）：每件 60 字
  ...['head', 'face', 'hands'].map((slot) => bp(`bp_long_${slot}`, `${slot}長`.padEnd(60, '長'), [slot])),
]
const PARTS = [{ id: 'pt_fiber0', name: '纖維', type: 'fiber', material: 'mech', brand: 'starbelle', grade: 1, price: 100, legal: 'free', cells: 1, stats: {}, weight: 0, size: 1, state: 'new' }]
const ITEMS = [
  { id: 'it_choker', name: '項圈', desc: '一條項圈。', category: 'accessory', grade: 1, size: 0, legal: 'free', tags: ['acc:neck'], weight: 0 },
  { id: 'it_badge', name: '胸章', desc: '別在上衣的胸章。', category: 'accessory', grade: 1, size: 0, legal: 'free', tags: ['acc:any'], weight: 0, under_coat: true },
]
const PACK: ContentPack = { id: 'ei_outfit', content: { blueprint: BLUEPRINTS, part: PARTS, item: ITEMS } as unknown as ContentPack['content'] }
const made = (uid: string, blueprint: string): ItemStack => ({ id: blueprint, qty: 1, data: { uid, parts: { fiber: 'pt_fiber0' } } })
const INVENTORY = (): ItemStack[] => [
  ...['sailor', 'pleats', 'cargo', 'jacket', 'vest', 'loafers', 'bra', 'panty'].map((x) => made(x, `bp_${x}`)),
  made('sailor2', 'bp_sailor'), made('pleats2', 'bp_pleats'),
  ...['head', 'face', 'hands'].map((x) => made(`long_${x}`, `bp_long_${x}`)), { id: 'it_choker', qty: 1 }, { id: 'it_badge', qty: 1 },
]
const LOOK = { body: { bust_size: '中', thigh_size: '粗' } }
const OUTFIT = ['sailor', 'pleats', 'jacket', 'vest', 'loafers', 'bra', 'panty']
/** 使用者那一套看得到的（內衣、內褲穿在上衣與裙子裡面，看不到，不列）。 */
// 0ge：穿著外套時，穿著後面接外套現在的樣子（預設是敞開、扣上寫已經扣上）
const COAT_OPEN = '；外套敞開，沒有拉上或扣上'
const COAT_CLOSED = '；外套已經扣上'
const OUTFIT_LINE = `現在穿著：男娘水手服上衣（上身）、櫻町百褶裙（下身）、夾克・街（外套）、防彈衣 M1（護甲）、樂福鞋（鞋）${COAT_OPEN}`

interface Rig { look?: unknown; fake?: boolean; features?: Feature[]; companion?: boolean; contentOff?: string[] }
function rig(o: Rig = {}) {
  const { game, fake } = makeGame({
    features: [characterFeature, gearFeature, ...(o.features ?? [])], content: [PACK], promptDefaults: PROMPT_DEFAULTS,
    pc: { ext: o.look === null ? {} : { profile: { look: o.look ?? LOOK } } } as never,
    actors: o.companion ? [makeActor({ id: 'cp_mio', name: '澪', role: 'companion', gender: 'female', ext: { profile: { look: LOOK } } })] : [],
    patch: { inventory: INVENTORY(), time: { day: 3, hour: 10, minute: 0 }, ...(o.contentOff ? { rules: { contentOff: o.contentOff } } : {}) } as never,
    ...(o.fake ? { fake: new FakeProvider() } : {}),
  } as never)
  return { game, fake: fake as FakeProvider | undefined }
}
type G = ReturnType<typeof rig>['game']

const wear = (g: G, actor: string, ...uids: string[]): void => { for (const uid of uids) g.commit(equip(g.k, g.state, actor, uid)) }
const off = (g: G, actor: string, uid: string): void => { g.commit(unequip(g.k, g.state, actor, uid)) }
const step = (changes: ReportDraft['changes']): ReportDraft => ({ kind: 'action', action: 'test.step', location: { district: 'test' }, party: [], timeline: [], changes, outcome: { result: 'ok', summary: '測試' } } as ReportDraft)
const coat = (g: G, how: 'open' | 'closed', actor = 'pc'): void => { g.commit(step([{ op: 'gear.coat', id: actor, coat: how } as never])) }

/** 請求裡某個人的 <person> 一塊的每一行（沒有這一塊是 null）。 */
function personOf(req: AiRequest, id: string): string[] | null {
  const user = req.messages.filter((m) => m.role === 'user').map((m) => m.content).join('\n')
  const m = new RegExp(`<person id="${id}" name="[^"]*">\\n([\\s\\S]*?)\\n</person>`).exec(user)
  return m ? m[1]!.split('\n') : null
}
const wearLine = (lines: string[] | null): string | undefined => lines?.find((l) => l.startsWith(`${PC_WEAR_FIELD}：`))
/** 自由行動一次，回傳這一次寫正文的請求。 */
async function freeNarrate(g: G, fake: FakeProvider, text = '喝下試劑'): Promise<AiRequest> {
  const before = fake.requestsFor('narrate').length
  await g.act({ kind: 'free', text })
  await g.textIdle()
  const reqs = fake.requestsFor('narrate')
  expect(reqs.length, '寫正文要問 AI').toBeGreaterThan(before)
  return reqs.at(-1)!
}
/** pc 描述讀一個人（場景層用的那一份）。 */
const pcDesc = (g: G, id: string, adult = false) => g.k.prompts.desc.get('pc')!.read(g.state, id, { task: 'narrate', target: 'narrate', adult })
const descWearFull = (g: G, id: string, adult = false): string | undefined => pcDesc(g, id, adult)?.fields.find(([f]) => f === 'wear')?.[1] as string | undefined
// 0fz 起「現在穿著」後面可能接「；沒穿…」（沒穿的事實，見 0fz-naked-prose.test.ts）、0ge 起接「；外套敞開…」（見 0ge-dress-rule.test.ts）；0ei 的斷言只看前面穿著的那一串
const descWear = (g: G, id: string, adult = false): string | undefined => descWearFull(g, id, adult)?.split('；')[0] || undefined

// =================================================================================================================================
describe('不變式 2957：寫正文的場景層 <person> 帶主角與夥伴看得到的穿著（「現在穿著」），跟著狀態變', () => {
  it('使用者回報的那一套：寫正文的請求裡主角那一塊有「外觀」與「現在穿著」兩行，穿著照穿著格的順序、一件一個「名字（格位）」；名字有「・」的照原樣；穿在裡面的內衣褲不列', async () => {
    const { game, fake } = rig({ fake: true })
    wear(game, 'pc', ...OUTFIT)
    const lines = personOf(await freeNarrate(game, fake!), 'pc')!
    expect(lines[0]).toMatch(/^外觀：/)
    expect(wearLine(lines)).toBe(OUTFIT_LINE)
    expect(lines.indexOf(OUTFIT_LINE)).toBe(1)
  })

  it('換衣服：脫下百褶裙換上工裝褲，下一次寫正文的請求跟著變（同一個場景，黏著的那一塊照新的字送）', async () => {
    const { game, fake } = rig({ fake: true })
    wear(game, 'pc', ...OUTFIT)
    expect(wearLine(personOf(await freeNarrate(game, fake!), 'pc'))).toContain('櫻町百褶裙（下身）')
    off(game, 'pc', 'pleats')
    wear(game, 'pc', 'cargo')
    const now = wearLine(personOf(await freeNarrate(game, fake!, '再喝一口'), 'pc'))!
    expect(now).toContain('工裝褲（下身）')
    expect(now).not.toContain('百褶裙')
  })

  it('外套扣上：被蓋住的上身與護甲、標了 under_coat 的通用飾品不列；打開又回來', async () => {
    const { game, fake } = rig({ fake: true })
    wear(game, 'pc', ...OUTFIT)
    coat(game, 'closed')
    const closed = wearLine(personOf(await freeNarrate(game, fake!), 'pc'))!
    expect(closed).toBe(`現在穿著：櫻町百褶裙（下身）、夾克・街（外套）、樂福鞋（鞋）${COAT_CLOSED}`)
    // 通用飾品標了 under_coat：扣上時看不到，打開時看得到
    game.commit(equip(game.k, game.state, 'pc', 'it_badge'))
    expect(descWear(game, 'pc')).toBe('櫻町百褶裙（下身）、夾克・街（外套）、樂福鞋（鞋）')
    coat(game, 'open')
    expect(wearLine(personOf(await freeNarrate(game, fake!, '再喝一口'), 'pc'))).toBe(OUTFIT_LINE.replace(COAT_OPEN, `、胸章（通用飾品）${COAT_OPEN}`))
  })

  it('內衣褲只有外面那一格空著時才列：脫掉上衣列出內衣；外套扣上時（上身被蓋住）又不列', () => {
    const { game } = rig()
    wear(game, 'pc', 'sailor', 'pleats', 'jacket', 'bra', 'panty')
    expect(descWear(game, 'pc')).toBe('男娘水手服上衣（上身）、櫻町百褶裙（下身）、夾克・街（外套）')
    off(game, 'pc', 'sailor')
    expect(descWear(game, 'pc')).toBe('櫻町百褶裙（下身）、夾克・街（外套）、蕾絲內衣（內衣）')
    coat(game, 'closed')
    expect(descWear(game, 'pc')).toBe('櫻町百褶裙（下身）、夾克・街（外套）')
    coat(game, 'open')
    off(game, 'pc', 'pleats')
    expect(descWear(game, 'pc')).toBe('夾克・街（外套）、蕾絲內衣（內衣）、蕾絲內褲（內褲）')
  })

  it('什麼都沒穿：「現在穿著」寫全裸（0fz；細節在 0fz-naked-prose.test.ts），外觀照舊；沒有外觀也沒有裝備功能時主角沒有 <person> 這一塊', async () => {
    const bare = rig({ fake: true })
    const lines = personOf(await freeNarrate(bare.game, bare.fake!), 'pc')!
    expect(lines[0]).toMatch(/^外觀：/)
    expect(wearLine(lines)).toBe('現在穿著：全裸，身上沒有穿任何衣物')
    // 沒有外觀、也沒有裝備功能回答：沒有這一塊（沒有資料不等於沒穿）
    const none = makeGame({ features: [characterFeature], content: [PACK], promptDefaults: PROMPT_DEFAULTS, pc: { ext: {} } as never, patch: { time: { day: 3, hour: 10, minute: 0 } } as never, fake: new FakeProvider() } as never)
    expect(personOf(await freeNarrate(none.game as G, none.fake as FakeProvider), 'pc')).toBeNull()
    // 只有穿著、沒有外觀：那一塊只有穿著一行
    const onlyWear = rig({ fake: true, look: null })
    wear(onlyWear.game, 'pc', 'sailor', 'pleats', 'loafers')
    expect(personOf(await freeNarrate(onlyWear.game, onlyWear.fake!), 'pc')).toEqual(['現在穿著：男娘水手服上衣（上身）、櫻町百褶裙（下身）、樂福鞋（鞋）', '隨身武器：沒有帶武器，空手'])
  })

  it('飾品也算（頸）；夥伴有自己的一套（裝備功能用 npc 這一種回答）', () => {
    const { game } = rig({ companion: true })
    wear(game, 'pc', 'sailor', 'it_choker')
    wear(game, 'cp_mio', 'sailor2', 'pleats2')
    expect(descWear(game, 'pc')).toBe('男娘水手服上衣（上身）、項圈（頸）')
    expect(descWear(game, 'cp_mio')).toBe('男娘水手服上衣（上身）、櫻町百褶裙（下身）')
    expect(pcDesc(game, 'cp_mio')!.fields.map(([f]) => f)).toEqual(['look', 'wear', 'hold'])
  })

  it('主角在網內（掛點 ai.net 回了地點）：沒有穿著那一欄（網內看到的是化身），外觀照舊；回到現實又有', () => {
    let inNet = true
    const net: Feature = { id: 'ei_net', install: (k) => k.hooks.on('ai.net', 'ei_net', () => (inNet ? { place: { rank: 10, name: '測試的淺灘' } } : undefined)) }
    const { game } = rig({ features: [net] })
    wear(game, 'pc', ...OUTFIT)
    expect(descWear(game, 'pc')).toBeUndefined()
    expect(pcDesc(game, 'pc')!.fields.map(([f]) => f)).toEqual(['look'])
    inNet = false
    expect(descWearFull(game, 'pc')).toBe(OUTFIT_LINE.slice(`${PC_WEAR_FIELD}：`.length))
  })
})

// =================================================================================================================================
describe('不變式 2958：穿著的字數上限、外觀讓位、成人的過濾照現有的規則', () => {
  it('穿著最多 PERSON_WEAR_MAX 字，整件整件地放（放不下的那一件與之後的不放，不截一半）', () => {
    const { game } = rig()
    wear(game, 'pc', 'long_head', 'long_face', 'sailor', 'pleats', 'long_hands', 'loafers')
    const w = wearFor(game.k, game.state, 'pc')
    expect(Array.from(w).length).toBeLessThanOrEqual(PERSON_WEAR_MAX)
    // 每一件都是完整的「名字（格位）」
    const names = ['head長'.padEnd(60, '長'), 'face長'.padEnd(60, '長')]
    for (const piece of w.split('、')) expect(piece).toMatch(/^.+（.+）$/)
    expect(w.startsWith(`${names[0]}（頭部）、${names[1]}（面部）`)).toBe(true)
    // 第 3 件以後照順序放到放不下為止
    const all = ['男娘水手服上衣（上身）', '櫻町百褶裙（下身）', `${'hands長'.padEnd(60, '長')}（手）`, '樂福鞋（鞋）']
    let expectText = `${names[0]}（頭部）、${names[1]}（面部）`
    for (const p of all) { if (Array.from(`${expectText}、${p}`).length > PERSON_WEAR_MAX) break; expectText = `${expectText}、${p}` }
    expect(w).toBe(expectText)
  })

  it('外觀很長時讓出位子：「外觀：」與「現在穿著：」兩行合起來在 PERSON_LOOK_MAX 字以內，寫正文的請求兩行都在（穿著那一行不會被一個人的上限整行拿掉）', async () => {
    const long = { body: { bust_size: '中', bust_size_text: '長'.repeat(800) } }
    const { game, fake } = rig({ fake: true, look: long })
    wear(game, 'pc', ...OUTFIT)
    const p = profileFor(game.k, game.state, 'pc')
    expect(Array.from(`外觀：${p.look}\n現在穿著：${p.wear}\n隨身武器：${p.hold}`).length).toBeLessThanOrEqual(PERSON_LOOK_MAX)
    const lines = personOf(await freeNarrate(game, fake!), 'pc')!
    // 0hm 起多一行「隨身武器」：三行合起來在上限以內
    expect(lines).toHaveLength(3)
    expect(lines[1]).toBe(OUTFIT_LINE)
    // 全裸（0fz）：「全裸」那一行也算在內，兩行合起來照樣在 PERSON_LOOK_MAX 以內
    const bare = rig({ look: long })
    const b = profileFor(bare.game.k, bare.game.state, 'pc')
    expect(Array.from(`外觀：${b.look}\n現在穿著：${b.wear}\n隨身武器：${b.hold}`).length).toBe(PERSON_LOOK_MAX)
  })

  it('內衣、內褲是穿著，不是成人的事實：看得到時一般路由、成人路由、關掉「身體的私密描寫」都照樣列；穿在裡面時都不列', () => {
    const on = rig()
    wear(on.game, 'pc', 'bra', 'panty')
    const offRig = rig({ contentOff: ['intimate_body'] })
    wear(offRig.game, 'pc', 'bra', 'panty')
    const routes = (): Array<[G, boolean]> => [[on.game, false], [on.game, true], [offRig.game, true], [offRig.game, false]]
    for (const [g, adult] of routes()) expect(descWear(g, 'pc', adult)).toBe('蕾絲內衣（內衣）、蕾絲內褲（內褲）')
    for (const g of [on.game, offRig.game]) wear(g, 'pc', 'sailor', 'pleats')
    for (const [g, adult] of routes()) expect(descWear(g, 'pc', adult)).toBe('男娘水手服上衣（上身）、櫻町百褶裙（下身）')
  })

  it('標 adult 的穿著事實（照生圖的規則）：只在成人路由而且「身體的私密描寫」開著時列', () => {
    const adultFact: Feature = {
      id: 'ei_adult', install: (k) => k.hooks.on('image.subject', 'zz_ei_adult', ({ subject }) => (subject.id === 'pc' ? { from: 'zz_ei_adult', facts: [{ key: 'gear.worn.ei_test', value: '測試・成人的穿著', adult: true }] } : undefined)),
    }
    const on = rig({ features: [adultFact] })
    wear(on.game, 'pc', 'sailor')
    expect(descWear(on.game, 'pc', false)).toBe('男娘水手服上衣（上身）')
    expect(descWear(on.game, 'pc', true)).toBe('男娘水手服上衣（上身）、成人的穿著（測試）')
    const offRig = rig({ features: [adultFact], contentOff: ['intimate_body'] })
    wear(offRig.game, 'pc', 'sailor')
    expect(descWear(offRig.game, 'pc', true)).toBe('男娘水手服上衣（上身）')
  })

  it('seenWearOf（純函式）：只看 gear. 開頭；標 hidden 的、被外套蓋住的不算；名字是第一個「・」之後的整段；沒有「・」整段是名字；同名只列一次；格式不對的略過', () => {
    const facts = [
      { key: 'gear.worn.upper', value: '上身・男娘水手服上衣（被外套蓋住）' },
      { key: 'gear.worn.underwear_top', value: '內衣・蕾絲內衣', hidden: true },
      { key: 'gear.worn.outer', value: '外套・夾克・街' },
      { key: 'look.body.height', value: '高' },
      { key: 'gear.acc.any1', value: '髮夾' },
      { key: 'gear.acc.any2', value: '通用飾品・髮夾' },
      { key: 'gear.worn.x', value: 3 },
      null,
      { key: 'gear.worn.adult', value: '測試・成人的', adult: true },
    ]
    expect(seenWearOf(facts, { adultFacts: false })).toEqual([{ key: 'gear.worn.outer', slot: '外套', name: '夾克・街' }, { key: 'gear.acc.any1', slot: '', name: '髮夾' }])
    expect(seenWearOf(facts, { adultFacts: true }).map((w) => w.name)).toEqual(['夾克・街', '髮夾', '成人的'])
  })
})

// =================================================================================================================================
describe('不變式 2959：寫正文的 system 一直有 wear 那一段（提示詞 0.3.19）；narrate 的配方帶 pc 的 wear；算回報沒有', () => {
  it('預設資料的版本是 0.3.19 以上；narrate.json 的 wear 段和程式的 WEAR_RULE 一字不差；程式宣告了這一段；配方的 pc 是 look、wear', () => {
    const [a, b, c] = PROMPT_DEFAULTS.version.split('.').map(Number) as [number, number, number]
    expect(a * 1_000_000 + b * 1_000 + c).toBeGreaterThanOrEqual(3_019)
    expect(NARRATE_JSON.sections.wear).toBe(WEAR_RULE)
    expect(NARRATE_PROMPT.sections.some((s) => (s as { id?: string }).id === 'wear')).toBe(true)
    expect(WEAR_RULE).toContain('現在穿著')
    expect(NARRATE_JSON.recipe.find((r) => r.kind === 'person_desc')!.fields.pc).toEqual(['look', 'wear', 'hold'])
  })

  it('有沒有穿著，寫正文的 system 都一樣（system 不隨請求變），而且帶這一句；穿著不在 system 裡', async () => {
    const dressed = rig({ fake: true })
    wear(dressed.game, 'pc', ...OUTFIT)
    const a = await freeNarrate(dressed.game, dressed.fake!)
    const bare = rig({ fake: true })
    const b = await freeNarrate(bare.game, bare.fake!)
    expect(a.system).toBe(b.system)
    expect(a.system).toContain(WEAR_RULE)
    expect(a.system).not.toContain('男娘水手服上衣')
  })

  it('算回報的請求沒有「現在穿著」（判定從 0.3.20 起帶，見 0fz-naked-prose.test.ts）', async () => {
    const { game, fake } = rig({ fake: true })
    wear(game, 'pc', ...OUTFIT)
    await freeNarrate(game, fake!)
    expect(fake!.requestsFor('reward').length).toBeGreaterThan(0)
    for (const req of fake!.requestsFor('reward')) expect(req.messages.map((m) => m.content).join('\n')).not.toContain('現在穿著')
  })
})

// =================================================================================================================================
// 成人場景的開場交代（features/scene/intro.ts）和寫正文用同一份規則：真的裝備功能回答時，開場的穿著就是 seenWear 的名字（最多 6 件）。
const POS = {
  id: 'pos_face', name: '面對面', people: 2, roles: [{ id: 'a', upper: true }, { id: 'b', upper: false }], mult: { a: 1, b: 1.5 }, initiative_drift: 3, tags: [], unlocked_by: null,
  links: [{ from: ['a', 'mouth'], to: ['b', 'mouth'] }, { from: ['a', 'front'], to: ['b', 'front'] }],
}
const SCENE_PACK: ContentPack = { id: 'ei_scene', content: { night_skill: [], position: [POS], tendency_tag: [] } } as unknown as ContentPack
const BRIDGE = { sensitivity: 50, tolerance: 30, craving: 30, docility: 10 }

describe('不變式 2957：成人場景的開場交代與寫正文的穿著是同一份（核心 seenWear）', () => {
  it('開場的主角穿著 ＝ seenWear 的名字（前 6 件）；名字有「・」的照原樣（以前取最後一段，「夾克・街」會變成「街」）；穿在裡面的內衣褲不列（以前列）', () => {
    const ann = makeActor({ id: 'npc_ann', name: '安', role: 'npc', gender: 'female', ext: { bridge: BRIDGE } })
    const g = makeGame({
      features: [characterFeature, gearFeature, lewdFeature, meterFeature(testMeter({ kind: 'affinity', owner: 'test', name: '親密度', min: -100, max: 100, keyed: 'npc' })), sceneFeature],
      content: [PACK, SCENE_PACK, METER_CONTENT], actors: [ann], ai: { ai: 0 },
      pc: { ext: { bridge: BRIDGE, tendency: { axes: {}, points: {}, tags: {} } } },
      patch: { inventory: INVENTORY() },
    } as never).game
    wear(g, 'pc', ...OUTFIT)
    g.launch('scene', { with: ['npc_ann'], nature: 'mutual', mode: 'simple' }, { by: 'test' })
    const pcWear = (sceneRawOf(g.state) as Rec).intro.people.find((x: Rec) => x.id === 'pc').wear
    const names = seenWear(g.k, g.state, { kind: 'player', id: 'pc' }, { adult: true }).map((w) => w.name)
    expect(pcWear).toEqual(names.slice(0, 6))
    expect(pcWear).toEqual(['男娘水手服上衣', '櫻町百褶裙', '夾克・街', '防彈衣 M1', '樂福鞋'])
    expect(pcWear).not.toContain('街')
    // 寫正文那一份照同樣的順序，多了格位
    expect(wearFor(g.k, g.state, 'pc').split('；')[0]!.split('、').slice(0, 6).map((x) => x.replace(/（[^（）]*）$/, ''))).toEqual(pcWear)
  })
})
