// 0lf-B 的正式包這一側：館方的「加碼」（nt_isle_bonus）。
//   事件只出現在有下一層的層（前庭、迴廊），不出現在最後一層（館主廳）；事件留的旗標名字就是迷宮館讀的那兩個。
// 不變式（4308～4320）：0lf-B-12、0lf-B-13（見 dev/work/0lf-b.md）。
import { describe, expect, it, vi } from 'vitest'
import { packGame } from '../helpers/0cs-pack'
import { matchesWhere } from '../../src/features/director/model'
import { mazeRules } from '../../src/features/maze'
import { FLAG_DOUBLE, FLAG_HALF } from '../../src/features/maze/model'

vi.setConfig({ testTimeout: 280_000 })

interface Opt { id: string; outcomes: Record<string, Array<Record<string, unknown>>> }
type Ev = { id: string; where?: Record<string, string | string[]>; triggers?: string[]; text?: string; options?: Opt[] } & Record<string, unknown>

describe('0lf-B：nt_isle_bonus 只在有下一層的層出現', () => {
  it('4319 where.layer 是前庭與迴廊：迷宮館的 enter_floor 在前庭、迴廊對得上，在館主廳（最後一層）對不上', () => {
    const g = packGame(11)
    const ev = g.k.content.get<Ev>('event', 'nt_isle_bonus')!
    const names = mazeRules(g.k).layers.map((l) => l.name)
    expect(names).toEqual(['前庭', '迴廊', '館主廳'])
    expect(ev.where).toEqual({ region: 'maze', layer: names.slice(0, -1) })
    const at = (layer: string) => matchesWhere(ev.where, { face: 'net', region: 'maze', layer }, {})
    expect(at('前庭')).toBe(true)
    expect(at('迴廊')).toBe(true)
    expect(at('館主廳')).toBe(false)
    // 開場寫「這一層與下一層」：出現的每一層都真的有下一層
    expect(ev.text).toContain('這一層與下一層')
  })

  it('4320 接受留下的旗標是 isle:double_reward、討價還價成功留 isle:half_bonus：就是迷宮館讀的那兩個', () => {
    const g = packGame(11)
    const ev = g.k.content.get<Ev>('event', 'nt_isle_bonus')!
    const flagsOf = (opt: string, degree: string) => (ev.options!.find((o) => o.id === opt)!.outcomes[degree] ?? []).filter((e) => e.kind === 'flag').map((e) => e.key)
    expect(flagsOf('o1', 'any')).toContain(FLAG_DOUBLE)
    expect(flagsOf('o2', 'success')).toEqual([FLAG_HALF])
    expect(flagsOf('o2', 'fail')).toEqual([])
  })
})
