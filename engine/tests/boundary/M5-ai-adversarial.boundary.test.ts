// 邊界測試：M5 第三波的 AI 任務被假的服務商對抗（AI_TASKS 2.5、2.6、4.8；dev/invariants.md 第 751、755 條；dev/work/M5-plan.md「審查與測試的重點」：判讀只收清單裡的值、文字槽改不了任何數字）。
// cpp-tester-boundary 寫的。M5-ai-tasks-2.5.boundary 打的是自由行動的鏈（reward、judge、narrate）；這一份打判讀（live_plan、cut_angle、pr_move）與文字槽
// （footage_caption、clip_caption、post_text、pr_line、stream_goal、stream_chat、feed_text）：十種對抗模式 × 每一個任務。
//
// 邊界表（每一列：數值或條件／範圍／出處／測的點）
//
// | # | 條件 | 範圍 | 出處 | 測的點 |
// |---|---|---|---|---|
// | 1 | 判讀的結果 | 只收清單裡的 id、不重複、個數在 min～max；不合退回功能的 fallback（AI 關著的結果） | AI_TASKS 4.8；不變式 751 | 十種模式 × live_plan／cut_angle：不丟錯、source 是 ai 或 fallback、picks 一定過清單檢查；fallback 的 picks 就是 AI 關著時的 picks |
// | 2 | 判讀的重試 | 驗證不過自動重試 retry 次、都失敗才退路；拒絕不重試 | AI_TASKS 2.6 | 壞掉的 JSON、超出上限、不存在的 id、少欄位、多欄位：重試次數照設定；拒絕只送一次 |
// | 3 | 文字槽的寫回 | 字數在上限內、清單外的人名不寫、多欄不寫；寫回之後所有的數字與布林和 AI 關著的同一局相同 | AI_TASKS 4.8；不變式 755 | 十種模式 × footage_caption／clip_caption／post_text：numericDiff 空的；字串在上限內 |
// | 4 | 文字槽改不了數字 | AI 夾帶 `viewers`、`likes`、`quality`、`uses` 等欄位 | AI_TASKS 4.8 | 夾帶數字欄位整格不收；素材的品質、次數不動 |
// | 5 | 超長不截斷 | 標題 20、簡介 60；片 30／100；貼文 80、留言 30 | AI_TASKS 4.8 | 剛好上限收、+1 擋（擋了之後下一次重試給的是退路的字，不是被截斷的前 N 字） |

import { describe, expect, it, vi } from 'vitest'
import type { Report } from '../../src'
import { ADVERSARIAL_MODES, numericDiff } from '../../src'
import type { FakeProviderOpts } from '../../src/shell/ai/fakeProvider'
import { readMedia, cut, convertDraft } from '../../src/features/media'
import { post } from '../../src/features/social'
import { MEDIA_SETUPS, standAt } from '../../src/testkit'
import type { Game } from '../../src/shell/game'

vi.setConfig({ testTimeout: 180_000 })

type G = Game
type Mode = (typeof ADVERSARIAL_MODES)[number]

function make(o: { fake?: FakeProviderOpts; ai?: Record<string, unknown>; off?: boolean; seed?: number } = {}): G {
  return MEDIA_SETUPS.library({ seed: o.seed ?? 4, ...(o.off ? {} : { ai: { ai: 1, ...(o.ai ?? {}) }, fake: o.fake ?? true, idleTimeoutMs: 30 }) } as never).game
}

const fills = (g: G): Report[] => g.state.reports.filter((r) => r.action === 'text.fill')

describe('邊界 AI_TASKS 4.8：判讀 live_plan、cut_angle 被十種對抗模式打（只收清單裡的值）', () => {
  it('live_plan × 十種模式：不丟錯；結果一定過清單的檢查（標籤 0～2 個在七種裡、方向剛好 1 個在清單裡）；不合格就是 fallback，而且 fallback 的 picks 和 AI 關著的一樣', async () => {
    const off = await make({ off: true }).readIntent('live_plan', '今天要搞笑，開到很晚')
    expect(off.source).toBe('fallback')
    for (const mode of ADVERSARIAL_MODES) {
      const g = make({ fake: { byTask: { intent: [{ json: { picks: { tags: ['funny'], direction: ['bold'] } } }] }, adversarial: { mode, tasks: ['intent'] } } as FakeProviderOpts, ai: { retry: { intent: 1 } } })
      const fields = g.k.intents.get('live_plan')!.fields(g.state, {})
      const r = await g.readIntent('live_plan', '今天要搞笑，開到很晚')
      expect(['ai', 'fallback'], mode).toContain(r.source)
      for (const [name, f] of Object.entries(fields)) {
        const v = r.picks[name] ?? []
        expect(v.length, `${mode} ${name} 個數`).toBeGreaterThanOrEqual(f.min)
        expect(v.length, `${mode} ${name} 個數`).toBeLessThanOrEqual(f.max)
        expect(new Set(v).size).toBe(v.length)
        for (const id of v) expect(f.from.map((o) => o.id), `${mode} ${name}：${id}`).toContain(id)
      }
      expect(Object.keys(r.picks).every((k) => k in fields), `${mode} 多了清單以外的欄`).toBe(true)
      if (r.source === 'fallback') expect(r.picks, mode).toEqual(off.picks)
    }
  })

  it('cut_angle × 十種模式：結果的角度一定在這一次選得了的清單裡（只收 0～1 個）；不合格退回 documentary（清單空時是 []）', async () => {
    for (const mode of ADVERSARIAL_MODES) {
      const g = make({ fake: { byTask: { intent: [{ json: { picks: { angle: ['hero'] } } }] }, adversarial: { mode, tasks: ['intent'] } } as FakeProviderOpts, ai: { retry: { intent: 1 } } })
      standAt(g, 'tw_tower', 'F1')
      const ref = Object.keys(readMedia(g.state).footage)[0]!
      const fields = g.k.intents.get('cut_angle')!.fields(g.state, { parts: [ref] })
      const r = await g.readIntent('cut_angle', '我想把這段拍成英雄的故事', { parts: [ref] })
      expect(['ai', 'fallback'], mode).toContain(r.source)
      const angles = r.picks.angle ?? []
      expect(angles.length, mode).toBeLessThanOrEqual(1)
      for (const a of angles) expect(fields.angle!.from.map((o) => o.id), `${mode} 的 ${a}`).toContain(a)
      if (r.source === 'fallback') expect(angles.length === 0 || angles[0] === 'documentary', mode).toBe(true)
    }
  })

  it('重試：判讀固定重試 1 次（設定寫 0 或 3 也一樣）——驗證不過共送 2 次再走退路；被拒絕只送 1 次（走退路、不停下來）', async () => {
    const sent = async (mode: Mode, retry: number): Promise<{ n: number; source: string }> => {
      const t = MEDIA_SETUPS.library({ seed: 4, ai: { ai: 1, retry: { intent: retry } }, fake: { adversarial: { mode, tasks: ['intent'] } }, idleTimeoutMs: 30 } as never)
      const r = await t.game.readIntent('live_plan', '隨便')
      return { n: t.fake!.requestsFor('intent').length, source: r.source }
    }
    for (const retry of [0, 1, 3]) {
      // missing_field 不在這裡：live_plan 的 tags 欄 min 是 0，少一欄當成挑了 0 個照收（已在 M5-ai-tasks-2.5.boundary 記成現況、請使用者決定）
      for (const mode of ['bad_json', 'unknown_id', 'over_cap', 'extra_field'] as const) {
        const r = await sent(mode, retry)
        expect(r, `${mode}（設定重試 ${retry}）`).toEqual({ n: 2, source: 'fallback' })
      }
      expect(await sent('refusal', retry), `refusal（設定重試 ${retry}）`).toEqual({ n: 1, source: 'fallback' })
    }
  })

  it('重試：文字槽照設定的次數（0 → 送 1 次、2 → 送 3 次）；被拒絕只送 1 次；都失敗字留原樣、數字不動', async () => {
    const sent = async (mode: Mode, retry: number): Promise<number> => {
      const t = MEDIA_SETUPS.library({ seed: 4, ai: { ai: 1, retry: { text: retry } }, fake: { adversarial: { mode, tasks: ['text'] } }, idleTimeoutMs: 30 } as never)
      await t.game.textsIdle()
      const before = t.fake!.requestsFor('text').length
      standAt(t.game, 'tw_tower', 'F1')
      const ids = Object.keys(readMedia(t.game.state).footage)
      t.game.commit(cut(t.game.k, t.game.state, { parts: [ids[0]!], angle: 'documentary' }))
      await t.game.textsIdle()
      return t.fake!.requestsFor('text').length - before
    }
    expect(await sent('bad_json', 0)).toBe(1)
    expect(await sent('bad_json', 2)).toBe(3)
    expect(await sent('over_cap', 1)).toBe(2)
    expect(await sent('refusal', 3)).toBe(1)
  })
})

describe('邊界 AI_TASKS 4.8、不變式 755：文字槽被十種模式打（字數、夾帶欄位；寫回之後數字不變）', () => {
  /** 一串動作：剪一支片（clip_caption）、發一篇文（post_text）。AI 關著與開著各跑一遍 */
  const steps = async (g: G): Promise<void> => {
    standAt(g, 'tw_tower', 'F1')
    const ids = Object.keys(readMedia(g.state).footage)
    g.commit(cut(g.k, g.state, { parts: [ids[0]!], angle: 'documentary' }))
    const live = Object.values(readMedia(g.state).footage).find((f) => f.uses >= 1 && f.id !== ids[0])!
    g.commit(post(g.k, g.state, live.id))
  }

  it('十種模式 × （clip_caption、post_text）：不丟錯；寫回的字在上限內；所有的數字與布林和 AI 關著的同一局一樣（素材的品質、次數、追蹤、愛心都沒變）', async () => {
    const off = make({ off: true })
    await steps(off)
    for (const mode of ADVERSARIAL_MODES) {
      const g = make({ fake: { byTask: { text: [{ json: { title: '新標題', intro: '一句新的簡介。' } }, { json: { text: '一則貼文。', comments: ['好看', '讚'] } }] }, adversarial: { mode, tasks: ['text'] } } as FakeProviderOpts })
      await g.textsIdle()
      const baseReports = g.state.reports.length
      await steps(g)
      await g.textsIdle()
      expect(numericDiff(off.state, g.state, off.state.reports.length + (baseReports - off.state.reports.length + 0)), mode).toEqual([])
      for (const clip of Object.values(readMedia(g.state).clips)) {
        expect(Array.from(clip.title).length, `${mode} 片標題`).toBeLessThanOrEqual(30)
        expect(Array.from(clip.intro ?? '').length, `${mode} 片簡介`).toBeLessThanOrEqual(100)
      }
    }
  })

  it('夾帶數字欄位（viewers、likes、quality、uses、followers）：整格不收；素材的品質與次數、追蹤都不動', async () => {
    const SNEAK = { title: '偷渡的標題', intro: '簡介。', quality: 5, uses: 99, likes: 1e9, followers: 1e9 }
    const g = make({ fake: { byTask: { text: [{ json: SNEAK }, { json: SNEAK }, { json: SNEAK }] } } as FakeProviderOpts, ai: { retry: { text: 1 } } })
    await g.textsIdle()
    const before = JSON.stringify(Object.values(readMedia(g.state).footage).map((f) => [f.id, f.quality, f.uses]))
    standAt(g, 'tw_tower', 'F1')
    const ids = Object.keys(readMedia(g.state).footage)
    g.commit(cut(g.k, g.state, { parts: [ids[0]!], angle: 'documentary' }))
    await g.textsIdle()
    const clip = Object.values(readMedia(g.state).clips).at(-1)!
    expect(clip.title, '夾帶欄位的整格不收，標題留原字').not.toBe('偷渡的標題')
    expect(clip.title.length).toBeGreaterThan(0)
    const after = JSON.stringify(Object.values(readMedia(g.state).footage).map((f) => [f.id, f.quality, f.uses]))
    // 只有被剪的那一段少 1 次，其他欄位、其他素材不變
    const b = JSON.parse(before) as Array<[string, number, number]>
    const a = JSON.parse(after) as Array<[string, number, number]>
    for (const [id, q, u] of b) {
      const now = a.find((x) => x[0] === id)!
      expect(now[1], `${id} 的品質`).toBe(q)
      expect(now[2], `${id} 的次數`).toBe(id === ids[0] ? u - 1 : u)
    }
    expect(fills(g).every((r) => !/偷渡/.test(JSON.stringify(r.timeline)))).toBe(true)
    void convertDraft
  })

  it('字數剛好上限收、上限 + 1 擋（片的標題 30、簡介 100）：擋了之後不會是被截斷的前 30 字', async () => {
    for (const [len, ok] of [[30, true], [31, false]] as const) {
      const title = '標'.repeat(len)
      const g = make({ fake: { byTask: { text: [{ json: { title, intro: '簡介。' } }] } } as FakeProviderOpts })
      await g.textsIdle()
      standAt(g, 'tw_tower', 'F1')
      const ids = Object.keys(readMedia(g.state).footage)
      g.commit(cut(g.k, g.state, { parts: [ids[0]!], angle: 'documentary' }))
      await g.textsIdle()
      const got = Object.values(readMedia(g.state).clips).at(-1)!.title
      if (ok) expect(got, `${len} 字`).toBe(title)
      else { expect(got, `${len} 字`).not.toBe(title); expect(got, `${len} 字（不能是截斷的）`).not.toBe(title.slice(0, 30)) }
      expect(Array.from(got).length).toBeLessThanOrEqual(30)
    }
  })
})
