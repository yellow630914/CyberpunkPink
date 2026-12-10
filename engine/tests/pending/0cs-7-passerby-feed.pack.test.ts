// 驗收測試（目前會失敗）：0cs-7 整張的驗收，讀正式包（engine/packs/base/pack.json；重建前用環境變數 CPP_0CS_PACK 指到暫存包）。
// 工單：dev/work/0cs-7-passerby-feed.md「整張的驗收」1～4。
// 不變式（待編號）：正式包的每一個 feed_template 的 on 對得上引擎實際會出的報告 action；同一個存檔看兩次動態牆，同一份報告是同一句。
// 近似的地方（照工單驗收的意思，不照字面）：
//   第 2 項「接一件委託做完」：正式包的委託要真的打完太慢也太看運氣，這裡提交一份和 commission 的 finish 同形狀的報告（kind gig、摘要「「名字」做完了。」、
//     沒有觸發點——commission.finish 本來就不帶 where，所以 7C 照委託類型分的模板對不上，見工單「介面（0cs 第 0 波定）」）。
//   第 3 項「走過一件沒寫 feed 的街頭事件」：過日子時導演實際開、實際走完的事件（event.close；最多六天），每一則的路人貼文都要是模板裡的一句。
// 第 4 項現在就會過（動態牆本來就是決定性的）：它是回歸，套了模板之後不可以變紅。
// 7A～7C 做完、正式包重建之後搬到 engine/tests/features/0cs-7-passerby-feed.pack.test.ts（輔助搬到 tests/helpers/0cs-pack.ts）。

import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import type { Game, Report, ReportDraft } from '../../src'
import { feedView } from '../../src/features/social'
import { listOf, packGame, pass } from './fixtures/0cs-pack'

const SRC = fileURLToPath(new URL('../../src', import.meta.url))

/** engine/src 裡所有像報告 action 的字串（'xxx.yyy' 形狀的字面值）。 */
function engineActions(): Set<string> {
  const out = new Set<string>()
  const walk = (dir: string) => {
    for (const name of readdirSync(dir)) {
      const p = join(dir, name)
      if (statSync(p).isDirectory()) walk(p)
      else if (p.endsWith('.ts')) for (const m of readFileSync(p, 'utf8').matchAll(/['"`]([a-z][a-z0-9_]*(?:\.[a-z0-9_]+)+)['"`]/g)) out.add(m[1]!)
    }
  }
  walk(SRC)
  return out
}

/** 模板的字變成比對用的樣式：{summary}、{who}、{place} 換成任意字。 */
const templatePatterns = (on: (t: string) => boolean): RegExp[] =>
  listOf('feed_template').filter((t) => on(String(t.on))).map((t) => new RegExp(`^${String(t.text).replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\\\{(summary|who|place)\\\}/g, '.*')}$`, 's'))
const onMatches = (action: string) => (on: string) => (on.endsWith('.') ? action.startsWith(on) : action === on)
const postFor = (g: Game, r: Report) => feedView(g.k, g.state).find((p) => p.id === `r${r.id}`)

describe('0cs-7 整張：正式包', () => {
  it('1. 正式包有 ≥ 40 筆 feed_template；每一筆的 on 對得上引擎實際會出的報告 action（前綴的至少對得上一個）', () => {
    const list = listOf('feed_template')
    expect(list.length).toBeGreaterThanOrEqual(40)
    const actions = [...engineActions()]
    for (const t of list) {
      const on = String(t.on)
      expect(t.id).toMatch(/^ft_/)
      expect(on.endsWith('.') ? actions.some((a) => a.startsWith(on)) : actions.includes(on), `${t.id} 的 on：${on}`).toBe(true)
      expect(String(t.text).length).toBeLessThanOrEqual(60)
    }
  })

  it('2. 委託做完（commission.finish）：動態牆那一則是模板裡的一句，不是寫死的「路過的人拍到一角」', () => {
    const g = packGame(1)
    g.commit({
      kind: 'gig', action: 'commission.finish', location: { ...g.state.location }, actor: g.state.pc!, party: [], timeline: [], changes: [{ op: 'time', minutes: 30 }],
      outcome: { result: 'done', summary: '「港口的貨」做完了。' },
    } as ReportDraft)
    const r = g.state.reports.at(-1)!
    const post = postFor(g, r)!
    expect(post).toBeDefined()
    expect(post.text.startsWith('路過的人拍到一角')).toBe(false)
    expect(templatePatterns(onMatches('commission.finish')).some((re) => re.test(post.text)), post.text).toBe(true)
  })

  it('3. 實際走完的事件（event.close，不是成人的）：路人貼文都是模板裡的一句（不是寫死的「當事人說」）', () => {
    const g = packGame(1)
    const closesNow = () => g.state.reports.filter((r) => r.action === 'event.close' && r.adult !== true)
    for (let i = 0; i < 36 && closesNow().length === 0; i++) pass(g, 240) // 最多六天，每次四小時（種子 1 在第 2 天有一件）
    const closes = closesNow()
    expect(closes.length).toBeGreaterThan(0)
    const patterns = templatePatterns(onMatches('event.close'))
    for (const r of closes) {
      const post = postFor(g, r)
      if (!post) continue // 超過 feed.max 或往回看的天數
      expect(post.text.startsWith('當事人說：'), post.text).toBe(false)
      expect(patterns.some((re) => re.test(post.text)), post.text).toBe(true)
    }
  })

  it('4. 同一個存檔看兩次動態牆，同一份報告是同一句；存讀之後也一樣', () => {
    const g = packGame(2)
    pass(g, 6 * 60)
    const once = feedView(g.k, g.state)
    expect(feedView(g.k, g.state)).toEqual(once)
    expect(g.load(g.save())).toBeNull()
    expect(feedView(g.k, g.state)).toEqual(once)
  })
})
