// 0lf-C：r43 重驗的錯誤（問做法失敗原因的中文化、戰鬥紀錄「敵・」前綴、算關係的記憶主詞）。
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { aiFailReasons } from '../../src/shell/ai/provider'
import { RELATE_GENERAL_RULE } from '../../src/shell/ai/freeAction'

const err = (kind: Parameters<typeof aiFailReasons>[0]['kind'], message: string, details: string[] = []) => ({ kind, message, details })

describe('0lf-C 5：任務失敗的原因給玩家看中文，不露英文技術訊息與網域', () => {
  it('4332 連線類的失敗換成一句中文；格式與驗證不過的照原本的每一條', () => {
    const raw = 'Connection to api.anthropic.com failed: TypeError'
    expect(aiFailReasons(err('network', raw))).toEqual(['連不上 AI（網路或服務中斷）'])
    for (const k of ['timeout', 'rate_limit', 'overloaded', 'refusal', 'cancel', 'bad_request'] as const) {
      const r = aiFailReasons(err(k, raw, [raw])).join('')
      expect(r).not.toMatch(/anthropic|TypeError|Connection/)
      expect(r).toMatch(/[\u4e00-\u9fff]/)
    }
    expect(aiFailReasons(err('validation', 'x', ['第 1 條不合格', '第 2 條不合格']))).toEqual(['第 1 條不合格', '第 2 條不合格'])
    expect(aiFailReasons(err('format', '不是 JSON'))).toEqual(['不是 JSON'])
  })
})

describe('0lf-C 6：戰鬥紀錄的動作句，敵方單位一律帶「敵・」', () => {
  it('4333 換武器、換彈、監視、投降、用道具、回填、構裝這幾句的主詞用 unitTag（原始碼不留 ${u.name} 開頭的 say）', () => {
    for (const f of ['combat/attack.ts', 'combat/tactics.ts', 'combat/items.ts', 'netcombat/actions.ts', 'netcombat/tools.ts', 'netcombat/out.ts']) {
      const src = readFileSync(new URL(`../../src/features/${f}`, import.meta.url), 'utf8')
      expect(src, f).not.toMatch(/run\.say\(`\$\{u\.name\}/)
    }
    const items = readFileSync(new URL('../../src/features/combat/items.ts', import.meta.url), 'utf8')
    expect(items).toContain('用在${unitTag(unit)}身上')
  })
})

describe('0lf-C 2：算關係的記憶，主角寫「你」', () => {
  it('4329 提示詞（程式退路與資料檔）都寫明記憶裡的主角用「你」，成功失敗大失敗一樣', () => {
    expect(RELATE_GENERAL_RULE.join('')).toMatch(/主角寫「你」，不寫「主角」或他的名字/)
    const data = readFileSync(new URL('../../data/prompts/tasks/relate.json', import.meta.url), 'utf8')
    expect(data).toMatch(/主角寫「你」，不寫「主角」或他的名字（成功、失敗、大失敗都一樣）/)
  })
})
