// 驗收測試：dev/work/M7-post-media.md（cpp-feature）。素材的同意記號（取得時寫下、每一種來源怎麼記）與「擅自發布」（media 判定、經 media.spend 交出去、上架同一套）。
// 規格：dev/adr/0026 第六節；MEDIA 2.2、5.1、13.1 節；NPC_SYSTEM 7.3、10.4 節；不變式 1540～1545。
// 測試裝真的 media；其餘用最小的替身：鏡頭的被動數值（角色 ext 的 rec、arm、drec）、量表（親密度、忠誠）、條件 knows（旗標 known）、in_roster（旗標 roster）、at_home（旗標 at_home）。
// 人：npc_ann（沒寫願意上鏡）、npc_ray（願意上鏡）、npc_bob；隊友 bud（在隊伍裡）；npc_zed 不認識。

import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import type { Change, ContentPack, Feature, GameState, Kernel, ReportDraft } from '../../src'
import { attachActivityEnd, effectCtx, endActivity, meterOf, toMinutes } from '../../src'
import { convertDraft, cut, materialOf, mediaFeature, mediaRules, readMedia, spend, upload, uploadPreview } from '../../src/features/media'
import { ruleProblems } from '../../src/features/media/model'
import { makeActor, makeGame } from '../../src/testkit'

type Rec = Record<string, any>
type G = ReturnType<typeof makeGame>['game']

const SRC = join(fileURLToPath(new URL('.', import.meta.url)), '../../src/features')

const TOY: Feature = {
  id: 'consent_toy',
  install(k: Kernel) {
    for (const [stat, key] of [['rec_grade', 'rec'], ['arm_rec', 'arm'], ['drone_rec', 'drec']] as const) {
      k.stats.addStatProvider(stat, 'consent_toy', (state, actor) => {
        const v = state.actors[actor]?.ext[key]
        return typeof v === 'number' ? [{ label: '測試鏡頭', value: v, source: 'cyber' }] : []
      })
    }
    for (const kind of ['district', 'facility_type', 'block']) k.content.defineKind({ kind, owner: 'consent_toy', validate: () => [] })
    const def = (kind: string, name: string, extra: Rec = {}) => k.meters.define({ kind, owner: 'consent_toy', name, min: 0, max: 100, start: 0, keyed: 'npc', ...extra } as never)
    def('affinity', '親密度', { min: -100 })
    def('loyalty', '忠誠', { start: 30 })
    const list = (s: GameState, flag: string) => String(s.flags[flag] ?? '').split(',')
    k.conditions.register({ kind: 'knows', owner: 'consent_toy', validate: () => [], test: (c: Rec, ctx: Rec) => list(ctx.state, 'known').includes(c.npc) })
    k.conditions.register({ kind: 'in_roster', owner: 'consent_toy', validate: () => [], test: (c: Rec, ctx: Rec) => list(ctx.state, 'roster').includes(c.who) })
    k.conditions.register({ kind: 'at_home', owner: 'consent_toy', validate: () => [], test: (_c: Rec, ctx: Rec) => ctx.state.flags.at_home === true })
  },
}

const PACK: ContentPack = {
  id: 'consent_pack',
  content: {
    district: [{ id: 'd_a', name: '甲區' }],
    faction: [{ id: 'f_a', name: '星旗', short: '星旗', class: 'corp', grade: 3 }, { id: 'f_b', name: '蜂巢會', short: '蜂巢會', class: 'street', grade: 2 }],
    npc: [{ id: 'npc_ann', name: '安' }, { id: 'npc_ray', name: '雷', stream_ok: true }, { id: 'npc_bob', name: '波' }, { id: 'npc_zed', name: '澤' }],
  },
}

function make(o: { roster?: string[]; patch?: Partial<GameState> } = {}): G {
  return makeGame({
    features: [mediaFeature, TOY], content: [PACK], seed: 5, pc: { ext: { rec: 3 } },
    actors: [makeActor({ id: 'bud', name: '夥伴', role: 'companion' })],
    patch: { flags: { known: 'npc_ann,npc_ray,npc_bob,bud', at_home: true, ...(o.roster ? { roster: o.roster.join(',') } : {}) }, ...o.patch } as Partial<GameState>,
  }).game
}

const sys = (changes: Change[], action = 'test.give', extra: Partial<ReportDraft> = {}): ReportDraft => ({ kind: 'system', action, location: {}, party: [], timeline: [], changes, outcome: { result: 'ok', summary: '測試。' }, ...extra })
const give = (g: G, changes: Change[]) => g.commit(sys(changes))
const media = (g: G) => readMedia(g.state)
const recs = (g: G) => Object.values(media(g).records)
const aff = (g: G, who: string) => meterOf(g.k, g.state, 'affinity', who)
const loyal = (g: G, who: string) => meterOf(g.k, g.state, 'loyalty', who)
const setAff = (g: G, who: string, v: number) => give(g, [{ op: 'meter', kind: 'affinity', key: who, set: v }])

/** 請 media 直接記一則（掛點 media.record；hint 帶 pov 與 by 是直接指定的那一個鏡頭）。 */
function record(g: G, hint: Rec): Rec {
  const out = g.k.hooks.run('media.record' as never, { state: g.state, source: { kind: 'live', ref: 'lv1' }, label: '一段畫面', hint } as never).flatMap((r) => r.result as Change[])
  expect(out).toHaveLength(1)
  return (out[0] as Rec).record
}
const PEOPLE = { involves: { people: ['npc_ann', 'bud', 'pc'] } }

const footageInit = (g: G, o: Rec = {}) => ({
  title: '一段畫面', text: '', type: 'intimate', quality: 3, authentic: 'real', exclusive: true, involves: { factions: [], people: [] }, uses: 3,
  made_at: toMinutes(g.state.time), origin: 'own', celebrity: false, self: false, adult: false, ...o,
})
function addFootage(g: G, o: Rec = {}): string {
  give(g, [{ op: 'media.make', footage: footageInit(g, o) } as never])
  return `ft${media(g).seq}`
}
const ALL3 = { involves: { factions: [], people: ['npc_ann', 'npc_ray', 'npc_bob', 'npc_zed'] }, unconsented: ['npc_ann', 'npc_ray', 'npc_bob', 'npc_zed'] }

// ===================================================================================================================
describe('取得時記下誰沒有同意：每一種鏡頭（1540、1541）', () => {
  it('藏著的鏡頭（主角的 POV、跟拍、固定機位、監視器、別人的 POV）：隊伍以外的人沒有同意；主角與隊友不記', () => {
    const g = make()
    for (const pov of [{ kind: 'self_pov', who: 'pc' }, { kind: 'follow' }, { kind: 'fixed' }, { kind: 'cctv' }, { kind: 'other_pov', who: 'npc_bob' }]) {
      expect(record(g, { ...PEOPLE, pov, by: 'pc', grade: 2 }).unconsented).toEqual(['npc_ann'])
    }
  })

  it('看得到的鏡頭（隨身鏡頭、空拍）：知道在錄，都算同意', () => {
    const g = make()
    expect(record(g, { ...PEOPLE, pov: { kind: 'worn', who: 'pc' }, by: 'pc', grade: 2 }).unconsented).toEqual([])
    expect(record(g, { ...PEOPLE, pov: { kind: 'drone' }, by: 'bud', grade: 2 }).unconsented).toEqual([])
  })

  it('資料寫明的 consent 蓋過鏡頭：aware 都算同意、covert 都不算（隊友照樣算同意）', () => {
    const g = make()
    expect(record(g, { ...PEOPLE, consent: 'aware', pov: { kind: 'self_pov', who: 'pc' }, by: 'pc', grade: 2 }).unconsented).toEqual([])
    expect(record(g, { ...PEOPLE, consent: 'covert', pov: { kind: 'worn', who: 'pc' }, by: 'pc', grade: 2 }).unconsented).toEqual(['npc_ann'])
  })

  it('場景結束記的那一則：對象不在隊伍裡、鏡頭是主角的錄影義體 → 沒有同意；對象是隊友 → 同意', () => {
    const g = make()
    const end = (who: string) => {
      const e = endActivity(g.k, { state: g.state, kind: 'scene', id: `sc_${who}`, origin: { by: 'test' }, outcome: 'done', result: { with: who } })
      g.commit(attachActivityEnd(sys([...e.changes], 'scene.end'), e))
      return recs(g).at(-1)!
    }
    expect(end('npc_ann').unconsented).toEqual(['npc_ann'])
    expect(end('bud').unconsented).toEqual([])
  })

  it('轉成素材時照抄；舊的紀錄沒有這一欄當空的', () => {
    const g = make()
    give(g, [{ op: 'media.add', record: { at: toMinutes(g.state.time), source: { kind: 'battle', ref: 'b1' }, label: '戰鬥', by: 'pc', grade: 3, type: 'battle', involves: { factions: [], people: ['npc_ann'] }, marks: [], exclusive: true, pov: { kind: 'self_pov', who: 'pc' }, event: 'battle:b1', unconsented: ['npc_ann'] } } as never])
    const a = recs(g).at(-1)!.id
    g.commit(convertDraft(g.k, g.state, a))
    expect(media(g).footage[media(g).records[a]!.made!]!.unconsented).toEqual(['npc_ann'])
    give(g, [{ op: 'media.add', record: { at: toMinutes(g.state.time), source: { kind: 'battle', ref: 'b2' }, label: '舊的', by: 'pc', grade: 3, type: 'battle', involves: { factions: [], people: ['npc_ann'] }, marks: [], exclusive: true, pov: { kind: 'self_pov', who: 'pc' }, event: 'battle:b2' } } as never])
    const b = recs(g).at(-1)!.id
    g.commit(convertDraft(g.k, g.state, b))
    expect(media(g).footage[media(g).records[b]!.made!]!.unconsented ?? []).toEqual([])
  })

  it('效果 footage：預設涉及的人都沒有同意；內建寫 consent: true 是都同意；AI 寫的 consent 被拿掉', () => {
    const g = make()
    const fx = (e: Rec, source: 'builtin' | 'ai') => g.commit(sys(g.k.effects.resolve([{ kind: 'footage', type: 'scandal', quality: 1, involves: { people: ['npc_ann'] }, ...e }], effectCtx(g.k, g.state, { source })).changes))
    fx({}, 'builtin')
    expect(Object.values(media(g).footage).at(-1)!.unconsented).toEqual(['npc_ann'])
    fx({ consent: true }, 'builtin')
    expect(Object.values(media(g).footage).at(-1)!.unconsented ?? []).toEqual([])
    fx({ consent: true }, 'ai')
    expect(Object.values(media(g).footage).at(-1)!.unconsented).toEqual(['npc_ann'])
    expect(g.k.effects.resolve([{ kind: 'footage', type: 'daily', consent: 'yes' }], effectCtx(g.k, g.state, { source: 'builtin' })).errors).not.toEqual([])
  })

  it('剪成片：取來源的聯集（只留片涉及的人）；Material 帶 unconsented 與 blame', () => {
    const g = make()
    const a = addFootage(g, { type: 'scandal', involves: { factions: ['f_a'], people: ['npc_ann'] }, unconsented: ['npc_ann'] })
    const b = addFootage(g, { type: 'scandal', involves: { factions: [], people: ['npc_bob', 'npc_ray'] }, unconsented: ['npc_bob'] })
    g.commit(cut(g.k, g.state, { parts: [a, b], angle: 'smear', blame: 'f_b' }))
    const c = Object.values(media(g).clips).at(-1)!
    expect([...(c.unconsented ?? [])].sort()).toEqual(['npc_ann', 'npc_bob'])
    const m = materialOf(g.k, g.state, c.id)!
    expect([...m.unconsented].sort()).toEqual(['npc_ann', 'npc_bob'])
    expect(m.blame).toBe('f_b')
    expect(materialOf(g.k, g.state, a)!.unconsented).toEqual(['npc_ann'])
  })
})

// ===================================================================================================================
describe('擅自發布的判定與扣分（1542、1543）', () => {
  it('規則表預設：60 以上原諒、親密度 −6、忠誠 −10、只看親密與醜聞類、發文、上架與節目算發布；格式不對的擋', () => {
    const g = make()
    expect(mediaRules(g.k).consent).toEqual({ min: 60, affinity: -6, loyalty: -10, types: ['intimate', 'scandal'], hows: ['post', 'upload', 'episode'] })
    expect(ruleProblems({ id: 'default', consent: { min: 101 } } as never)).not.toEqual([])
    expect(ruleProblems({ id: 'default', consent: { types: ['nope'] } } as never)).not.toEqual([])
    expect(ruleProblems({ id: 'default', consent: { affinity: 3 } } as never)).not.toEqual([])
    expect(ruleProblems({ id: 'default', consent: { hows: ['post', 'show'] } } as never)).toEqual([])
  })

  it('發文：沒同意而且不熟的扣（名冊上的再扣忠誠）；60 以上與願意上鏡的原諒；不認識的不算；變更併進回答', () => {
    const g = make({ roster: ['npc_ann'] })
    setAff(g, 'npc_ann', 20)
    setAff(g, 'npc_bob', 70)
    const ref = addFootage(g, ALL3)
    const sp = spend(g.k, g.state, { ref, how: 'post' }) as Rec
    expect(sp.consent).toEqual({
      charged: [{ who: 'npc_ann', name: '安', roster: true }],
      // 每一份清單照 unconsented 的順序
      forgiven: [{ who: 'npc_ray', name: '雷', why: 'willing' }, { who: 'npc_bob', name: '波', why: 'affinity' }],
      done: [],
    })
    expect(sp.changes).toContainEqual({ op: 'media.charge', refs: [ref], who: 'npc_ann' })
    g.commit(sys(sp.changes, 'social.post'))
    expect(aff(g, 'npc_ann')).toBe(14)
    expect(loyal(g, 'npc_ann')).toBe(20)
    expect(aff(g, 'npc_bob')).toBe(70)
    expect(media(g).footage[ref]!.charged).toEqual(['npc_ann'])
  })

  it('同一件料、同一個人只扣一次：再發一次是 done；−6 不受發文的 −49 限制', () => {
    const g = make()
    setAff(g, 'npc_ann', -49)
    const ref = addFootage(g, { involves: { factions: [], people: ['npc_ann'] }, unconsented: ['npc_ann'] })
    g.commit(sys((spend(g.k, g.state, { ref, how: 'post' }) as Rec).changes, 'social.post'))
    expect(aff(g, 'npc_ann')).toBe(-55)
    const again = spend(g.k, g.state, { ref, how: 'post' }) as Rec
    expect(again.consent).toEqual({ charged: [], forgiven: [], done: [{ who: 'npc_ann', name: '安' }] })
    expect(JSON.stringify(again.changes)).not.toMatch(/affinity|media\.charge/)
  })

  it('不扣的情況：打碼、類型不是親密或醜聞、不是發布的用法（回答沒有 consent）、取得時同意了', () => {
    const g = make()
    const ref = addFootage(g, ALL3)
    expect((spend(g.k, g.state, { ref, how: 'post', blur: true }) as Rec).consent).toEqual({ charged: [], forgiven: [], done: [] })
    expect(JSON.stringify((spend(g.k, g.state, { ref, how: 'post', blur: true }) as Rec).changes)).not.toMatch(/affinity|loyalty|media\.charge/)
    const daily = addFootage(g, { ...ALL3, type: 'daily' })
    expect((spend(g.k, g.state, { ref: daily, how: 'post' }) as Rec).consent.charged).toEqual([])
    expect((spend(g.k, g.state, { ref, how: 'sell', all: true }) as Rec).consent).toBeUndefined()
    const agreed = addFootage(g, { involves: ALL3.involves, unconsented: [] })
    expect((spend(g.k, g.state, { ref: agreed, how: 'post' }) as Rec).consent.charged).toEqual([])
  })

  it('掛點 media.spend 帶 blur 也一樣；沒有 blur 時照扣', () => {
    const g = make()
    const ref = addFootage(g, ALL3)
    const ask = (payload: Rec) => g.k.hooks.run('media.spend' as never, { state: g.state, ref, how: 'post', ...payload } as never)[0]!.result as Rec
    expect(ask({ blur: true }).consent.charged).toEqual([])
    expect(ask({}).consent.charged.map((r: Rec) => r.who)).toEqual(['npc_ann', 'npc_bob'])
  })

  it('片和來源算同一件料：發了片之後再發來源素材是 done；記號寫在片與還在的來源素材上', () => {
    const g = make()
    const a = addFootage(g, { involves: { factions: [], people: ['npc_ann'] }, unconsented: ['npc_ann'] })
    const b = addFootage(g, { involves: { factions: [], people: [] } })
    g.commit(cut(g.k, g.state, { parts: [a, b], angle: 'documentary' }))
    const c = Object.values(media(g).clips).at(-1)!.id
    const sp = spend(g.k, g.state, { ref: c, how: 'post' }) as Rec
    expect(sp.consent.charged.map((r: Rec) => r.who)).toEqual(['npc_ann'])
    expect(sp.changes).toContainEqual({ op: 'media.charge', refs: [c, a], who: 'npc_ann' })
    g.commit(sys(sp.changes, 'social.post'))
    expect(media(g).clips[c]!.charged).toEqual(['npc_ann'])
    expect(media(g).footage[a]!.charged).toEqual(['npc_ann'])
    expect((spend(g.k, g.state, { ref: a, how: 'post' }) as Rec).consent.done.map((r: Rec) => r.who)).toEqual(['npc_ann'])
  })

  it('上架用同一套（暫定）：預覽列同一份 consent；上架扣分；匿名也算', () => {
    const g = make()
    const ref = addFootage(g, { type: 'scandal', involves: { factions: [], people: ['npc_ann'] }, unconsented: ['npc_ann'] })
    const p = uploadPreview(g.k, g.state, { ref, anon: true }) as Rec
    expect(p.consent).toEqual({ charged: [{ who: 'npc_ann', name: '安', roster: false }], forgiven: [], done: [] })
    g.commit(upload(g.k, g.state, { ref, anon: true }))
    expect(aff(g, 'npc_ann')).toBe(-6)
    expect(media(g).footage[ref]!.charged).toEqual(['npc_ann'])
  })
})

// ===================================================================================================================
describe('直播、簾後館與願意上鏡（1544）', () => {
  it('收播請 media 記時帶 consent（偷播是 covert，其他 aware）；簾後館的內場帶 aware；直播的同意改用 willingOnCamera', () => {
    const settle = readFileSync(join(SRC, 'live/settle.ts'), 'utf8')
    expect(settle).toMatch(/consent/)
    expect(settle).toMatch(/'covert'/)
    expect(settle).toMatch(/'aware'/)
    expect(readFileSync(join(SRC, 'curtain/live.ts'), 'utf8')).toMatch(/consent:\s*'aware'/)
    expect(readFileSync(join(SRC, 'live/open.ts'), 'utf8')).toMatch(/willingOnCamera/)
  })
})
