// 冒煙 M5・白名單的掃描（dev/work/M5-smoke.md 第 3 點）：時段直播進行中、輿論戰進行中、`face.opinion`（委託副本裡的輿論面）、等著三選一時，
// 逐一試每一種報告的前綴（M5_ACTION_PREFIXES 的每一個，用 `commit:<前綴>.probe` 問 Game.blockOf），放行的只有該放行的。
// 每一種活動都放行的（allowEverywhere：M4 的 `commit:contract.choose`、M5 的 `commit:live.`）列在共同的那一段，不算哪一個活動「多放行」。
// 沒有活動的時候全部放行（對照組，確認掃的方法本身有效）。

import { describe, expect, it, vi } from 'vitest'
import { chooseBranch, chooseFace } from '../../src/features/commission'
import { go, latestJob } from '../../src/features/fixer'
import { slotStart } from '../../src/features/live'
import { readWar } from '../../src/features/opinion'
import type { Game } from '../../src/shell/game'
import { M5_ACTION_PREFIXES, MEDIA_SETUPS, OPINION_SETUPS, opinionPlay, playStage, standAt } from '../../src/testkit'

vi.setConfig({ testTimeout: 60_000 })

/** 現在放行的前綴（每個前綴問一個沒有人用的動詞：不被任何功能自己的放行規則特別對待）。 */
const allowed = (g: Game): string[] => M5_ACTION_PREFIXES.filter((p) => g.blockOf(`commit:${p}.probe`) === null).sort()

/** 每一種活動都放行的前綴（M5：直播的收播、開播是疊在別的活動上的）；契約指令的回話是整個動作放行（M4）。 */
const EVERYWHERE = ['live']

describe('冒煙 M5：白名單的掃描', () => {
  it('對照組：沒有活動的時候每一個前綴都放行', () => {
    const g = MEDIA_SETUPS.recorder().game
    expect(allowed(g)).toEqual([...M5_ACTION_PREFIXES].sort())
  })

  it('時段直播進行中：放行 battle、defeat、event、scene（直播是疊在別的活動上的，臨時有事件、戰鬥、場景都要接得住）加共同的 live；其餘（商店、睡覺、輿論戰、頻道……）擋下', () => {
    const g = MEDIA_SETUPS.recorder().game
    standAt(g, 'tw_tower', 'F1')
    g.commit(slotStart(g.k, g.state, { kind: 'chat', hours: 2 }))
    expect(allowed(g)).toEqual(['battle', 'defeat', 'event', 'scene', ...EVERYWHERE].sort())
    for (const a of ['trade.checkout', 'rest.sleep', 'opinion.start', 'channel.episode', 'social.post', 'media.cut']) expect(g.blockOf(`commit:${a}`), a).toBeTruthy()
    expect(g.blockOf('commit:contract.choose')).toBeNull()
  })

  it('輿論戰進行中：只放行 opinion 加共同的 live；其餘擋下並寫出原因', () => {
    const { game: g, setup } = OPINION_SETUPS.basic()
    g.launch('opinion', setup, { by: 'shell' })
    expect(readWar(g.state)).not.toBeNull()
    expect(allowed(g)).toEqual(['opinion', ...EVERYWHERE].sort())
    for (const a of ['trade.checkout', 'rest.sleep', 'media.cut', 'social.post', 'channel.episode', 'away.assign']) expect(g.blockOf(`commit:${a}`), a).toBeTruthy()
    expect(g.blockOf('commit:contract.choose')).toBeNull()
  })

  it('委託副本裡的輿論面（face.opinion）：放行的和單獨的輿論戰一樣（opinion 加 live）；副本自己的報告（commission.）在這一面開著時擋下', async () => {
    const { game: g } = OPINION_SETUPS.commission()
    g.commit(go(g.k, g.state, latestJob(g.state)!.id))
    g.commit(chooseFace(g.k, g.state, 'opinion'))
    g.commit(chooseBranch(g.k, g.state, 'assault'))
    expect(readWar(g.state)).not.toBeNull()
    expect(allowed(g)).toEqual(['opinion', ...EVERYWHERE].sort())
    expect(g.blockOf('commit:commission.face')).toBeTruthy()
    void playStage
  })

  it('等著三選一（決定性的一場沒贏）：放行 opinion（重來、回到階段開始、接受）加 live；別的活動前綴一律擋下', async () => {
    const { game: g } = OPINION_SETUPS.commission({ lose: true })
    g.commit(go(g.k, g.state, latestJob(g.state)!.id))
    g.commit(chooseFace(g.k, g.state, 'opinion'))
    g.commit(chooseBranch(g.k, g.state, 'assault'))
    expect(opinionPlay(g).stop).toBe('done')
    await playStage(g)
    g.commit(chooseFace(g.k, g.state, 'opinion'))
    g.commit(chooseBranch(g.k, g.state, 'assault'))
    expect(opinionPlay(g).stop).toBe('lost')
    expect(readWar(g.state)!.pending).toBe('lost')
    expect(allowed(g)).toEqual(['opinion', ...EVERYWHERE].sort())
    for (const a of ['opinion.retry', 'opinion.back', 'opinion.accept']) expect(g.blockOf(`commit:${a}`), a).toBeNull()
    for (const a of ['trade.checkout', 'rest.sleep', 'media.cut', 'commission.face']) expect(g.blockOf(`commit:${a}`), a).toBeTruthy()
    expect(g.blockOf('commit:contract.choose')).toBeNull()
    // 沒有贏下來的原因寫在 Game.blockOf（Game.commit 丟 ActionBlocked 的那一句）
    expect(g.blockOf('commit:trade.checkout')).toContain('這一場沒有贏下來')
  })
})
