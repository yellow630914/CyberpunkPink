// 0de（dev/work/0de-defeat-tags.md）：戰敗事件的 tags 每一個字都要是標籤，不能混進代號（$b）、旗標寫法（gate: ai）、簡寫（style:畫報系）。不變式 2890。
// 讀正式包；總指揮重建資料包之前，用環境變數 CPP_0DE_PACK 指到暫存包驗（tools/import/defeat.py --out 暫存資料夾 寫出的 defeat-events.pack.json）。
// 標籤的來歷：DATA 第 1 節 tags 那一列（固定標籤與對象性別）、tendency_tag 表（tendency:<中文名>）、扮相的風格名（純中文，LEWD_SYSTEM 1.1）。

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

type Rec = Record<string, unknown>
const PACK_PATH = process.env.CPP_0DE_PACK ?? fileURLToPath(new URL('../../packs/base/pack.json', import.meta.url))
const read = (p: string): { content: Record<string, Rec[]> } => JSON.parse(readFileSync(p, 'utf8'))
const PACK = read(PACK_PATH)
const BASE = read(fileURLToPath(new URL('../../packs/base/pack.json', import.meta.url)))   // 暫存包只有戰敗事件：傾向表一律讀正式包

const FIXED = new Set([
  'pc_unwilling', 'target_unwilling', 'contract_dom', 'ntr', 'puppet_amnesia', 'blacktape', 'intimate_body',
  'male_partner', 'female_partner', 'femboy_partner', 'trans_partner', 'futa_partner',
])
const SHAPE = /^(?:[a-z][a-z0-9_]*|tendency:[一-鿿]+|[一-鿿]+)$/

const events = PACK.content.defeat_event ?? []
// tendency:<名> 的名字來自兩處：tendency_tag 表，或風格表 data/rules/style_tags.json 裡 tendency: true 的風格名（0iu-B 加「修女」題材，
// df_farm_fields 的 tendency:修女 是扮相軸，不在 tendency_tag 表；舊測試只認前者，過時）
const STYLE_TAGS = JSON.parse(readFileSync(fileURLToPath(new URL('../../data/rules/style_tags.json', import.meta.url)), 'utf8')) as Array<{ name: string; tendency?: boolean }>
const tendencyNames = new Set([
  ...BASE.content.tendency_tag.map((t) => t.name as string),
  ...STYLE_TAGS.filter((s) => s.tendency === true).map((s) => s.name),
])
const tagsOf = (e: Rec): string[] => (Array.isArray(e.tags) ? (e.tags as string[]) : [])

describe('0de：戰敗事件的 tags 只有標籤', () => {
  it('每個 tags 的字都照標籤的形狀（沒有 $、空白、冒號後接非傾向）', () => {
    const bad = events.flatMap((e) => tagsOf(e).filter((t) => !SHAPE.test(t)).map((t) => `${e.id as string}：${t}`))
    expect(bad).toEqual([])
  })

  it('tendency:<名> 的名字都在 tendency_tag 表（或有 tendency 的風格名）裡；固定標籤都登記在 DATA 的清單裡', () => {
    const bad: string[] = []
    for (const e of events) {
      for (const t of tagsOf(e)) {
        if (t.startsWith('tendency:')) { if (!tendencyNames.has(t.slice('tendency:'.length))) bad.push(`${e.id as string}：${t}`) }
        else if (/^[a-z]/.test(t) && !FIXED.has(t)) bad.push(`${e.id as string}：${t}`)
      }
    }
    expect(bad).toEqual([])
  })

  it('五筆原本混進字的：不再有 $b、gate: ai、style:畫報系，其餘標籤還在', () => {
    const byId = new Map(events.map((e) => [e.id as string, tagsOf(e)]))
    for (const id of ['df_arrest_kunlun', 'df_lab_sanatorium', 'df_lab_field', 'df_triage_members', 'df_pow_lonestar']) {
      const t = byId.get(id)
      expect(t, id).toBeDefined()
      expect(t!.some((x) => /[$\s]|^style:/.test(x)), id).toBe(false)
      expect(t!.includes('female_partner'), id).toBe(true)
    }
    expect(byId.get('df_triage_members')).toEqual(['tendency:溺愛', 'female_partner'])
  })
})
