// 驗收測試：dev/work/M7-skill-net-data.md（cpp-data）。八棵樹（槍手、掮客、改造師、潛網者、機師、名媛、主播、偶像）的內海欄、輿論欄與共鳴，
// 正式資料（engine/data/rules/abilities.json、paths.json）和測試夾具（tests/fixtures/skills，M3-skill-net-a/b、M5-skill-opinion-a/b 逐筆翻好的）是同一份。
// 規格：SKILL_TREES 八棵樹；dev/work/skill-gaps.md（D6 盤點；使用者 2026-12-05 對擋、代理、全城欠我三個技能的改設計）。
// 三個改設計的技能夾具（broker.ts）已經照新設計改過；內海的擋不破損、代理三選一、全城欠我的行為在 M3-skill-net-b.test.ts 打過一次，這裡證明正式資料和夾具一樣。
// M7-skill-keys（dev/work/M7-skill-keys.md）補了小鍵之後：原本被格式擋下的六筆（兩欄目標種類不同）與 B 類的幾筆寫上了，pending 清單同步縮短。

import { describe, expect, it } from 'vitest'
import abilitiesJson from '../../data/rules/abilities.json'
import pathsJson from '../../data/rules/paths.json'
import { NET_TREES, NET_TREES_B, OPINION_TREES_A, OPINION_TREES_B } from '../fixtures/skills'
import type { Tree } from '../fixtures/skills'

type Rec = Record<string, unknown>
const ABILITIES = abilitiesJson as unknown as Rec[]
const PATHS = pathsJson as unknown as Array<Rec & { id: string; resonance: Rec[] }>
const byId = new Map(ABILITIES.map((a) => [a.id as string, a]))
const isPending = (v: unknown): boolean => typeof v === 'object' && v !== null && (v as Rec).pending === true
const get = (id: string): Rec => byId.get(id)!

/** 八棵樹：內海欄的夾具（NET_TREES、NET_TREES_B）與輿論欄疊上去的夾具（OPINION_TREES_A、OPINION_TREES_B；沒有輿論欄的樹沒有）。 */
const NET: Record<string, Tree> = { ...NET_TREES, ...NET_TREES_B }
const OPINION: Record<string, Tree> = { ...OPINION_TREES_A, ...OPINION_TREES_B }
const TREES = ['gunner', 'fixer', 'medic', 'netrunner', 'pilot', 'socialite', 'streamer', 'idol']

// 內海欄保留 pending 的（夾具 status 是 none 或 wait：差機制）。每一筆的原因在 dev/work/M7-skill-keys.md 的「保留 pending 的」與 dev/work/skill-gaps.md 的 C。
// 0km-W15：合唱（on_link_hit）與共鳴機師（hull_share）寫上了，不再是 pending。
// 0km-AP：偽裝（第一回合第一次攻擊命中 +2）、千面（眾生相；第一回合讓一個有橋的敵人失去回合）照近似寫上了；只剩聚光等導流器。
const NET_PENDING: string[] = []
// 0kq-XB：聚光的內海欄 pending 標記清掉了（導流階由頻道功能提供，不是這一欄的行動）；欄只剩說明文字，沒有任何效果
const NET_TEXT_ONLY = ['sk_streamer_spotlight']
// DATA-3（M7-skill-mech-a 第 6 節）寫上的：還不准睡、主刀（改造師）、傀儡、看錯人囉（潛網者）、我很清醒（名媛）；原本是 pending
const MECH_A_WRITTEN = ['sk_medic_not_sleep_yet', 'sk_medic_chief_surgeon', 'sk_netrunner_puppet', 'sk_netrunner_wrong_person', 'sk_socialite_sober']
// 以前被引擎的格式（kinds.ts：兩欄都是主動行動時目標的種類要一樣）擋下的六筆：M7-skill-keys K1 放寬之後照夾具寫上，兩欄的目標種類不同
const ONCE_BLOCKED = ['sk_gunner_watch_me', 'sk_gunner_covering_retreat', 'sk_pilot_ram_in', 'sk_pilot_swarm', 'sk_socialite_city_fall', 'sk_socialite_curtain_call']
// M7-skill-keys 補了小鍵之後寫上的（B 類）：黑市門路（cash_pct、alter 進陣列）、拉回來（net.unpin）、極限超頻（ram_regen 的 buff）
const KEYS_WRITTEN = ['sk_fixer_black_market', 'sk_medic_pull_back', 'sk_medic_extreme_overclock']
// 0kq-XB（使用者 2026-12-18）：單純刪效果的改補現有能實現的替代效果，內海欄比夾具多這幾筆（夾具是更早的手工翻譯，不改）：
// 頂替＝追蹤度 −10 之外，到戰鬥結束每回合追蹤度再少 1（buff trace_round −1）；說服蕾絲＝成功時追蹤度 −5（兩個分支各一筆 net.trace）
const withSkillTag = (list: Rec[]): Rec[] => list.map((e) => (e.op === 'check' ? { ...e, tags: [...(e.tags as string[]), e.skill] } : e))
const NET_EXTENDED: Record<string, (net: Rec) => Rec> = {
  sk_socialite_stand_in_for: (net) => ({ ...net, do: [...(net.do as Rec[]), { op: 'buff', who: 'self', id: 'stand_in_admin', name: '管理員的身分', turns: 1, until: 'battle_end', mods: [{ kind: 'trace_round', value: -1 }] }] }),
  // 檢定多帶基本功的標籤（v0.1.9-hotfix I2：名媛 1 階共鳴、演技派、入骨寫了加值卻加不到），安撫與入骨同
  sk_socialite_persuade_lace: (net) => ({ ...net, choose: (net.choose as Rec[]).map((c) => ({ ...c, do: [...withSkillTag(c.do as Rec[]), { op: 'net.trace', amount: -5, if: 'ok' }] })) }),
  sk_idol_soothe: (net) => ({ ...net, do: withSkillTag(net.do as Rec[]) }),
  sk_socialite_deep_in_role: (net) => ({ ...net, mods: (net.mods as Rec[]).map((m) => ({ ...m, tags_any: ['perform', 'negotiate', 'seduce', 'tease'] })) }),
}
// 共鳴（v0.1.9-hotfix I2）：說明寫「某某檢定 +2」的三格，戰鬥外的檢定補 out_mods；名媛的戰鬥修正多認表演與誘惑；戰鬥裡沒有醫療檢定，改造師只留戰鬥外的
const RESONANCE_EXTENDED: Record<string, Rec> = {
  'medic 3': { out_mods: [{ skill: 'medicine', value: 2 }] },
  'netrunner 1': { mods: [{ kind: 'save', value: 2, tags_any: ['admin', 'hack'] }], out_mods: [{ skill: 'interface', value: 2 }] },
  'socialite 1': { mods: [{ kind: 'save', value: 2, tags_any: ['tease', 'seduce', 'perform'] }], out_mods: [{ skill: 'seduce', value: 2 }, { skill: 'perform', value: 2 }] },
}
const OPINION_PENDING: string[] = []   // 0km-CV：讀人寫上了（輿論戰第一回合多 1 個編輯點，寫在技能的 stats），不再是 pending
// 現實欄的 pending：名媛兩筆（M1b 測試標的寫不出來）。潛網者的 24 筆現實欄由 M7-skill-netrunner-meat 翻完（dev/work/M7-skill-netrunner-meat.md），
// 那一批沒有保留 pending 的（寫了可用的部分、缺的部分列在 tests/features/M7-skill-netrunner-meat.test.ts 的 APPROX）；以後有退回 pending 的把 id 寫在這裡。
const MEAT_PENDING_OUTSIDE_NETRUNNER: string[] = []   // 0km-CV：讀人寫上了
const MEAT_PENDING_NETRUNNER: string[] = []

describe('M7-skill-net-data：八棵樹各 27 筆，結構欄位（階、層、前置、容量、格數）和夾具一致', () => {
  it('216 筆、八條路數、每條 5 個共鳴', () => {
    expect(ABILITIES).toHaveLength(216)
    expect(PATHS.map((p) => p.id)).toEqual(TREES)
    for (const p of PATHS) expect(p.resonance.map((r) => r.tier), p.id).toEqual([1, 2, 3, 4, 5])
    expect(new Set(ABILITIES.map((a) => a.id)).size).toBe(216)
  })

  for (const t of TREES) {
    it(`${t}：id 與結構欄位照夾具`, () => {
      const fx = NET[t]!
      const formal = ABILITIES.filter((a) => a.path === t)
      expect(formal.map((a) => a.id)).toEqual(fx.abilities.map((a) => a.id))
      for (const f of fx.abilities) {
        const a = get(f.id as string)
        for (const key of ['name', 'tier', 'layer', 'after', 'kind', 'cap', 'xp', 'cells'] as const) expect(a[key], `${String(f.id)}.${key}`).toEqual(f[key])
      }
    })
  }
})

describe('M7-skill-net-data：內海欄是夾具的同一份', () => {
  for (const t of TREES) {
    it(`${t}：夾具翻好的內海欄一字不差（含 use.net）；沒翻好的是 pending；內海是「—」的是 null`, () => {
      for (const f of NET[t]!.abilities) {
        const id = f.id as string
        const a = get(id)
        if (NET_PENDING.includes(id)) {
          expect(isPending(a.net), id).toBe(true)
          // 保留 pending 的：夾具寫過的 use.net 也不搬（沒有行動，用不到）
          expect((a.use as Rec | undefined)?.net, id).toBeUndefined()
          continue
        }
        if (NET_TEXT_ONLY.includes(id)) {
          expect(Object.keys(a.net as Rec), id).toEqual(['text'])   // 只剩一段說明文字（夾具寫的是 pending 的占位）
          expect((a.use as Rec | undefined)?.net, id).toBeUndefined()
          continue
        }
        if (NET_EXTENDED[id]) {
          expect(a.net, id).toEqual(NET_EXTENDED[id]!(structuredClone(f.net) as Rec))
        } else expect(a.net, id).toEqual(f.net)
        const fu = (f.use as Rec | undefined)?.net
        if (fu !== undefined) expect((a.use as Rec).net, `${id} use.net`).toEqual(fu)
      }
    })
  }

  it('保留 pending 的內海欄：沒有了（0kq-XB 清掉聚光最後一筆）；聚光的內海欄只剩一段說明文字', () => {
    const now = ABILITIES.filter((a) => isPending(a.net)).map((a) => a.id)
    expect(now).toEqual([])
    for (const id of NET_TEXT_ONLY) {
      const net = get(id).net as Rec
      expect(Object.keys(net), id).toEqual(['text'])
      expect(String(net.text).length, id).toBeGreaterThan(6)
    }
  })

  it('以前被格式擋下的六筆（M7-skill-keys K1）：寫上了，現實與內海兩欄的目標種類不同；use 照戰場分（內海每場 1 次的寫在 use.net）', () => {
    const kind = (m: Rec | null): string => (m && 'tease' in m ? 'enemy' : String((m as Rec | null)?.target ?? 'none'))
    for (const id of ONCE_BLOCKED) {
      const a = get(id)
      expect(isPending(a.net), id).toBe(false)
      expect(kind(a.meat as Rec), id).not.toBe(kind(a.net as Rec))
      expect((a.use as Rec).net, id).toBeDefined()
      expect((a.use as Rec).meat, id).toBeDefined()
    }
    for (const id of KEYS_WRITTEN) expect(isPending(get(id).net), id).toBe(false)
    for (const id of MECH_A_WRITTEN) expect(isPending(get(id).net), id).toBe(false)
  })
})

describe('M7-skill-net-data：輿論欄是夾具的同一份', () => {
  for (const t of ['fixer', 'socialite', 'streamer', 'idol']) {
    it(`${t}：輿論欄與 use.opinion、daily 照夾具；寫不出來的是 pending`, () => {
      for (const f of OPINION[t]!.abilities) {
        const id = f.id as string
        const a = get(id)
        if (OPINION_PENDING.includes(id)) {
          expect(isPending(a.opinion), id).toBe(true)
          continue
        }
        // 夾具把「—（預備…）」那種 none 的輿論欄寫成 pending；正式資料這一欄本來就是 null（預備的效果在 prep 裡），不搬
        if (isPending(f.opinion)) {
          expect(a.opinion, id).toBeNull()
          continue
        }
        expect(a.opinion, id).toEqual(f.opinion)
        const fu = (f.use as Rec | undefined)?.opinion
        if (fu !== undefined) expect((a.use as Rec).opinion, `${id} use.opinion`).toEqual(fu)
        if (f.daily !== undefined) expect(a.daily, `${id} daily`).toEqual(f.daily)
      }
    })
  }

  it('沒有輿論戰的樹（槍手、改造師、潛網者、機師）輿論欄是 null；沒有保留 pending 的輿論欄（0km-CV：讀人寫上了）', () => {
    for (const a of ABILITIES) if (['gunner', 'medic', 'netrunner', 'pilot'].includes(a.path as string)) expect(a.opinion, a.id as string).toBeNull()
    expect(ABILITIES.filter((a) => isPending(a.opinion)).map((a) => a.id)).toEqual(OPINION_PENDING)
  })

  it('現實欄的 pending：沒有（0km-AP：好演員寫上了；0km-CV：讀人寫上了）；潛網者的現實欄（M7-skill-netrunner-meat）已經翻完，清單釘死（沒有保留的），不再是 pending', () => {
    const now = ABILITIES.filter((a) => isPending(a.meat)).map((a) => a.id as string)
    expect(now.filter((id) => !id.startsWith('sk_netrunner_'))).toEqual(MEAT_PENDING_OUTSIDE_NETRUNNER)
    expect(now.filter((id) => id.startsWith('sk_netrunner_'))).toEqual(MEAT_PENDING_NETRUNNER)
    // 翻完的那 24 筆（現實欄是 null 的我不在家喔、後門、深潛不算）
    const translated = ABILITIES.filter((a) => a.path === 'netrunner' && a.meat !== null && !isPending(a.meat))
    expect(translated).toHaveLength(24)
  })
})

describe('M7-skill-net-data：共鳴', () => {
  const res = (t: string, tier: number): Rec => PATHS.find((p) => p.id === t)!.resonance[tier - 1]!
  const fxRes = (t: string, tier: number): Rec => (NET[t]!.path.resonance as Rec[])[tier - 1]!

  it('槍手 3、4：照夾具寫上（命中 +1 對暴露的敵人；站在掩體時迴避 +1）；不再有 pending', () => {
    expect(res('gunner', 3).effect).toEqual(fxRes('gunner', 3).effect)
    expect(res('gunner', 4).effect).toEqual(fxRes('gunner', 4).effect)
    expect(res('gunner', 3).effect).toEqual({ mods: [{ kind: 'hit', value: 1, when: { other_exposed: true } }] })
    expect(res('gunner', 4).effect).toEqual({ mods: [{ kind: 'evade', value: 1, when: { in_cover: true } }] })
  })

  it('掮客 2：tags_any 含 remote_call（內海的遠端叫人吃得到共鳴）；掮客 4 寫在 opinion.mods、沒有 effect；掮客 1、5 寫成衍生數值（M7-skill-keys K4、K5），和夾具一樣', () => {
    expect(res('fixer', 2).effect).toEqual({ mods: [{ kind: 'action_ap', value: -1, tags_any: ['sk_fixer_face.call', 'sk_fixer_face.remote_call'], per_fight: 1 }] })
    expect(res('fixer', 4).opinion).toEqual({ mods: [{ kind: 'open_hand', amount: 1 }] })
    expect(res('fixer', 4).effect).toBeUndefined()
    expect(res('fixer', 1).effect).toEqual({ stats: [{ stat: 'roster_cap', amount: 1 }] })
    expect(res('fixer', 5).effect).toEqual({ stats: [{ stat: 'aux_roll', amount: 2 }, { stat: 'away_roll', amount: 2 }] })
    for (const tier of [1, 2, 3, 5]) expect(res('fixer', tier).effect, `fixer ${tier}`).toEqual(fxRes('fixer', tier).effect)
  })

  it('其餘六棵樹的共鳴：效果、內海與輿論的欄照夾具（機師 3 是現實欄那一份：mech_hull_bonus；夾具的內海那份標「要機甲」）', () => {
    for (const t of ['medic', 'netrunner', 'socialite', 'streamer', 'idol']) {
      for (let tier = 1; tier <= 5; tier++) {
        const r = res(t, tier)
        const f = fxRes(t, tier)
        expect(r.effect, `${t} ${tier}.effect`).toEqual(RESONANCE_EXTENDED[`${t} ${tier}`] ?? f.effect)
        expect(r.net, `${t} ${tier}.net`).toEqual(f.net)
      }
    }
    expect(res('pilot', 3).effect).toEqual({ stats: [{ stat: 'mech_hull_bonus', amount: 5 }] })
    for (const t of ['socialite', 'streamer', 'idol']) {
      const op = (OPINION[t]!.path.resonance as Rec[])
      for (let tier = 1; tier <= 5; tier++) expect(res(t, tier).opinion, `${t} ${tier}.opinion`).toEqual(op[tier - 1]!.opinion)
    }
  })
})

describe('M7-skill-net-data：使用者 2026-12-05 改設計的三個技能（SKILL_TREES 掮客：擋、代理、全城欠我）', () => {
  it('擋：一名隊友要被破損時觸發，改成一般的命中（和現實欄同寫法）；1 個小人情、每場 2 次', () => {
    const a = get('sk_fixer_block')
    expect(a.net).toEqual({ trigger: { on: 'hit', who: 'ally', if: 'wound' }, react: { no_wound: true } })
    expect(a.meat).toEqual({ trigger: { on: 'hit', who: 'ally', if: 'wound' }, react: { no_wound: true } })
    expect((a.use as Rec).net).toEqual({ favor: 'small', per_fight: 2 })
  })

  it('代理：三選一（買情報、租守衛程式、回填 RAM），各寫各的價錢（×300、×400、×200；M7-skill-keys K2）；買情報攤開敵方狀態（reveal，K3）；沒有「買憑證」', () => {
    const a = get('sk_fixer_proxy')
    const net = a.net as { target: string; choose: Array<{ key: string; use: Rec; do: Rec[] }> }
    expect((a.use as Rec).net).toEqual({ ap: 1 })
    expect(net.target).toBe('ally')
    expect(net.choose.map((c) => c.key)).toEqual(['intel', 'guard', 'refill'])
    expect(net.choose.map((c) => c.use)).toEqual([{ cash: 'grade*300' }, { cash: 'grade*400' }, { cash: 'grade*200' }])
    expect(JSON.stringify(net)).not.toMatch(/憑證|gate|credential/)
    expect(net.choose[0]!.do).toEqual([{ op: 'reveal' }, expect.objectContaining({ op: 'buff', who: 'foes', mods: [{ kind: 'hit', value: -2 }] })])
  })

  it('全城欠我：開戰時用，敵方一名精英或兩名雜兵的蕾絲失去第一回合；追蹤度 −15', () => {
    const a = get('sk_fixer_city_owes_me')
    const net = a.net as { choose: Array<{ key: string }>; do: Rec[] }
    expect((a.use as Rec).net).toMatchObject({ first_round: true, favor: 'big', per_commission: 1 })
    expect(net.choose.map((c) => c.key)).toEqual(['elite', 'minions'])
    expect(JSON.stringify(net.choose)).toContain('lose_turn')
    expect(JSON.stringify(net.choose)).toContain('lace')
    expect(net.do).toEqual([{ op: 'net.trace', amount: -15 }])
  })
})
