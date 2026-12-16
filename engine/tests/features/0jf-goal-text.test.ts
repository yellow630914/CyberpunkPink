// 0jf（dev/work/0jf.md）：副本「動手」目標句不寫「一次」「你在」（可以再試）；歡場代班的任務點標題帶下一步。
// 資料要重建 pack.json 才會綠（python3 -I tools/import/quests.py && python3 -I tools/import/build_all.py）。
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

type Rec = Record<string, any>
const FORMAL = JSON.parse(readFileSync(fileURLToPath(new URL('../../packs/base/pack.json', import.meta.url)), 'utf8')) as { content: Record<string, Rec[]> }
const goalSrc = readFileSync(fileURLToPath(new URL('../../src/features/commission/goal.ts', import.meta.url)), 'utf8')

describe('0jf 項 1：副本的目標句', () => {
  it('不變式 3632：goal.ts 產生的目標句不再有「動手一次」與「你在…了」，動手的句子寫「沒過可以再試」', () => {
    const body = goalSrc.slice(goalSrc.indexOf('export function goalText'), goalSrc.indexOf('/** 這一段有沒有守衛'))
    expect(body).not.toContain('動手一次')
    expect(body).not.toMatch(/`你在/)
    expect(body).toContain('沒過可以再試')
  })
})

describe('0jf 項 2：歡場開場代班之後的指路', () => {
  it('不變式 3633：org_pleasure 3c 的標題寫明接著到櫃台接一班人偶館的班；3e 仍由編輯事件設的旗標開', () => {
    const q = FORMAL.content.quest!.find((x) => x.id === 'org_pleasure')!
    const nodes = q.nodes as Rec[]
    const n3c = nodes.find((n) => n.id === '3c')!
    expect(n3c.title).toContain('到櫃台接一班人偶館的班')
    // 0jn：3c 是「等」的一步，等打工那一班遇到編輯（wait_for），日誌寫它在等什麼
    expect((n3c as Rec).wait_for.flags).toEqual(['org_pleasure_got'])
    expect(nodes.find((n) => n.id === '3e')!.requires.flags).toEqual(['org_pleasure_got'])
  })
})
