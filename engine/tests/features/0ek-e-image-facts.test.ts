// 0ek-E（原本的 0ek-8；dev/work/0ek-e.md）的驗收：人物資料補 ElondiaRPG 的描繪事實。
// - 構圖（O1）：看得到的腿部飾品、裝在腿上的義體標 full_body；看得到的內褲標 cowboy_shot。
// - 穿在裡面（O3）：0ei 的 hidden 照舊（交給預處理時標「穿在裡面」，外殼的 describe.ts）。
// - 真空（O4）：外面那件會走光而且底下沒穿時多一條 vacuum.<top|bottom>，標成人；被扣上的外套蓋住不寫；不算「看得到的穿著」。
// - 氣質（O5）：主角在這一區的豔名到門檻換成一句英文（allure）；不是事實、指紋不變。
// - 自動立繪：npcs 回答 image.newcomers（這份紀錄的 npcs.meet 新建了關係條目的人）。
// 背面的部位（O2）目前沒有資料來源（義體的部位不分前後、光紋刺青沒有位置），事實的 back 旗標由外殼的測試（tests/shell/0ek-e-image.test.ts）驗。
// 跑法：npx vitest run tests/features/0ek-e-image-facts.test.ts
import { describe, expect, it } from 'vitest'
import type { ContentPack, Feature, Game, GameState, ImageSubjectRef, ItemStack } from '../../src'
import { askSubject, seenWear, subjectPrint } from '../../src'
import { characterFeature } from '../../src/features/character'
import { cyberwareFeature } from '../../src/features/cyberware'
import { FULL_BODY_PARTS, cyberFacts } from '../../src/features/cyberware/subject'
import { equip, gearFeature } from '../../src/features/gear'
import { VACUUM_FACT_PREFIX, VACUUM_IMAGE } from '../../src/features/gear/subject'
import { ALLURE_ROWS, allureOf, lewdFeature } from '../../src/features/lewd'
import { answerNewcomers } from '../../src/features/npcs/subject'
import { makeGame } from '../../src/testkit'

const PC: ImageSubjectRef = { kind: 'player', id: 'pc' }
type Rec = Record<string, unknown>

const bp = (id: string, name: string, covers: string[], more: Rec = {}): Rec => ({
  id, kind: 'armor', name, desc: `${name}。`, brand: 'b', grade: 1, legal: 'free', price: 0, size: 1, weight: 1, require: [], optional: [], armor: 0, covers, weight_class: 'light', ...more,
})
const PACK: ContentPack = {
  id: 'img_0ek8',
  content: {
    blueprint: [
      bp('bp_tee', '短T', ['upper'], { exposure: 2 }),
      bp('bp_shirt', '襯衫', ['upper'], { exposure: 0 }),
      bp('bp_skirt', '短裙', ['lower'], { exposure: 2 }),
      bp('bp_jeans', '牛仔褲', ['lower'], { exposure: 0 }),
      bp('bp_bra', '內衣', ['underwear_top']),
      bp('bp_briefs', '內褲', ['underwear_bottom']),
      bp('bp_coat', '風衣', ['outer']),
    ],
    item: [{ id: 'it_holster', name: '槍套腿帶', desc: '槍套。', category: 'accessory', grade: 1, size: 0, legal: 'free', tags: ['acc:leg'], weight: 0 }],
  },
} as unknown as ContentPack

const UIDS = ['bp_tee', 'bp_shirt', 'bp_skirt', 'bp_jeans', 'bp_bra', 'bp_briefs', 'bp_coat']
function dressed(wear: string[], o: { gender?: string; acc?: boolean } = {}): Game {
  const inv: ItemStack[] = [
    ...UIDS.map((id) => ({ id, qty: 1, data: { uid: `u_${id}`, parts: {} } })),
    ...(o.acc ? [{ id: 'it_holster', qty: 1 }] : []),
  ]
  const g = makeGame({ features: [characterFeature, gearFeature], content: [PACK], patch: { inventory: inv }, pc: o.gender ? { gender: o.gender } : {} }).game
  for (const id of wear) g.commit(equip(g.k, g.state, 'pc', `u_${id}`))
  if (o.acc) g.commit(equip(g.k, g.state, 'pc', 'it_holster'))
  return g
}
/** 主角的人物資料的事實（什麼都沒有時是空的）；adult false 是一般路由看得到的。 */
const facts = (g: Game, adult = true) => {
  const ask = askSubject(g.k, g.state, PC)
  if (!ask.ok) return []
  return adult ? ask.sheet.facts : ask.sheet.facts.filter((f) => f.adult !== true)
}
const fact = (g: Game, key: string) => facts(g).find((f) => f.key === key)

describe('0ek-8 真空（O4）', () => {
  it('會走光的上身、下身底下沒穿：各一條 vacuum，值照 Elondia、標成人；底下有穿或那件不走光就沒有', () => {
    const g = dressed(['bp_tee', 'bp_skirt'])
    expect(fact(g, `${VACUUM_FACT_PREFIX}top`)).toEqual({ key: 'vacuum.top', value: VACUUM_IMAGE.top, adult: true })
    expect(fact(g, `${VACUUM_FACT_PREFIX}bottom`)).toEqual({ key: 'vacuum.bottom', value: '沒穿內褲（no panties）', adult: true })
    expect(VACUUM_IMAGE.top).toBe('沒穿內衣（no bra）')
    const covered = dressed(['bp_tee', 'bp_skirt', 'bp_bra', 'bp_briefs'])
    expect(facts(covered).some((f) => f.key.startsWith(VACUUM_FACT_PREFIX))).toBe(false)
    const plain = dressed(['bp_shirt', 'bp_jeans'])
    expect(facts(plain).some((f) => f.key.startsWith(VACUUM_FACT_PREFIX))).toBe(false)
  })

  it('什麼都沒穿不算真空；男性不算上身真空；扣上的外套蓋住上身時不寫；不算「看得到的穿著」', () => {
    expect(facts(dressed([])).some((f) => f.key.startsWith(VACUUM_FACT_PREFIX))).toBe(false)
    const male = dressed(['bp_tee', 'bp_skirt'], { gender: 'male' })
    expect(fact(male, 'vacuum.top')).toBeUndefined()
    expect(fact(male, 'vacuum.bottom')).toBeDefined()
    const g = dressed(['bp_tee', 'bp_coat'])
    expect(fact(g, 'vacuum.top')).toBeDefined()
    ;(g.state.actors.pc!.ext.gear as { coat: string }).coat = 'closed'
    expect(fact(g, 'vacuum.top')).toBeUndefined()
    const wear = seenWear(g.k, dressed(['bp_tee']).state, PC, { adult: true })
    expect(wear.some((w) => w.name.includes('沒穿'))).toBe(false)
  })

  it('一般路由（成人的事實拿掉）看不到真空', () => {
    expect(facts(dressed(['bp_tee']), false).some((f) => f.key.startsWith(VACUUM_FACT_PREFIX))).toBe(false)
  })
})

describe('0ek-8 構圖（O1）', () => {
  it('看得到的內褲標 cowboy_shot；穿了下身（內褲在裡面）就是 hidden、沒有構圖', () => {
    const g = dressed(['bp_tee', 'bp_briefs'])
    expect(fact(g, 'gear.worn.underwear_bottom')).toMatchObject({ frame: 'cowboy_shot' })
    const inner = dressed(['bp_tee', 'bp_jeans', 'bp_briefs'])
    const f = fact(inner, 'gear.worn.underwear_bottom')!
    expect(f.hidden).toBe(true)
    expect(f.frame).toBeUndefined()
  })

  it('看得到的腿部飾品標 full_body', () => {
    const g = dressed(['bp_tee'], { acc: true })
    expect(fact(g, 'gear.acc.leg')).toMatchObject({ frame: 'full_body' })
  })

  it('裝在腿上的義體標 full_body，其他部位沒有構圖', () => {
    expect(FULL_BODY_PARTS).toEqual(['leg_l', 'leg_r'])
    const g = makeGame({ features: [cyberwareFeature] }).game
    g.state.actors.pc!.ext.cyber = { pieces: [{ uid: 'c1', bp: 'bp_leg_x', slot: 'leg_l', sink: 0, at: 0 }, { uid: 'c2', bp: 'bp_arm_x', slot: 'arm_r', sink: 0, at: 0 }] }
    const out = cyberFacts(g.k, g.state, 'pc')
    expect(out.find((f) => f.key === 'cyberware.leg_l.1')).toMatchObject({ frame: 'full_body' })
    expect(out.find((f) => f.key === 'cyberware.arm_r.1')!.frame).toBeUndefined()
  })
})

describe('0ek-8 氣質（O5）', () => {
  it('豔名換成氣質：取到達的最高一句（40、60、80，照 Elondia 的句子）', () => {
    expect(ALLURE_ROWS.map(([min]) => min)).toEqual([40, 60, 80])
    expect(allureOf(39)).toBe('')
    expect(allureOf(40)).toBe('a hint of allure in the eyes')
    expect(allureOf(79)).toBe('seductive gaze, faintly flushed cheeks')
    expect(allureOf(100)).toBe('openly sultry expression, flushed cheeks, inviting pose')
  })

  it('主角在這一區的豔名到門檻時人物資料有 allure；不是事實、指紋不變；NPC 沒有', () => {
    // 另外一個功能給主角一條事實（只有氣質不算有可以畫的資料）
    const look: Feature = { id: 'look_t', install: (k) => k.hooks.on('image.subject', 'look_t', ({ subject }) => (subject.kind === 'player' ? { from: 'look_t', facts: [{ key: 'look.hair', value: 'pink' }] } : undefined)) }
    const g = makeGame({ features: [characterFeature, lewdFeature, look] }).game
    const before = askSubject(g.k, g.state, PC)
    const district = g.state.location.district!
    g.state.meters = { ...g.state.meters, fame: { [district]: 65 } }
    const after = askSubject(g.k, g.state, PC)
    expect(after.ok && after.sheet.allure).toBe('seductive gaze, faintly flushed cheeks')
    if (before.ok && after.ok) expect(subjectPrint(after.sheet)).toBe(subjectPrint(before.sheet))
    g.state.meters = { ...g.state.meters, fame: { [district]: 10 } }
    const low = askSubject(g.k, g.state, PC)
    expect(low.ok ? low.sheet.allure : undefined).toBeUndefined()
  })
})

describe('自動立繪：npcs 回答 image.newcomers', () => {
  const T = { day: 1, hour: 9, minute: 0 }
  const state = (rel: Record<string, { first: typeof T }>): GameState => ({ pc: 'pc', ext: { npcs: { gen: {}, rosters: {}, seq: 0, rel, over: {} } } }) as unknown as GameState

  it('這份紀錄的 npcs.meet 新建了關係條目的人（first 等於那一條的時間）；以前就認識的、主角、被拿掉的不算；不重複', () => {
    const s = state({ npc_new: { first: T }, npc_old: { first: { day: 0, hour: 8, minute: 0 } } })
    const changes = [
      { op: 'npcs.meet', npc: 'npc_new', time: T }, { op: 'npcs.meet', npc: 'npc_new', time: T },
      { op: 'npcs.meet', npc: 'npc_old', time: T }, { op: 'npcs.meet', npc: 'npc_gone', time: T }, { op: 'npcs.meet', npc: 'pc', time: T },
      { op: 'time', minutes: 5 },
    ]
    expect(answerNewcomers(s, { changes })).toEqual([{ kind: 'npc', id: 'npc_new' }])
    expect(answerNewcomers(s, { changes: [] })).toEqual([])
  })
})
