// DATA-3（dev/work/M7-skill-mech-a.md 第 6 節）：八棵樹的技能從近似寫法改成 M7-skill-mech-a 的鍵。每個技能一條「寫了這個鍵」的斷言；
// 整份資料載得進引擎（含效果、欄位的檢查）由 M7-skill-net-data 與 tests/data 其他檔保證。

import { describe, expect, it } from 'vitest'
import abilitiesJson from '../../data/rules/abilities.json'
import statusesJson from '../../data/rules/battle_statuses.json'

type Rec = Record<string, any>
const BY = new Map((abilitiesJson as unknown as Rec[]).map((a) => [a.id as string, a]))
const net = (id: string): Rec => BY.get(id)!.net as Rec
const flat = (v: unknown): string => JSON.stringify(v)

describe('M7-skill-mech-a 第 6 節：內海欄的鍵', () => {
  it('破冰：attack.cover_mult 2（取代 cover_mult_min）', () => {
    const a = net('sk_netrunner_break_ice').do[0]
    expect(a.cover_mult).toBe(2)
    expect(a.cover_mult_min).toBeUndefined()
  })

  it('非請勿看：react.damage −4 加 react.on_miss（load 落在攻擊的人）', () => {
    const r = net('sk_netrunner_no_peeking').react
    expect(r.damage).toBe(-4)
    expect(r.on_miss).toEqual([{ op: 'load', who: 'attacker', amount: '1d6+mod:charm' }])
  })

  it('看錯人囉：給鏡像狀態（hit_adv_against −1、on_missed 反擊、until next_attacked）', () => {
    expect(net('sk_netrunner_wrong_person').do).toEqual([{ op: 'status', status: 'mirror' }])
    const st = (statusesJson as Rec[]).find((s) => s.id === 'mirror')!
    expect(st.mods.hit_adv_against).toBe(-1)
    expect(st.on_missed).toEqual([{ op: 'attack', who: 'attacker' }])
    expect(st.until).toBe('next_attacked')
  })

  it('傀儡：needs.status_kind mark；status.aim pick:to；傀儡狀態 hijack', () => {
    const n = net('sk_netrunner_puppet')
    expect(n.needs).toEqual({ status_kind: 'mark' })
    expect(n.do).toEqual([{ op: 'status', status: 'puppet', aim: 'pick:to' }])
    expect((statusesJson as Rec[]).find((s) => s.id === 'puppet')).toMatchObject({ hijack: true, until: 'next_attack' })
  })

  it('改寫地形：cover.also（拆牆、造牆）與 net.cut { rounds: 1 }（斷路）', () => {
    const c = net('sk_netrunner_rewrite_terrain').choose as Rec[]
    expect(c.map((x) => x.key)).toEqual(['breach', 'wall', 'cut'])
    expect(flat(c[0].do)).toContain('"also":"also_foe"')
    expect(flat(c[1].do)).toContain('"also":"also_ally"')
    expect(c[2].do.at(-1)).toEqual({ op: 'net.cut', rounds: 1 })
  })

  it('封鎖：net.cut { row, rounds: 1 } 加 cover { levels: −1, rounds: 1 } 對整排', () => {
    const d = net('sk_netrunner_lockdown').do as Rec[]
    expect(d).toContainEqual({ op: 'net.cut', who: 'foes', row: true, rounds: 1 })
    expect(d).toContainEqual({ op: 'cover', who: 'foes', levels: -1, rounds: 1 })
  })

  it('值機：修正 cover_taken_pct −50', () => {
    expect(net('sk_netrunner_watch_duty').mods).toContainEqual({ kind: 'cover_taken_pct', value: -50 })
  })

  it('灌頂：branch needs.overloaded round，else 是原本的攻擊', () => {
    const b = net('sk_netrunner_inject').do[1]
    expect(b).toMatchObject({ op: 'branch', needs: { overloaded: 'round' } })
    expect(b.else).toEqual([{ op: 'load', amount: '4d6' }])
  })

  it('黑冰：後面的效果寫 if overloaded', () => {
    const d = net('sk_netrunner_black_ice').do as Rec[]
    expect(d.every((x) => x.if === 'overloaded')).toBe(true)
    expect(d.map((x) => x.status)).toEqual(['lose_turn', 'flash'])
  })

  it('備份：net.untether { who: allies, pin: true }', () => {
    expect(net('sk_netrunner_backup').do).toContainEqual({ op: 'net.untether', who: 'allies', pin: true })
  })

  it('還不准睡：react.jack_out，另加 net.untether（MA5）', () => {
    const n = net('sk_medic_not_sleep_yet')
    expect(n.trigger).toEqual({ on: 'out_before', who: 'ally' })
    expect(n.react).toEqual({ jack_out: true })
    expect(n.do).toEqual([{ op: 'net.untether' }])
    expect(BY.get('sk_medic_not_sleep_yet')!.use.net).toEqual({ ap: 0, per_fight: 1 })
  })

  it('主刀：wound_grade −1，標籤 net_break，落在相鄰', () => {
    expect(net('sk_medic_chief_surgeon').mods).toEqual([{ kind: 'wound_grade', value: -1, tags: ['net_break'], who: 'adjacent' }])
  })

  it('縫合手：vent_dealt 限定手術刀', () => {
    expect(net('sk_medic_suture').mods).toEqual([{ kind: 'vent_dealt', value: 2, tags: ['sk_medic_scalpel'] }])
  })

  it('解鎖匠：hit 的 when 帶 other_tag lace:', () => {
    expect(net('sk_medic_locksmith').mods[0].when).toEqual({ first_round: true, wield: 'melee', other_tag: 'lace:' })
  })

  it('我很清醒：resist +1，tags_any persuade、pin', () => {
    expect(net('sk_socialite_sober').mods).toEqual([{ kind: 'resist', value: 1, tags_any: ['persuade', 'pin'] }])
  })

  it('媚態：dealt_bonus 1d6，標籤 pleasure', () => {
    expect(net('sk_socialite_charm_pose').mods).toEqual([{ kind: 'dealt_bonus', value: '1d6', tags: ['pleasure'] }])
  })

  it('繞指柔：turn_extra 加 dealt_bonus（少 1d6）帶 when.turn_use { group tease, min 2 }', () => {
    const m = net('sk_socialite_silk').mods as Rec[]
    expect(m[0]).toEqual({ kind: 'turn_extra', value: 1, tags: ['tease'] })
    expect(m[1]).toMatchObject({ kind: 'dealt_bonus', value: '1d6*-1', when: { turn_use: { group: 'tease', min: 2 } } })
  })

  it('護航編隊：stance_rounds 1', () => {
    expect(net('sk_pilot_escort').stance_rounds).toBe(1)
  })

  it('煙幕護航：cover { levels: 1, rounds: 2 }', () => {
    expect(net('sk_pilot_smoke_cover').do).toEqual([{ op: 'cover', levels: 1, rounds: 2 }])
  })

  it('安可：stance_picks.on；do_on 用 branch { once } 包 ap { over_cap, who pick }', () => {
    const n = net('sk_idol_encore')
    expect(n.stance_picks.on[0].key).toBe('mate')
    expect(n.do_on[0]).toMatchObject({ op: 'branch', once: 'encore', do: [{ op: 'ap', who: 'pick:mate', amount: 1, over_cap: true }] })
  })

  it('絕唱：stance_picks.off（required）；do_off 用 branch { once } 包 link.dump', () => {
    const n = net('sk_idol_swan_song')
    expect(n.stance_picks.off[0]).toMatchObject({ key: 'foe', required: true })
    expect(n.do_off[0]).toMatchObject({ op: 'branch', once: 'swan_song', do: [{ op: 'link.dump', who: 'pick:foe' }] })
  })

  it('我來擋！：反應 checked，trigger who linked、if pin，react.dc 5', () => {
    const n = net('sk_idol_ill_take_it')
    expect(n.trigger).toEqual({ on: 'checked', who: 'linked', if: 'pin' })
    expect(n.react).toEqual({ dc: 5 })
  })

  it('代理：買情報的 buff 帶 until next_attack 與 shared', () => {
    const intel = (net('sk_fixer_proxy').choose as Rec[]).find((c) => c.key === 'intel')!
    expect(intel.do[1]).toMatchObject({ op: 'buff', who: 'foes', until: 'next_attack', shared: true })
  })

  it('灌流：改打節點是 cover { levels: −2, rounds: 1 }（命中時）', () => {
    const node = (net('sk_streamer_flood').choose as Rec[]).find((c) => c.key === 'node')!
    expect(node.do).toContainEqual({ op: 'cover', levels: -2, rounds: 1, if: 'hit' })
  })
})
