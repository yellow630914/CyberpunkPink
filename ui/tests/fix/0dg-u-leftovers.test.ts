// 0dg：待修 U 剩下四項的核對與補做。不變式 2905（名字尾巴的等級記號，旁邊有等級徽章或等級字的畫面都不重複）。
import { describe, expect, it } from 'vitest'
import { readFileSync, readdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import type { Report } from '@engine/src'
import { archiveRows, logEntryOf } from '../../src/lib/engineView'
import { withoutGradeMark } from '../../src/lib/gearView'

const read = (rel: string): string => readFileSync(fileURLToPath(new URL(rel, import.meta.url)), 'utf8')
const src = (rel: string): string => read(`../../src/${rel}`)

describe('項 1 引擎句（睡醒間隔）已由 0au 修好', () => {
  it('rest 與營地的句子是「剛睡醒，要再過 N 才能再睡」，不再有「才過了 0 分」', () => {
    const rest = read('../../../engine/src/features/rest/ops.ts')
    const camp = read('../../../engine/src/features/sites/areaRun.ts')
    expect(rest).toContain('剛睡醒，要再過')
    expect(camp).toContain('剛在營地睡醒，要再過')
    expect(rest + camp).not.toMatch(/才過了/)
  })
})

describe('項 2 移動報告的位置', () => {
  const rep = (over: Partial<Report>): Report => ({
    id: 'r1', kind: 'action', action: 'grid.move', time: { start: { day: 1, hour: 9, minute: 0 }, end: { day: 1, hour: 9, minute: 10 } },
    location: { district: 'd1', block: 'a' }, party: [], timeline: [], changes: [], outcome: { result: 'moved', summary: '到了。' }, ...over,
  } as unknown as Report)
  const name = (l: { district?: string; block?: string; facility?: string }): string => [l.district, l.block, l.facility].filter(Boolean).join(' · ')
  it('完整的日誌：標頭用 location 變更的抵達地，不是出發地', () => {
    const e = logEntryOf(rep({ changes: [{ op: 'location', to: { district: 'd1', block: 'b' } }] as never }), () => [], name)
    expect(e.place).toBe('d1 · b')
  })
  it('封存的紀錄：用下一則動身前的位置，最後一則用 after', () => {
    const mk = (id: string, block: string) => ({ id, kind: 'move', time: { start: { day: 1, hour: 9, minute: 0 } }, location: { district: 'd', block }, summary: id }) as never
    const rows = archiveRows([mk('x', 'a'), mk('y', 'b')], name, { district: 'd', block: 'c' })
    expect(rows.map((r) => r.place)).toEqual(['d · c', 'd · b'])
  })
  it('store 把下一份完整報告的位置傳給 archiveRows', () => {
    // v0.1.7 F8：位置先算成 afterArchive（不變就不重算整串列），一樣是 reports[0] 的位置
    expect(src('stores/engine.ts')).toMatch(/afterArchive = .*reports\[0\]\?\.location/)
    expect(src('stores/engine.ts')).toMatch(/archiveRows\(archived\.value, placeName, afterArchive\.value[,)]/)
  })
})

describe('項 3 資料裡的規格引用（顯示層不改寫內容）', () => {
  it('ui 沒有任何畫面顯示 npc.note（匯入骨架字只有 AI 與編輯器讀）', () => {
    const hits = ['dialogs', 'components', 'screens'].flatMap((d) => {
      const out: string[] = []
      const walk = (dir: string): void => {
        for (const f of readdirSync(dir, { withFileTypes: true })) {
          const p = `${dir}/${f.name}`
          if (f.isDirectory()) walk(p)
          else if (f.name.endsWith('.vue') && /\bnpc\.note\b|\.npc\??\.note\b/.test(readFileSync(p, 'utf8'))) out.push(p)
        }
      }
      walk(fileURLToPath(new URL(`../../src/${d}`, import.meta.url)))
      return out
    })
    expect(hits).toEqual([])
  })
})

describe('項 4 名字尾巴的等級記號：旁邊有等級徽章或等級字的畫面都去掉', () => {
  const pack = JSON.parse(read('../../../engine/packs/base/pack.json')) as { content: Record<string, Record<string, { name?: string; grade?: number }> | { id: string; name?: string; grade?: number }[]> }
  const rows = (kind: string): { name?: string; grade?: number }[] => {
    const v = pack.content[kind]
    return v ? (Array.isArray(v) ? v : Object.values(v)) : []
  }
  const ROMAN = ['', 'I', 'II', 'III', 'IV', 'V']
  it('正式包裡 物品、機甲骨架、載具 名字尾巴和等級相符的，都能去掉；不相符的不動', () => {
    let stripped = 0
    for (const kind of ['item', 'mech_frame', 'vehicle', 'blueprint']) {
      for (const r of rows(kind)) {
        if (typeof r.name !== 'string') continue
        const m = r.name.match(/^(.*\S)\s+(I|II|III|IV|V)$/)
        const out = withoutGradeMark(r.name, r.grade)
        if (m && ROMAN[r.grade ?? 0] === m[2]) { expect(out).toBe(m[1]); stripped += 1 } else expect(out).toBe(r.name)
      }
    }
    expect(stripped).toBeGreaterThan(50)
  })
  const FILES = [
    'components/creation/GearStep.vue', 'components/creation/CyberStep.vue', 'components/garage/ChangePanel.vue', 'dialogs/MechDialog.vue',
    'components/combat/MechPanel.vue', 'dialogs/BodyRepairDialog.vue', 'components/garage/SlotsPanel.vue', 'dialogs/craft/PartList.vue',
    'dialogs/craft/AssemblePane.vue', 'dialogs/craft/ProductList.vue', 'components/body/BridgePanel.vue', 'dialogs/character/BodyTab.vue',
    'dialogs/GarageDialog.vue', 'dialogs/character/NetTab.vue', 'dialogs/RosterDialog.vue',
    // 0ao 之前就有的
    'dialogs/BagDialog.vue', 'dialogs/ShopDialog.vue', 'dialogs/character/GearTab.vue', 'components/garage/RoutesPanel.vue', 'components/garage/MechList.vue', 'components/garage/HullFigure.vue',
  ]
  it.each(FILES)('%s 顯示名字時套 withoutGradeMark', (f) => {
    expect(src(f)).toMatch(/withoutGradeMark\(/)
  })
})
