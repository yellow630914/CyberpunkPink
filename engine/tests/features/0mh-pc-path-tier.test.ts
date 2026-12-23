// 主角學的路數，各系統都認得（使用者 2026-12-23；長局 L2 錯誤 26）。用正式包，AI 關著。
// 以前頻道、偶像、名冊、派人外出、輿論戰只讀夥伴用的 actor.ext.paths，主角學了也當成沒有。
import { describe, expect, it, vi } from 'vitest'
import type { Change } from '../../src'
import { pathTierOf } from '../../src/core'
import { mediaTier } from '../../src/features/channel'
import { idolTier, idolView, isIdol } from '../../src/features/idol'
import { rosterCap } from '../../src/features/roster/model'
import { pcFaceTier } from '../../src/features/away'
import { epOf } from '../../src/features/opinion'
import { commitChanges, packGame } from '../helpers/0cs-pack'

vi.setConfig({ testTimeout: 280_000 })
type G = ReturnType<typeof packGame>

/** 主角學了這條路數的招牌，累計花 xp；on 是招牌有沒有裝在橋上。 */
function learned(path: string, xp: number, on = true): G {
  const g = packGame(26)
  const sig = (g.k.content.get('path', path) as unknown as { signature: string }).signature
  commitChanges(g, [{ op: 'actor.ext', id: g.state.pc!, key: 'abilities', value: { learned: [sig], equipped: on ? [sig] : [], spent: { [path]: xp } } } as Change])
  return g
}
const pc = (g: G): string => g.state.pc!

describe('主角學的路數（裝著招牌才算）', () => {
  it('不變式 4501：偶像樹：頻道當成媒體路數、偶像系統認得他；輿論戰的編輯點照階數加，算式寫路數的名字不寫代號', () => {
    const g = learned('idol', 20)
    expect(mediaTier(g.k, g.state, pc(g))).toBe(1)
    expect(isIdol(g.k, g.state, pc(g))).toBe(true)
    expect(idolView(g.k, g.state).idol).toBe(true)
    expect(g.k.conditions.test({ kind: 'channel_path', path: 'idol' }, { state: g.state, stats: g.k.stats, timeRules: g.k.timeRules })).toBe(true)
    expect(epOf(g.k, g.state, pc(g), [], true).parts).toContainEqual({ label: '路數（偶像 1 階）', value: 1 })
  })

  it('不變式 4501：花得越多階越高；主播樹也一樣', () => {
    const g = learned('streamer', 100_000)
    expect(mediaTier(g.k, g.state, pc(g), 'anchor')).toBe(5)
    expect(mediaTier(g.k, g.state, pc(g), 'idol')).toBe(0)
  })

  it('不變式 4501：掮客樹：名冊容量與派人外出都加人面的階', () => {
    const none = packGame(26)
    const g = learned('fixer', 20)
    expect(pcFaceTier(g.k, g.state, { face: { path: 'fixer', tree: '人面' } } as Parameters<typeof pcFaceTier>[2])).toBe(1)
    expect(rosterCap(g.k, g.state)).toBe(rosterCap(none.k, none.state) + 2)
  })

  it('不變式 4501：學過但招牌沒裝在橋上不算；沒學過是 0；夥伴照 ext.paths', () => {
    const off = learned('idol', 60, false)
    expect(idolTier(off.k, off.state, pc(off))).toBe(0)
    expect(pathTierOf(off.k, off.state, pc(off), 'streamer')).toBe(0)
    commitChanges(off, [{ op: 'actor.ext', id: pc(off), key: 'paths', value: [{ path: 'idol', slot: 'main', tier: 3 }] } as Change])
    expect(idolTier(off.k, off.state, pc(off))).toBe(3)
  })
})
