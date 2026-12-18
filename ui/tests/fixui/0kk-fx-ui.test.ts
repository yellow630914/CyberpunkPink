// 工單 0kk：特效第二輪修正（測試 session 重驗報告「三、特效」）。不變式編號：3810～3814。
// 跑法：在 ui/ 跑 npx vitest run tests/fixui/0kk-fx-ui.test.ts
import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { FxBattleCue, FxCheckCue, FxMoneyCue, FxTransitionCue } from '@engine/src/shell/fx'
import { createFxPlayer } from '../../src/fx/player'
import type { Box, FxNames, Stage } from '../../src/fx/types'
import { unitSel } from '../../src/fx/types'

type Op = [name: string, ...args: unknown[]]
function fakeStage(boxes: Record<string, Box> = {}) {
  const ops: Op[] = []
  const rec = (name: string) => (...args: unknown[]): void => { ops.push([name, ...args]) }
  const stage: Stage = {
    find: (sel) => boxes[sel] ?? null, view: () => ({ x: 0, y: 0, w: 1000, h: 600 }), color: (t) => t, later: (_ms, fn) => { fn() },
    burst: rec('burst'), particle: rec('particle'), ring: rec('ring'), draw: rec('draw'), float: rec('float'), cap: rec('cap'), veil: rec('veil'),
    flash: rec('flash'), shake: rec('shake'), lunge: rec('lunge'), dodge: rec('dodge'), fade: rec('fade'), glow: rec('glow'), tint: rec('tint'),
    title: rec('title'), banner: rec('banner'), clear: rec('clear'), sweepText: rec('sweepText'), hold: rec('hold'), snapshot: rec('snapshot'),
  }
  return { stage, ops, of: (name: string): Op[] => ops.filter((o) => o[0] === name) }
}
const NAMES: FxNames = {
  block: () => undefined, district: () => undefined, quest: () => undefined, item: () => undefined, skill: () => undefined, perk: () => undefined,
  actor: (id) => ({ pc: '緋', p2: '小刀' } as Record<string, string>)[id],
}
const player = (st: Stage) => createFxPlayer({ stage: st, reduced: () => false, names: NAMES })
const base = { report: 'r1', beat: 0, slot: null, why: 't' }
const check = (act: FxCheckCue['act'], actor: string | null): FxCheckCue => ({ ...base, family: 'check', act, actor })
const CARD: Box = { x: 300, y: 100, w: 100, h: 120 }

describe('0kk 不變式 3810：多人檢定的大成功／大失敗標是誰、落在那個人身上', () => {
  it('有卡：字落在那張卡上（含敵人）', () => {
    const { stage, of } = fakeStage({ [unitSel('f1')]: CARD })
    player(stage).play([check('fumble', 'f1')])
    expect(of('cap')[0]![3]).toMatchObject({ at: CARD })
  })
  it('沒有卡但是隊伍的人：冒在中上方，字前面寫名字', () => {
    const { stage, of } = fakeStage()
    player(stage).play([check('fumble', 'pc'), check('critical', 'p2')])
    expect(of('cap').map((o) => o[1])).toEqual(['緋：大失敗', '小刀：大成功'])
  })
  it('沒有卡也查不到名字（不在畫面上的敵人）：不冒字也不畫', () => {
    const { stage, ops } = fakeStage()
    player(stage).play([check('fumble', 'en_1'), check('critical', 'en_1')])
    expect(ops).toEqual([])
  })
  it('沒有指定人（主角自己的一擲）：照舊冒在中上方、不加名字', () => {
    const { stage, of } = fakeStage()
    player(stage).play([check('critical', null)])
    expect(of('cap')[0]![1]).toBe('大成功')
  })
})

describe('0kk 不變式 3811：開戰的轉場排在這一批的最後，先出的檢定字被清掉', () => {
  it('同一批裡轉場在前、檢定在後：播的時候檢定先、sweepText 在檢定的字之後', () => {
    const { stage, ops } = fakeStage()
    const tr = { ...base, family: 'transition', act: 'battle', beat: -1 } as FxTransitionCue
    player(stage).play([tr, check('fumble', 'pc'), check('fumble', 'p2'), check('critical', 'pc')])
    const names = ops.map((o) => o[0])
    const sweep = names.indexOf('sweepText')
    expect(names.slice(0, sweep).filter((n) => n === 'cap')).toHaveLength(3)
    expect(names.slice(sweep).filter((n) => n === 'cap')).toHaveLength(1)
  })
})

describe('0kk 不變式 3812：過載的大字放卡片上半、小數字放下半', () => {
  it('cap 與 float 的落點不重疊', () => {
    const { stage, of } = fakeStage({ [unitSel('a1')]: CARD })
    player(stage).play([{ ...base, family: 'battle', elem: 'pleasure', act: 'shoot', result: 'overload', actor: 'f1', targets: ['a1'], beats: [0], amount: 19 } as FxBattleCue])
    const capAt = of('cap')[0]![3] as { at: Box }
    const floatAt = of('float')[0]![1] as Box
    expect(capAt.at.y + capAt.at.h).toBeLessThanOrEqual(floatAt.y)
    expect(capAt.at.y).toBe(CARD.y)
    expect(floatAt.y + floatAt.h).toBe(CARD.y + CARD.h)
  })
})

describe('0kk 不變式 3813：錢變少的「−N」往下飄', () => {
  it('playMoney out 的 float 帶 down', () => {
    const { stage, of } = fakeStage({ '[data-fx="money"]': { x: 800, y: 4, w: 120, h: 28 } })
    player(stage).play([{ ...base, family: 'money', act: 'out', amount: 600 } as FxMoneyCue])
    expect(of('float')[0]!.slice(2)).toEqual(['−600', '--danger', 18, 'down'])
  })
  it('DOM 的 float down：起點在框的下半、動畫往下（translate 正值）', () => {
    const src = readFileSync(join(__dirname, '../../src/fx/domStage.ts'), 'utf8')
    expect(src).toContain("dir = 'up'")
    expect(src).toContain("'translate(-50%,40px) scale(1)'")
  })
})

describe('0kk 不變式 3814：彈幕同一道排隊，不互相壓住', () => {
  const dm = readFileSync(join(__dirname, '../../src/components/combat/Danmaku.vue'), 'utf8')
  it('道忙著就延後出發（queued、setTimeout），所有字同速', () => {
    expect(dm).toContain('queued')
    expect(dm).toContain('start - now')
    expect(dm).toContain('const DUR = 7')
    expect(dm).not.toContain('Math.random()')
  })
})
