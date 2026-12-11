// 0hx：玩家的包被剔除時，原因看得懂（dev/work/0hx-pack-reasons.md）。
// 引擎的原因句有兩種資料路徑：事件角色檢查自己寫白話、路徑收在句尾「【技術細節：…】」；其他格式檢查句首是「stages[0].options[1]：…」。
// 介面只整理句子的樣子（路徑換白話、原路徑收進可展開的細節）；不改寫原因、不新增檢查。不變式3094。

import { describe, expect, it } from 'vitest'
import { createSSRApp, h } from 'vue'
import { renderToString } from 'vue/server-renderer'
import type { LoadReport } from '@engine/src'
import { entryName, plainPath, splitReason } from '../../src/lib/packView'
import WorldReport from '../../src/components/WorldReport.vue'

describe('plainPath：資料路徑換成白話', () => {
  it('段、選項、成功程度、欄位', () => {
    expect(plainPath('stages[0].options[1]')).toBe('第 1 段 › 第 2 個選項')
    expect(plainPath('stages[0].options[1].outcomes.success[0].who')).toBe('第 1 段 › 第 2 個選項 › 成功時的第 1 筆效果 › who 欄')
    expect(plainPath('options[2].need')).toBe('第 3 個選項 › 出現條件（need）')
    expect(plainPath('versions.masc.stages[1].options[0].outcomes.any')).toBe('masc 版 › 第 2 段 › 第 1 個選項 › 不論成敗時的效果')
  })
})

describe('splitReason：白話在前、技術細節收起來', () => {
  it('引擎的「【技術細節：…】」：細節取出來，句首的「種類/id：」拿掉', () => {
    const r = splitReason('event/ev_x：「雨夜來客」的選項「開門」用到了 $a。補法：加 cast。【技術細節：stages[0].options[0]；角色 a】')
    expect(r.text).toBe('「雨夜來客」的選項「開門」用到了 $a。補法：加 cast。')
    expect(r.detail).toBe('stages[0].options[0]；角色 a')
    expect(splitReason('event/ev_x：甲。【技術細節：x】', true).text).toBe('event/ev_x：甲。')
  })
  it('句首是路徑的格式檢查：路徑換成白話、原路徑放進細節，其餘的字原樣', () => {
    const r = splitReason('event/ev_x：stages[0].options[1]：沒有 check 的選項只寫 any（結果只有一組）')
    expect(r.text).toBe('event/ev_x：第 1 段 › 第 2 個選項：沒有 check 的選項只寫 any（結果只有一組）')
    expect(r.detail).toBe('stages[0].options[1]')
    const r2 = splitReason('event/ev_x：options[0].text 要是選項的一句話')
    expect(r2.text).toBe('event/ev_x：第 1 個選項 › 文字（text）：要是選項的一句話')
    expect(r2.detail).toBe('options[0].text')
    // 沒有句首的種類/id 的也行
    expect(splitReason('versions.default.text 要是這個版本開頭的一句話').text).toBe('default 版 › 文字（text）：要是這個版本開頭的一句話')
  })
  it('沒有路徑的句子原樣、沒有細節', () => {
    expect(splitReason('item/it_a：價錢要是正數')).toEqual({ text: 'item/it_a：價錢要是正數' })
    expect(splitReason('這個包要的版本比現在新')).toEqual({ text: '這個包要的版本比現在新' })
  })
})

describe('entryName：用玩家包裡的 name 標出是哪一筆', () => {
  const packs = [{ id: 'p1', content: { event: [{ id: 'ev_x', name: '雨夜來客' }, { id: 'ev_y' }] as unknown[] } }]
  it('查得到才給；沒有 name、沒有那一筆、沒給包都是 undefined', () => {
    expect(entryName(packs, 'p1', 'event', 'ev_x')).toBe('雨夜來客')
    expect(entryName(packs, 'p1', 'event', 'ev_y')).toBeUndefined()
    expect(entryName(packs, 'p1', 'event', 'nope')).toBeUndefined()
    expect(entryName(packs, 'p2', 'event', 'ev_x')).toBeUndefined()
    expect(entryName(undefined, 'p1', 'event', 'ev_x')).toBeUndefined()
  })
})

describe('WorldReport 畫面', () => {
  const row = (over: Record<string, unknown>) => ({ id: 'mine', name: '我的包', version: 1, role: 'player', status: 'partial', applied: 1, excluded: [], problems: [], ...over })
  const report = {
    packs: [
      { id: 'core', name: '內建', version: 1, role: 'builtin', status: 'ok', applied: 9, excluded: [], problems: [] },
      row({
        excluded: [{ kind: 'event', id: 'ev_x', op: 'set', problems: ['event/ev_x：stages[0].options[1]：沒有 check 的選項只寫 any（結果只有一組）'] }],
      }),
    ],
    warnings: [
      { msg: 'event/ev_x：「雨夜來客」的開頭的文字寫了 $a。【技術細節：text；角色 a】', kind: 'event', id: 'ev_x', pack: 'mine' },
      { msg: 'event/ev_ms：內建世界的某句警告', kind: 'event', id: 'ev_ms', pack: 'core' },
    ],
    rounds: 1,
  } as unknown as LoadReport
  const packs = [{ id: 'mine', content: { event: [{ id: 'ev_x', name: '雨夜來客' }] as unknown[] } }]
  const render = (props: InstanceType<typeof WorldReport>['$props']) => renderToString(createSSRApp({ render: () => h(WorldReport, props) }))

  it('被剔除的那一筆：名字、白話的位置、原路徑只在「技術細節」裡', async () => {
    const html = await render({ report, packs })
    expect(html).toContain('data-excluded-name')
    expect(html).toContain('「雨夜來客」')
    expect(html).toContain('event/ev_x（set）')
    expect(html).toContain('第 1 段 › 第 2 個選項：沒有 check 的選項只寫 any')
    expect(html).toContain('data-reason-detail')
    expect(html).toContain('技術細節')
    // 白話那一段裡沒有路徑；路徑只在 <code> 裡
    const visible = html.replace(/<code[\s\S]*?<\/code>/g, '')
    expect(visible).not.toContain('stages[0]')
    expect(html).toMatch(/<code class="mono"[^>]*>stages\[0\]\.options\[1\]<\/code>/)
  })

  it('沒給 packs 也能畫（只是沒有名字）', async () => {
    const html = await render({ report })
    expect(html).not.toContain('data-excluded-name')
    expect(html).toContain('event/ev_x（set）')
  })

  it('警告分區：玩家的包在前、內建世界的另外放；每條仍是 data-warning', async () => {
    const html = await render({ report, packs, names: { mine: '我的包' } })
    const mine = html.indexOf('data-warnings-mine')
    const base = html.indexOf('data-warnings-base')
    expect(mine).toBeGreaterThan(-1)
    expect(base).toBeGreaterThan(mine)
    expect(html.match(/<li data-warning/g)).toHaveLength(2)
    expect(html.slice(mine, base)).toContain('雨夜來客')
    expect(html.slice(base)).toContain('內建世界的某句警告')
    expect(html.slice(base)).toContain('內建世界的提醒')
  })

  it('沒有玩家的包的警告時，內建的提醒收在一個摺起來的區裡', async () => {
    const only = { ...report, warnings: [report.warnings[1]!] } as LoadReport
    const html = await render({ report: only })
    expect(html).not.toContain('data-warnings-mine')
    expect(html).toContain('data-warnings-base')
  })
})
