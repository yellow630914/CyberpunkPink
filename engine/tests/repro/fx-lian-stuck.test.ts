// 重現（0s 測試 session，2026-12-10）：阿蓮「帳」fx_lian 的任務點 1a「押金」（委託 fx_lian_c_1a）在委託地圖上動不了。
// 報告：dev/reports/0s-verify/fx-lian-stuck.md；瀏覽器截圖：dev/reports/0s-shots/fx-lian-stuck/。
// 正式包、固定種子、AI 關閉。這支測試只描述「現在」的行為（任務視窗在等委託交回時，任務活動擋住格子移動與別的面）：
// 修好之後，標 BUG 的那幾條 expect 要反過來。

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { Game, gridHere } from '../../src'
import { RULES_PACK } from '../../data'
import { allFeatures } from '../../src/features'
import { buildCreationReport, creationLimits } from '../../src/features/creation'
import type { CreationDraft } from '../../src/features/creation'
import { chooseOption, eventView } from '../../src/features/director'
import { exitDraft, insideOf } from '../../src/features/home'
import { acceptIntro, skipIntro } from '../../src/features/quest'
import { actNode, openNode, windowOf } from '../../src/features/quest/run'
import { chooseBranch, chooseFace } from '../../src/features/commission'
import { arrive } from '../../src/features/world'

type Rec = Record<string, any> // eslint-disable-line @typescript-eslint/no-explicit-any
const PACK = fileURLToPath(new URL('../../packs/base/pack.json', import.meta.url))
const FORMAL = JSON.parse(readFileSync(PACK, 'utf8')) as { content: Record<string, Rec[]> }
const ATTRS = ['body', 'reflex', 'intellect', 'charm', 'resolve', 'tech'] as const

function draftFor(g: Game): CreationDraft {
  const lim = creationLimits(g.k, g.state)
  const arr = [...lim.attrArray].sort((a, b) => b - a)
  const attrPick: CreationDraft['attrPick'] = {}
  ATTRS.forEach((a, i) => { attrPick[a] = arr[i] ?? 0 })
  const attrBonus: CreationDraft['attrBonus'] = {}
  let free = lim.attrFree
  for (let i = 0; free > 0 && i < 60; i++) {
    const a = ATTRS[i % ATTRS.length]!
    if ((attrPick[a] ?? 0) + (attrBonus[a] ?? 0) + 1 > lim.attrMax) continue
    attrBonus[a] = (attrBonus[a] ?? 0) + 1
    free--
  }
  const o = g.k.content.get('origin', 'hive') as { favor?: { choose_one?: string[] } } | undefined
  const favor = o?.favor?.choose_one?.[0]
  return { name: '露', gender: 'female', age: 24, origin: 'hive', ...(favor ? { originChoice: { favor } } : {}), attrPick, attrBonus, skills: {}, perks: [] } as CreationDraft
}

function clearEvents(g: Game): void {
  for (let i = 0; i < 20 && eventView(g.k, g.state); i++) {
    const o = eventView(g.k, g.state)!.options.find((x) => !x.locked)
    if (!o) break
    g.commit(chooseOption(g.k, g.state, o.id))
  }
}

describe('fx_lian 1a「押金」：任務視窗等委託時，委託裡的格子移動被任務活動擋下', () => {
  it('接任務 → 行規 → 押金 → 進委託 → 現實面強攻：一進圖就開戰；任務活動不放行 grid.move／grid.unlock／face.net.start', () => {
    const g = new Game({ features: allFeatures(), content: [{ id: 'rules', content: RULES_PACK.content }, { id: 'base', content: FORMAL.content }] as never, strict: true, ai: { ai: 0 } } as never)
    g.newGame({ seed: 20261210, setup: (state, k) => buildCreationReport(k, state, draftFor(g)) })
    if (insideOf(g.state) !== null) g.commit(exitDraft(g.k, g.state))
    g.commit(skipIntro(g.k, g.state))
    g.commit(arrive(g.k, g.state, 'b_hive_atrium'))
    clearEvents(g)
    const f1 = gridHere(g.k, g.state)!.sheet.def.cells!.find((c) => c.id === 'F1' && c.mark === 'F')!
    expect(g.gridMove([f1.at[0], f1.at[1]]).status).toBe('applied')
    g.commit(acceptIntro(g.k, g.state))
    // 任務點 1「行規」：檢定（成敗都設 fx_lian_terms）
    g.commit(openNode(g.k, g.state, 'fx_lian', '1'))
    g.commit(actNode(g.k, g.state))
    expect(windowOf(g.state), '行規做完，視窗關了').toBeNull()
    g.commit(openNode(g.k, g.state, 'fx_lian', '1a'))
    // 任務點 1a「押金」：開出委託（視窗變成 wait，一直開到委託交回）
    g.commit(actNode(g.k, g.state))
    const w = windowOf(g.state)
    expect(w?.node).toBe('1a')
    expect(w?.step).toBe('wait')
    const kinds = () => g.k.activity.active(g.state).map((a) => a.kind)
    expect(kinds()).toEqual(expect.arrayContaining(['quest', 'commission']))

    // 委託自己放行格子移動、開鎖、用標記；任務活動（order 32，比委託的 90 先問）不放行 —— BUG
    for (const doing of ['grid.move', 'commit:grid.move', 'commit:grid.unlock', 'commit:grid.use', 'commit:grid.leave', 'face.net.start', 'commit:netrun.', 'face.opinion.start']) {
      expect(g.k.activity.permits(g.state, 'quest', doing), `quest 放行 ${doing}`).toBe(false)
    }
    for (const doing of ['grid.move', 'commit:grid.unlock', 'commit:grid.use', 'face.net.start', 'face.opinion.start']) {
      expect(g.k.activity.permits(g.state, 'commission', doing), `commission 放行 ${doing}`).toBe(true)
    }
    expect(g.blockOf('grid.move')).toBe('阿蓮「帳」正在進行，先把這一步做完。')
    // 委託自己的步驟（commit:commission.*）放行：選面、選分支、撤退、動手都按得下去
    expect(g.k.activity.permits(g.state, 'quest', 'commit:commission.retreat')).toBe(true)
    expect(g.k.activity.permits(g.state, 'quest', 'commit:commission.check')).toBe(true)

    // 第 1 階段：現實面強攻 → 進圖的那一步（grid.arrive）在入口 E1（二樓的窗，b 區）就被同一區的 G1 看見，當場開戰，不必走路
    const ev = eventView(g.k, g.state) as Rec | null
    console.log('進委託後的事件：', ev ? JSON.stringify({ id: ev.id, title: ev.title, text: String(ev.text ?? '').slice(0, 120) }) : '沒有')
    clearEvents(g)
    g.commit(chooseFace(g.k, g.state, 'meat'))
    const ev2 = eventView(g.k, g.state) as Rec | null
    console.log('選面後的事件：', ev2 ? JSON.stringify({ id: ev2.id ?? ev2.event, title: ev2.title, text: String(ev2.text ?? '').slice(0, 160) }) : '沒有')
    clearEvents(g)
    g.commit(chooseBranch(g.k, g.state, 'assault'))
    expect(g.state.battle, '一進圖就開戰').toBeTruthy()
  })
})
