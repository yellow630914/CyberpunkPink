// 白箱第 4 批（W4-1～W4-4）：core/battle 的資料格式（battle_mode、damage_type、battle_status 的 validate 沒走到的分支）與 sitOut 只在開場用的擋法。
// 不變式：見 dev/work/whitebox-4.md（4060～4099）。
// 範圍：dev/work/whitebox-plan.md 第 4 批；起點 dev/reports/whitebox/coverage-0.md。
// 規格：COMBAT_SYSTEM 8.3～8.5；DATA 第 11 節（battle_mode、damage_type、battle_status）；dev/adr/0028 第一節（開戰時留在場外）；
//       M7-DD1（豁免、層數、相反）、M7-DD2（觸發）、M7-DD3（生命傷害百分比的夾值）、M7-DD7（護衛、嘲諷、潛行、breaks_on）、0km-W1（no_tags、mod_tags）。

import { describe, expect, it } from 'vitest'
import { createKernel } from '../../src'
import type { Arena } from '../helpers/battle'
import { arena } from '../helpers/battle'

type Rec = Record<string, unknown>
const k = createKernel([])
const v = (kind: string, e: Rec): string => k.content.validate(kind, [e]).join('\n')

const MODE: Rec = {
  id: 'wb4_mode', name: '白箱戰場', layer: 'meat', tracks: ['hp'], overload: 'lose_turn', afterglow: { roll: 1, load_dealt_pct: 10 },
  cover_names: ['暴露', '半掩體', '掩體'], cover_word: '掩體',
}
const STATUS: Rec = { id: 'wb4_st', name: '白箱狀態', desc: '白箱用的狀態。', until: 'battle_end', kind: 'debuff' }
const DTYPE: Rec = { id: 'physical', name: '物理', track: 'hp', armor: 1 }

// ===================================================================================================================

describe('不變式 4060 battle_mode 的格式（COMBAT_SYSTEM 8.5；DATA 第 11 節；M7-DD3）', () => {
  it('合格的那一筆沒有問題', () => {
    expect(v('battle_mode', MODE)).toBe('')
  })

  it.each([
    [{ name: '' }, /要有 name/],
    [{ layer: 'dream' }, /layer 只能是 meat、net/],
    [{ tracks: [] }, /tracks 要是 hp、load 的陣列（至少一條）/],
    [{ tracks: ['mana'] }, /tracks 要是 hp、load 的陣列/],
    [{ overload: 'boom' }, /overload 只能是 lose_turn、flash/],
    [{ overload: 'flash' }, /overload 是 flash 時要寫 flash_pool/],
    [{ afterglow: { roll: 1 } }, /afterglow 要有 roll 與 load_dealt_pct/],
    [{ cover_names: ['a', 'b'] }, /cover_names 要是三個名字/],
    [{ cover_word: '' }, /要有 cover_word/],
    [{ numbers: 3 }, /numbers 要是一個物件/],
    [{ numbers: { nope: 1 } }, /numbers\.nope：沒有這個數字/],
    [{ numbers: { hpPct: { min: 10, max: 50 } } }, /numbers\.hpPct 要是 \{ min, max \}/],
    [{ numbers: { hpPct: { min: -101, max: 50 } } }, /numbers\.hpPct/],
    [{ numbers: { hpPct: { min: -10, max: -1 } } }, /numbers\.hpPct/],
    [{ attr_as: 'body' }, /attr_as 要是 \{ 屬性: 屬性 \}/],
    [{ attr_as: { luck: 'resolve' } }, /attr_as\.luck：不是屬性的 id/],
    [{ attr_as: { body: 'luck' } }, /attr_as\.body：要代替的屬性要是/],
    [{ guard_stat: '' }, /guard_stat 要是衍生數值的 id/],
    [{ decay_stat: 3 }, /decay_stat 要是衍生數值的 id/],
    [{ narrow: 'yes' }, /narrow 要是 true 或 false/],
    [{ leave: 'x' }, /leave 要是 \{ out, outcome \}/],
    [{ leave: { out: 'down', outcome: 'jack_out' } }, /leave\.out 不能是 down 或 burnout/],
    [{ leave: { out: 'jacked', outcome: 'win' } }, /leave\.outcome 不能是 win、lose、surrender/],
  ])('%j', (patch, re) => {
    expect(v('battle_mode', { ...MODE, ...patch })).toMatch(re)
  })

  it('numbers.hpPct 合格的邊界（min −100、max 0）沒有問題；attr_as 合格的代替沒有問題', () => {
    expect(v('battle_mode', { ...MODE, numbers: { hpPct: { min: -100, max: 0 } } })).toBe('')
    expect(v('battle_mode', { ...MODE, attr_as: { body: 'resolve' }, narrow: true, leave: { out: 'jacked', outcome: 'jack_out' } })).toBe('')
  })
})

// ===================================================================================================================

describe('不變式 4061 damage_type 的格式（COMBAT_SYSTEM 8.3；DATA 第 11 節）', () => {
  it.each([
    [{ id: 'plasma' }, /id 只能是/],
    [{ name: '' }, /要有 name/],
    [{ track: 'mana' }, /track 只能是 hp、load/],
    [{ armor: 1.5 }, /armor 要是 0～1/],
    [{ armor: -0.1 }, /armor 要是 0～1/],
    [{ vs: { boss: 'x' } }, /vs 要是「標籤 → 倍率」/],
    [{ on_hit: [{ status: 'x', turns: 0 }] }, /on_hit/],
    [{ sink: 1.5 }, /sink 要是整數/],
    [{ dice: 0.5 }, /dice 要是整數/],
  ])('%j', (patch, re) => {
    expect(v('damage_type', { ...DTYPE, ...patch })).toMatch(re)
  })

  it('合格的那一筆沒有問題（sink、dice 可以是負的整數）', () => {
    expect(v('damage_type', { ...DTYPE, vs: { boss: 0.5 }, sink: -1, dice: -1 })).toBe('')
  })
})

// ===================================================================================================================

describe('不變式 4062 battle_status 的格式（M7-DD1、DD2、DD7；0km-W1）', () => {
  it('合格的那一筆沒有問題', () => {
    expect(v('battle_status', STATUS)).toBe('')
  })

  it.each([
    [{ id: 'guard' }, /id 不能是 guard、taunt、stealth/],
    [{ mods: 3 }, /mods 要是一個物件/],
    [{ mods: { luck: 1 } }, /mods\.luck：只能是/],
    [{ mods: { hit: 0 } }, /mods\.hit 要是不為 0 的數字/],
    [{ turn_start: { mana: 1 } }, /turn_start/],
    [{ turns: 0 }, /turns 要是 1 以上的整數/],
    [{ kind: 'meh' }, /kind 只能是/],
    [{ no_move: 'yes' }, /no_move 要是布林值/],
    [{ no_regen: 'ram' }, /no_regen 要是池的 id 的陣列/],
    [{ stacks_max: 0 }, /stacks_max 要是 1～9 的整數/],
    [{ per_stack: 1 }, /per_stack 要是布林值/],
    [{ on_max: 3, stacks_max: 3 }, /on_max 要是狀態的 id/],
    [{ on_max: 'wb4_st', stacks_max: 3 }, /on_max 不能是自己/],
    [{ on_max: 'other' }, /on_max 要和 stacks_max 2 以上一起寫/],
    [{ on_end: [] }, /on_end 要是效果的陣列/],
    [{ on_attacked: [{ who: 'self' }] }, /on_attacked 要是效果的陣列/],
    [{ charges: 10, on_attacked: [{ op: 'heal', amount: 1 }] }, /charges 要是 1～9 的整數/],
    [{ charges: 2 }, /charges 要和 on_turn_start、on_attacked、on_hit_taken、on_missed、guard 其中一個一起寫/],
    [{ taunt: 'yes' }, /taunt 要是布林值/],
    [{ hijack: 1 }, /hijack 要是布林值/],
    [{ breaks_on: 'attack' }, /breaks_on 要是字的陣列/],
    [{ breaks_on: ['attack', 'attack'] }, /breaks_on 有重複的字/],
    [{ no_tags: [] }, /no_tags 要是行動標籤的陣列/],
    [{ no_tags: ['a', 'a'] }, /no_tags 有重複的字/],
    [{ cannot_target_source: 'yes' }, /cannot_target_source 要是布林值/],
    [{ mod_tags: 3 }, /mod_tags 要是「修正的種類 → 標籤的陣列」/],
    [{ mod_tags: { hit: ['type:pleasure'] } }, /mod_tags\.hit：mods 裡沒有這一種/],
    [{ mods: { hit: 1 }, mod_tags: { hit: [] } }, /mod_tags\.hit 要是標籤的陣列/],
    [{ opposite: 3 }, /opposite 要是狀態的 id/],
    [{ opposite: 'wb4_st' }, /opposite 不能是自己/],
    [{ save: 'x' }, /save 要是 \{ attr, skill\?, dc, tags\? \}/],
    [{ save: { attr: 'luck', dc: 0, skill: '', tags: 'x', foo: 1 } }, /save\.foo：不認得的鍵[\s\S]*save\.attr 要是[\s\S]*save\.skill 要是基本功的 id[\s\S]*save\.dc 要是 1～40 的整數[\s\S]*save\.tags 要是標籤的陣列/],
    [{ tags: 'x' }, /tags 要是記號的陣列/],
    [{ tags: ['Bad'] }, /tags：「Bad」要是小寫英文開頭的字/],
    [{ tags: ['debuff'] }, /tags：「debuff」是狀態的種類，不能當記號/],
    [{ tags: ['mark', 'mark'] }, /tags 有重複的字/],
  ])('%j', (patch, re) => {
    expect(v('battle_status', { ...STATUS, ...patch })).toMatch(re)
  })

  it('合格的組合沒有問題：疊滿換成別的、充能跟著護衛、mod_tags 限定 mods 寫了的、豁免', () => {
    expect(v('battle_status', {
      ...STATUS, stacks_max: 3, on_max: 'other', charges: 2, guard: true, mods: { hit: -1 }, mod_tags: { hit: ['type:pleasure'] },
      save: { attr: 'resolve', dc: 12, tags: ['mind'] }, tags: ['mark_a'], breaks_on: ['attack'], no_tags: ['group:x'], opposite: 'other',
    })).toBe('')
  })
})

// ===================================================================================================================

describe('不變式 4063 sitOut 只能在開場用（dev/adr/0028 第一節）', () => {
  it('不在 battle.start 裡呼叫：丟錯「sitOut 只能在開場的時候用」，單位不動', () => {
    const a: Arena = arena()
    const run = a.run()
    const u = a.ally(1)
    const slot = u.slot
    expect(() => run.sitOut(u, '被叫走了。')).toThrow(/sitOut 只能在開場的時候用/)
    expect(u.out).toBeFalsy()
    expect(u.slot).toBe(slot)
  })
})
