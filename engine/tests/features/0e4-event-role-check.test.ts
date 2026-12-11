// 0e4：載入內容時檢查事件用到的 `$a`～`$d` 在那個版本有沒有人（dev/work/0e4-event-role-check.md；0dx 的引擎端）。
// 規格：EVENTS 第 2 節 cast（登場角色）、第 4.5 節（契約範圍的 `$a`）、第 5 節（chain 帶人）；DATA 第 5 節（版本物件的 cast）。
// 內容一律用測試自帶的最小假資料。錯誤走 ready（ContentError，和別的內容錯誤一樣），警告走 Feature.warnings。
// 不變式3094。

import { describe, expect, it } from 'vitest'
import type { ContentPack, Feature } from '../../src'
import { ContentError, previewWorld } from '../../src'
import { directorFeature, eventRoleCheck, eventRunFeature } from '../../src/features/director'
import { defeatFeature } from '../../src/features/defeat'
import { METER_CONTENT, TEST_COMBAT, makeGame, makePack, meterFeature, testMeter } from '../../src/testkit'

type Fx = Record<string, unknown>
const SCOPES = [
  { id: 'street', triggers: { enter_block: 1 }, cooldown_hours: 0, repeat_days: 0, lost: 'drop' },
  { id: 'contract', triggers: { order: 1 }, cooldown_hours: 0, repeat_days: 0, lost: 'drop' },
]
const flag = (key: string): Fx => ({ kind: 'flag', key, value: true })
const opt = (id: string, text: string, o: Fx = {}): Fx => ({ id, text, outcomes: { any: [] }, ...o })
const ev = (id: string, body: Fx, o: Fx = {}): Fx => ({ id, scope: 'street', triggers: ['enter_block'], ...body, ...o })
const cast = (...roles: string[]): Fx[] => roles.map((role) => ({ role, gen: {} }))
/** 選項的效果用到 `$角色`（旗標名結尾的 _$鍵是每個人一份的寫法；整個字串剛好是代號的也算）。 */
const useFx = (role: string, id = 'o1'): Fx => opt(id, '照做。', { outcomes: { any: [flag(`seen_$${role}`)] } })
/** 一件只有一個選項、效果用到 `$role` 的事件。 */
const uses = (id: string, role: string, o: Fx = {}): Fx => ev(id, { text: '事情發生了。', options: [useFx(role)] }, o)
/** 一個 chain 到 target 的選項。 */
const chainTo = (target: string): Fx => opt('o1', '接下去。', { outcomes: { any: [{ kind: 'chain', event: target }] } })

const FEATURES: Feature[] = [
  directorFeature, eventRunFeature, defeatFeature, TEST_COMBAT,
  meterFeature(testMeter({ kind: 'hostility', owner: 'test', name: '敵對值', keyed: 'faction' })),
]
const pack = (events: Fx[], defeat: Fx[] = []): ContentPack => ({
  id: 'role_check_test',
  content: { event_scope: SCOPES, event: events, ...(defeat.length > 0 ? { defeat_event: defeat } : {}) } as unknown as ContentPack['content'],
})
const load = (events: Fx[], defeat: Fx[] = []) => makeGame({ features: FEATURES, content: [METER_CONTENT, pack(events, defeat)] }).game
/** 載入的錯誤（沒有錯是空陣列）。 */
const errorsOf = (events: Fx[], defeat: Fx[] = []): string[] => {
  try {
    load(events, defeat)
    return []
  } catch (e) {
    if (e instanceof ContentError) return e.problems
    throw e
  }
}
const warningsOf = (events: Fx[], defeat: Fx[] = []): string[] => load(events, defeat).contentWarnings().filter((w) => /\$[a-d]/.test(w))

describe('缺角色：這一版的 cast 沒有、也沒有人 chain 帶來', () => {
  it('效果用到 $a 而 cast 沒有 a：載入報錯，寫出是哪一件、哪一處、哪一個角色', () => {
    const p = errorsOf([uses('ev_x', 'a')])
    expect(p).toHaveLength(1)
    expect(p[0]).toMatch(/^event\/ev_x：/)
    expect(p[0]).toContain('options[0]')
    expect(p[0]).toContain('$a')
  })

  it('cast 有 a 就不報；沒有分版本的事件不說「X 版」', () => {
    expect(errorsOf([uses('ev_x', 'a', { cast: cast('a') })])).toEqual([])
    expect(errorsOf([uses('ev_x', 'a')])[0]).not.toContain('default 版')
  })

  it('條件（need）、場景對象（adult_scene.circles）、效果各自報；每個角色一條', () => {
    const e = ev('ev_x', {
      text: '事情發生了。',
      options: [
        opt('o1', '甲。', { need: { kind: 'flag', key: 'known_$b' } }),
        opt('o2', '乙。', { adult_scene: { when: 'always', circles: [['$pc', '$c']] } }),
        useFx('a', 'o3'),
      ],
    })
    const p = errorsOf([e])
    expect(p).toHaveLength(3)
    expect(p.some((m) => m.includes('$a') && m.includes('options[2]'))).toBe(true)
    expect(p.some((m) => m.includes('$b') && m.includes('options[0].need'))).toBe(true)
    expect(p.some((m) => m.includes('$c') && m.includes('adult_scene.circles'))).toBe(true)
  })

  it('stages 的選項、inherit 之後 more 接的選項也查（解開之後才是真的會開出來的）', () => {
    const base = { text: '開場。', stages: [{ options: [useFx('a')] }, { inherit: 'default.stages.0', more: [useFx('b', 'm1')] }] }
    const p = errorsOf([ev('ev_x', { versions: { default: base } }, { cast: cast('a') })])
    expect(p).toHaveLength(1)
    expect(p[0]).toContain('$b')
    expect(p[0]).toContain('stages[1]')
  })

  it('swap 對調過的代號照換過的查（a 換成 b，cast 有 b 就過）', () => {
    const base = { text: '開場。', stages: [{ options: [useFx('a')] }, { inherit: 'default.stages.0', swap: { a: 'b' } }] }
    expect(errorsOf([ev('ev_x', { versions: { default: base } }, { cast: cast('a', 'b') })])).toEqual([])
  })

  it('事件的 requires 用到的也算（沒有 cast 的 $a 在選人之前就換不到）', () => {
    const p = errorsOf([ev('ev_x', { text: '。', options: [opt('o1', '好。')] }, { requires: { kind: 'flag', key: 'near_$a' } })])
    expect(p).toHaveLength(1)
    expect(p[0]).toContain('requires')
  })
})

describe('chain：前一件帶得到的不報', () => {
  const next = (o: Fx = {}) => uses('ev_next', 'a', { chain_only: true, ...o })

  it('前一件的 cast 有 a：下一件沒寫 cast 也用得了 $a', () => {
    expect(errorsOf([ev('ev_pre', { text: '前。', options: [chainTo('ev_next')] }, { cast: cast('a') }), next()])).toEqual([])
  })

  it('前一件這一版沒有 a：下一件報錯，訊息寫出前一件是誰', () => {
    const p = errorsOf([ev('ev_pre', { text: '前。', options: [chainTo('ev_next')] }), next()])
    expect(p).toHaveLength(1)
    expect(p[0]).toMatch(/^event\/ev_next：/)
    expect(p[0]).toContain('ev_pre')
  })

  it('chain_only 的事件沒有前一件：用到的角色全部要自己有 cast', () => {
    expect(errorsOf([next()])[0]).toMatch(/^event\/ev_next：/)
    expect(errorsOf([next({ cast: cast('a') })])).toEqual([])
  })

  it('多個前一件：取交集（每一件都帶得到才算）', () => {
    const pre = (id: string, roles: string[]) => ev(id, { text: '前。', options: [chainTo('ev_next')] }, { cast: cast(...roles) })
    const both = uses('ev_next', 'a', { chain_only: true, cast: [] })
    const needsB = ev('ev_next', { text: '後。', options: [useFx('a'), opt('o2', '乙。', { outcomes: { any: [flag('x_$b')] } })] }, { chain_only: true })
    // 兩件前一件都有 a、只有一件有 b：$a 過，$b 不過（而且說是前一件沒有每一件都帶來）
    const p = errorsOf([pre('ev_p1', ['a', 'b']), pre('ev_p2', ['a']), needsB])
    expect(p).toHaveLength(1)
    expect(p[0]).toContain('$b')
    expect(p[0]).toContain('ev_p1')
    expect(p[0]).toContain('ev_p2')
    expect(errorsOf([pre('ev_p1', ['a', 'b']), pre('ev_p2', ['a', 'b']), needsB])).toEqual([])
    expect(errorsOf([pre('ev_p1', ['a']), pre('ev_p2', ['a']), both])).toEqual([])
    // 其中一件沒有 a：下一件的 $a 就不算有人
    expect(errorsOf([pre('ev_p1', ['a']), pre('ev_p2', ['b']), both])).toHaveLength(1)
  })

  it('前一件自己的版本 cast 也算（前一件的 masc 版有 a、default 版沒有：下一件的 masc 版過、default 版報）', () => {
    const pre = ev('ev_pre', { versions: { default: { text: '前。', options: [chainTo('ev_next')] }, masc: { cast: cast('a') } } })
    const to = ev('ev_next', { versions: { default: { text: '後。', options: [useFx('a')] }, masc: { text: '後。' } } }, { chain_only: true })
    const p = errorsOf([pre, to])
    expect(p).toHaveLength(1)
    expect(p[0]).toContain('default 版')
  })
})

describe('版本的 cast 只管該版', () => {
  it('default 版沒有 a、masc 版的 cast 補了 a：只有 default 版報錯', () => {
    const e = ev('ev_x', { versions: { default: { text: '一般。', options: [useFx('a')] }, masc: { cast: cast('a') } } })
    const p = errorsOf([e])
    expect(p).toHaveLength(1)
    expect(p[0]).toContain('default 版')
    expect(p[0]).not.toContain('masc 版')
  })

  it('各版自己的選項各用自己的角色：新的 role 只在該版有人，別的版用到就報；事件本身的 cast 每一版都有', () => {
    const e = ev('ev_x', {
      versions: {
        default: { text: '一般。', options: [useFx('a')] },
        masc: { text: '被動。', options: [useFx('b')], cast: cast('b') },
        yuri: { text: '同。', options: [useFx('b')] },
      },
    }, { cast: cast('a') })
    const p = errorsOf([e])
    expect(p).toHaveLength(1)
    expect(p[0]).toContain('yuri 版')
    expect(p[0]).toContain('$b')
  })

  it('只換 cast 的版本沒有自己的段落，照 default 的內容查（用 default 的 $a、這一版的 cast 沒有也報）', () => {
    const e = ev('ev_x', { versions: { default: { text: '一般。', options: [useFx('a')] }, yuri: { cast: cast('c') } } }, { cast: cast('a') })
    expect(errorsOf([e])).toEqual([])
  })
})

describe('只在文字裡用到：警告，不擋載入', () => {
  const textOnly = (o: Fx = {}) => ev('ev_x', { text: '$a 看著你。', options: [opt('o1', '回看 $a。')] }, o)

  it('正文、選項的字寫了 $a 而沒有人：不報錯、載入得起來，警告寫出是哪一件、哪個角色', () => {
    expect(errorsOf([textOnly()])).toEqual([])
    const w = warningsOf([textOnly()])
    expect(w).toHaveLength(1)
    expect(w[0]).toMatch(/^event\/ev_x：/)
    expect(w[0]).toContain('$a')
  })

  it('有人就沒有警告', () => {
    expect(warningsOf([textOnly({ cast: cast('a') })])).toEqual([])
  })

  it('同一個角色文字與效果都用到：只報錯誤，不重複警告', () => {
    const e = ev('ev_x', { text: '$a 看著你。', options: [useFx('a')] })
    expect(errorsOf([e])).toHaveLength(1)
  })

  it('chain 帶得到的文字用法也不警告', () => {
    const pre = ev('ev_pre', { text: '前。', options: [chainTo('ev_next')] }, { cast: cast('a') })
    expect(warningsOf([pre, ev('ev_next', { text: '$a 笑了。', options: [opt('o1', '嗯。')] }, { chain_only: true })])).toEqual([])
  })
})

describe('例外：觸發點與機制供應的角色', () => {
  it('cast 的 { trigger: with }、{ trigger: employer } 是 cast 的一位：照常有人', () => {
    const e = ev('ev_x', { text: '。', options: [useFx('a'), opt('o2', '乙。', { outcomes: { any: [flag('x_$b')] } })] }, { cast: [{ role: 'a', trigger: 'with' }, { role: 'b', trigger: 'employer' }] })
    expect(errorsOf([e])).toEqual([])
  })

  it('範圍 contract 的 $a 是觸發點綁的對方（where.npc 就是他）：不用寫 cast；$b 不在此限', () => {
    const c = (role: string) => ev(`ct_${role}`, { text: '。', options: [useFx(role)] }, { scope: 'contract', triggers: ['order'], where: { npc: 'npc_x' } })
    expect(errorsOf([c('a')])).toEqual([])
    expect(errorsOf([c('b')])).toHaveLength(1)
    // 別的範圍的 $a 不免
    expect(errorsOf([uses('ev_street', 'a')])).toHaveLength(1)
  })

  it('$faction、$client、$caller 這類觸發點的代號不在 $a～$d 的範圍，不查', () => {
    const e = ev('ev_x', {
      text: '$client 來了。',
      options: [opt('o1', '好。', { outcomes: { any: [{ kind: 'hostility', key: '$faction', amount: 1 }, flag('who_$client'), flag('by_$caller')] } })],
    })
    expect(errorsOf([e])).toEqual([])
    expect(warningsOf([e])).toEqual([])
  })

  it('不擋的通知（blocking: false）沒有登場角色，不查', () => {
    expect(errorsOf([ev('ev_note', { text: '$a 路過。', effects: [] }, { blocking: false })])).toEqual([])
  })
})

describe('戰敗事件（defeat_event）：照 cast 查；沒有別的機制供應 $d', () => {
  const df = (id: string, body: Fx, o: Fx = {}): Fx => ({ id, name: id, kind: 'generic', factions: [], fails_commission: false, ...body, ...o })
  const stage = (role: string): Fx => ({ options: [opt('o1', '接受。', { outcomes: { any: [flag(`saved_$${role}`)] } })] })
  const generic = (id: string, role: string, o: Fx = {}): Fx => df(id, { default: true, versions: { default: { text: '你醒來了。', stages: [stage(role)] } } }, o)

  it('轉換器補的 cast（{ role: d, known: { stage: familiar } }）：有人，不報', () => {
    expect(errorsOf([], [generic('df_x', 'd', { cast: [{ role: 'd', known: { stage: 'familiar' } }] })])).toEqual([])
  })

  it('用到 $d 而 cast 沒有 d：報錯，開頭是 defeat_event/<id>', () => {
    const p = errorsOf([], [generic('df_x', 'd')])
    expect(p).toHaveLength(1)
    expect(p[0]).toMatch(/^defeat_event\/df_x：/)
    expect(p[0]).toContain('$d')
  })

  it('舊寫法（版本直接寫 effects）也查；版本自己的 cast 補了就過', () => {
    const old = df('df_x', { default: true, versions: { default: { text: '醒來。', effects: [flag('saved_$d')] }, masc: { cast: cast('d') } } })
    const p = errorsOf([], [old])
    expect(p).toHaveLength(1)
    expect(p[0]).toContain('default 版')
  })

  it('戰敗事件 chain 到另一件戰敗事件：前一件的 cast 帶得到', () => {
    const first = df('df_first', { default: true, cast: cast('d'), versions: { default: { text: '一。', stages: [{ options: [chainTo('df_second')] }] } } })
    const second = df('df_second', { versions: { default: { text: '二。', stages: [stage('d')] } } })
    expect(errorsOf([], [first, second])).toEqual([])
    expect(errorsOf([], [{ ...first, cast: [] }, second])).toHaveLength(1)
  })
})

describe('玩家匯入的包：照既有的內容檢查處理（逐筆剔除，不另外擋）', () => {
  it('玩家的事件缺角色：只有那一件被剔除並寫出原因，同一包其他的事件照常套上；包整個載得進來', () => {
    const player = makePack('player', {
      event: [uses('ev_p_bad', 'a'), uses('ev_p_ok', 'a', { cast: cast('a') })],
    } as Record<string, unknown[]>, { id: 'player_roles' })
    const pv = previewWorld([player], { features: FEATURES, content: [METER_CONTENT, makePack('base', { event_scope: SCOPES } as Record<string, unknown[]>, { id: 'core' })] as never })
    const row = pv.report.packs.find((r) => r.id === 'player_roles')!
    expect(row.excluded.map((x) => x.id)).toEqual(['ev_p_bad'])
    expect(row.excluded[0]!.problems.join('')).toContain('$a')
    expect(row.status).toBe('partial')
  })

  it('玩家的事件只在文字裡用到：照常套上，只多一句警告', () => {
    const player = makePack('player', { event: [ev('ev_p_text', { text: '$a 來了。', options: [opt('o1', '好。')] })] } as Record<string, unknown[]>, { id: 'player_text' })
    const pv = previewWorld([player], { features: FEATURES, content: [METER_CONTENT, makePack('base', { event_scope: SCOPES } as Record<string, unknown[]>, { id: 'core' })] as never })
    expect(pv.report.packs.find((r) => r.id === 'player_text')!.excluded).toEqual([])
    expect(pv.report.warnings.filter((w) => w.id === 'ev_p_text').map((w) => w.pack)).toEqual(['player_text'])
  })
})

describe('eventRoleCheck 的回傳', () => {
  it('回 errors 與 warnings（Feature.ready、Feature.warnings 各取一半）', () => {
    const g = makeGame({ features: FEATURES, content: [METER_CONTENT, pack([ev('ev_x', { text: '$a 路過。', options: [opt('o1', '好。')] })])] }).game
    const r = eventRoleCheck(g.k)
    expect(r.errors).toEqual([])
    expect(r.warnings).toHaveLength(1)
  })
})

// 0hx：玩家的包被剔除時，原因寫成玩家看得懂的話（事件名、版本、選項的字、成功或失敗、怎麼補）；資料路徑收在句尾的「【技術細節：…】」。
// 只改說明文字：查什麼、什麼算錯誤都和上面一樣（上面的測試一條沒改）。不變式3094。
describe('原因寫成白話（0hx）', () => {
  const named = (id: string, name: string, body: Fx, o: Fx = {}): Fx => ev(id, body, { name, ...o })
  const detailOf = (m: string): string => /【技術細節：([^】]*)】/.exec(m)?.[1] ?? ''
  const plainOf = (m: string): string => m.replace(/【技術細節：[^】]*】/, '')

  it('錯誤：寫出事件名、選項的字、成功或失敗的結果、缺哪個人、怎麼補；路徑只在技術細節裡', () => {
    const e = named('ev_rain', '雨夜來客', {
      text: '門外有人。',
      stages: [{ options: [opt('o1', '開門。'), opt('o2', '躲在門後面不出聲。', { check: ['brawl', 'body', 'easy'], outcomes: { success: [flag('seen_$a'), flag('met_$a')], fail: [] } })] }],
    })
    const [m] = errorsOf([e])
    expect(m).toMatch(/^event\/ev_rain：/)
    const plain = plainOf(m!)
    expect(plain).toContain('「雨夜來客」')
    expect(plain).toContain('選項「躲在門後面不出聲。」')
    expect(plain).toContain('成功時的效果')
    expect(plain).toContain('共 2 處')
    expect(plain).toContain('$a')
    expect(plain).toContain('補法')
    expect(plain).toContain("{ role: 'a'")
    // 資料路徑不出現在白話的部分，只在細節
    expect(plain).not.toMatch(/stages\[|options\[|outcomes\./)
    expect(detailOf(m!)).toContain('stages[0].options[1].outcomes.success[0]')
  })

  it('條件、場景對象、requires、不論成敗的效果、多段的第幾段，各有白話的位置', () => {
    const e = named('ev_x', '測試事件', {
      text: '開場。',
      stages: [
        { options: [opt('o1', '甲。', { need: { kind: 'flag', key: 'known_$b' } })] },
        { options: [opt('o2', '乙。', { adult_scene: { when: 'always', circles: [['$pc', '$c']] } }), useFx('a', 'o3')] },
      ],
    }, { requires: { kind: 'flag', key: 'near_$d' } })
    const p = errorsOf([e]).map(plainOf)
    expect(p, p.join('\n')).toHaveLength(4)
    expect(p.some((m) => m.includes('$b') && m.includes('第 1 段選項「甲。」的出現條件'))).toBe(true)
    expect(p.some((m) => m.includes('$c') && m.includes('第 2 段選項「乙。」的場景對象'))).toBe(true)
    expect(p.some((m) => m.includes('$a') && m.includes('第 2 段選項「照做。」選了之後的效果'))).toBe(true)
    expect(p.some((m) => m.includes('$d') && m.includes('事件出現的條件')), p.join('\n')).toBe(true)
  })

  it('分版本的事件寫「（X 版）」；chain 前一件寫出名字與 id；沒有名字的事件用 id', () => {
    const pre = named('ev_pre', '前一件', { text: '前。', options: [chainTo('ev_next')] })
    const next = ev('ev_next', { versions: { default: { text: '後。', options: [useFx('a')] } } }, { chain_only: true })
    const [m] = errorsOf([pre, next])
    const plain = plainOf(m!)
    expect(plain).toContain('ev_next（default 版）')
    expect(plain).toContain('「前一件」 ev_pre')
    expect(plain).toContain('chain 到它的事件')
  })

  it('警告也是白話：寫出位置、說明只是文字不擋載入、兩種補法', () => {
    const e = named('ev_x', '看著你的人', { text: '$a 看著你。', options: [opt('o1', '回看 $a。')] })
    const [w] = warningsOf([e])
    const plain = plainOf(w!)
    expect(plain).toContain('「看著你的人」')
    expect(plain).toContain('不擋載入')
    expect(plain).toContain('改成名字')
    expect(plain).not.toMatch(/stages\[|options\[/)
    expect(detailOf(w!)).toBe('text 等 2 處；角色 a')
  })

  it('玩家的包：被剔除那筆的原因就是這句白話（名字、位置、補法），其他筆照常', () => {
    const player = makePack('player', {
      event: [named('ev_p_bad', '玩家的事件', { text: '事情。', options: [useFx('a')] }), uses('ev_p_ok', 'a', { cast: cast('a') })],
    } as Record<string, unknown[]>, { id: 'player_plain' })
    const pv = previewWorld([player], { features: FEATURES, content: [METER_CONTENT, makePack('base', { event_scope: SCOPES } as Record<string, unknown[]>, { id: 'core' })] as never })
    const row = pv.report.packs.find((r) => r.id === 'player_plain')!
    expect(row.excluded.map((x) => x.id)).toEqual(['ev_p_bad'])
    const reason = row.excluded[0]!.problems.join('')
    expect(plainOf(reason)).toContain('「玩家的事件」')
    expect(plainOf(reason)).toContain('補法')
    expect(plainOf(reason)).not.toMatch(/options\[/)
  })
})
