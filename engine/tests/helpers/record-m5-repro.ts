// 把 M5 的種子重播固定檔錄一次（engine/tests/fixtures/repro/m5-*.json）：改了假世界（worldMedia.ts、worldHome.ts）或功能之後，狀態摘要（expect.paths）對不上時用它重錄。
// 跑法：暫時把這個檔改名成 record-m5-repro.test.ts，在 engine/ 跑 npx vitest run tests/helpers/record-m5-repro.test.ts，錄完改回來（不改名就不會進主套件）。
// 步驟的種類與參數見 src/testkit/scenariosM5.ts 的 M5_STEPS。

import { writeFileSync } from 'node:fs'
import { describe, it } from 'vitest'
import { FEATURES } from '../../src/features'
import type { Repro } from '../../src/testkit'
import { pathValue, runRepro } from '../../src/testkit'

const m5 = (d: string, more: Record<string, unknown> = {}) => ({ type: 'm5' as const, do: d, ...more })

const FIXTURES: Array<{ repro: Repro; paths: string[] }> = [
  {
    paths: ['time', 'money', 'rng.cursor', 'meters.subs', 'meters.credibility', 'ext.media', 'ext.live', 'ext.social'],
    repro: {
      id: 'm5-media', seed: 8, note: '基準（不是 bug）：M5 第一波冒煙的媒體鏈（簡化）。打一場小戰鬥 → 轉成素材 → 剪成片 → 用片開一集雜談 → 發文 → 時段直播（閒聊 2 小時）→ 存讀 → 在戰鬥上開活動直播 → 重來這一場 → 過一個週一。',
      setup: { named: 'm5_recorder' },
      inputs: [
        m5('battle'), m5('convert_last'), m5('cut_last', { angle: 'hero' }), m5('episode', { show: 'talk' }), m5('post_last'), m5('slot', { kind: 'chat', hours: 2 }), { type: 'save_load' },
        m5('battle', { live: true }), m5('pass_monday'),
      ],
      expect: {},
    },
  },
  {
    paths: ['time', 'money', 'rng.cursor', 'meters.subs', 'meters.credibility', 'meters.hostility', 'ext.media', 'ext.opinion'],
    repro: {
      id: 'm5-opinion', seed: 9, note: '基準（不是 bug）：M5 第一波冒煙的輿論戰（簡化）。自己發起一場輿論戰（帶兩件片）→ 打到第三回合 → 存讀 → 打完結算。',
      setup: { named: 'm5_opinion_basic' },
      inputs: [m5('opinion_start'), m5('opinion_play', { until_round: 3 }), { type: 'save_load' }, m5('opinion_play')],
      expect: {},
    },
  },
  {
    paths: ['time', 'money', 'rng.cursor', 'ext.opinion', 'ext.commission', 'ext.media'],
    repro: {
      id: 'm5-commission', seed: 6, note: '基準（不是 bug）：M5 第一波冒煙的輿論委託（簡化）。出發 → 第一階段選輿論（短戰）→ 第二階段現實 → 第三階段輿論打輸、等著三選一 → 存讀 → 接受結果。',
      setup: { named: 'm5_commission_lose' },
      inputs: [
        m5('go_job'), m5('face', { face: 'opinion' }), m5('opinion_play'), m5('play_stage'), m5('face', { face: 'opinion' }), m5('opinion_play'), { type: 'save_load' }, m5('opinion_play', { lost: 'accept' }),
      ],
      expect: {},
    },
  },
]

describe('gen', () => {
  it('record', async () => {
    for (const { repro, paths } of FIXTURES) {
      const r = await runRepro(repro, FEATURES)
      if (r.error) throw new Error(`${repro.id}：${r.error}`)
      if (r.violations.length) throw new Error(`${repro.id}：${r.violations.join('；')}`)
      const out: Repro = { ...repro, expect: { paths: Object.fromEntries(paths.map((p) => [p, pathValue(r.test.game.state, p)])) } }
      writeFileSync(`tests/fixtures/repro/${repro.id}.json`, `${JSON.stringify(out, null, 2)}\n`)
      console.log('RECORDED', repro.id, JSON.stringify(out.expect.paths).slice(0, 200))
    }
  })
})
