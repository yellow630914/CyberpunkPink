// M7-small-6 給轉換器的驗收（pending；交給轉換器的負責人，dev/work/M7-small-6.md 第三節）。
// 引擎這一半已經做完（dev/adr/0062）：job 多了 employer_role { title, gen? }，沒有固定雇主的工作第一次需要雇主時引擎生一位、之後一直是他，
// 「雇主親密度 20／40」照他算（IMP-33 第三節與總指揮審定 (b)）。這裡驗轉換器的產出（tools/import/out/job.json、job.unresolved.json）照下面寫。
// 轉換器改完、重跑之後這個檔全綠，已搬到 tests/features/。
//
// 要做的（tools/import/world_life.py 的 _data_table；DOWNTIME 4.1a 的資料表）：
// - employer 欄寫「角色：X（生成）」的十三份：不寫 employer，寫 employer_role: { title: X }（X 是括號前的稱呼原文，不加不減）。
// - 這十三份的階段二、三照 4.1a 的通則寫雇主親密度：need.affinity 是 20／40（之前因為沒有雇主寫 0）。need.extra 照原樣（勢力好感那幾份的取捨見工單問題 1）。
// - 這十三份不再記「employer：角色：X（生成）」的 engine-gap（src 照記 employer_role 的出處）。
// - gen 不寫（設計書沒寫這十三位的性別、年齡、勢力；要寫見工單問題 2）。有寫的話要合引擎的格式（下面最後一條驗）。

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { createKernel } from '../../src'
import { allFeatures } from '../../src/features'
import { employerRoleProblems } from '../../src/features/work'

type Rec = Record<string, any>
const ROOT = fileURLToPath(new URL('../../../', import.meta.url))
const jobs = (): Rec[] => JSON.parse(readFileSync(`${ROOT}tools/import/out/job.json`, 'utf8'))
const unresolved = (): Rec[] => (JSON.parse(readFileSync(`${ROOT}tools/import/out/job.unresolved.json`, 'utf8')) as { unresolved: Rec[] }).unresolved
const jobOf = (id: string): Rec => {
  const j = jobs().find((x) => x.id === id)
  if (!j) throw new Error(`轉換器的產出沒有 ${id}`)
  return j
}

/** DOWNTIME 4.1a 資料表 employer 欄「角色：X（生成）」的十三份（IMP-33 第一節第 4 項） */
const ROLES: Record<string, string> = {
  jb_hive_haul: '賣乾貨的攤主',
  jb_peach_night: '店長',
  jb_pod_cs: '店長',
  jb_overload_bar: '領班',
  jb_studio7: '導演',
  jb_denki_repair: '修理鋪的老闆',
  jb_night_market_dock: '胭脂堂的工頭',
  jb_forge_sparring: '教頭',
  jb_platform_guide: '管帶路生意的老婆婆',
  jb_uso_troupe: '舞台監督',
  jb_graveyard_cheer: '金星的隊長',
  jb_empire_hall: '午夜騎兵的領班',
  jb_blue_moon_motel: '旅館老闆',
}
/** 固定雇主的六份（不動） */
const FIXED: Record<string, string> = {
  jb_stitch_assistant: 'npc_fengfeng', jb_hanmu_doll: 'npc_monroe', jb_white_gloves: 'npc_chihaya', jb_rose_garage: 'npc_mara', jb_lulu_diner: 'npc_lulu', jb_calendar_studio: 'npc_maggie',
}

describe('M7-small-6（轉換器）：生成的雇主寫成 employer_role', () => {
  it('十三份：employer_role.title 是「角色：X（生成）」的 X，不寫 employer', () => {
    for (const [id, title] of Object.entries(ROLES)) {
      const j = jobOf(id)
      expect(j.employer, id).toBeUndefined()
      expect(j.employer_role?.title, id).toBe(title)
    }
  })

  it('十三份：階段二的雇主親密度 20、階段三 40（DOWNTIME 4.1a 的通則）', () => {
    for (const id of Object.keys(ROLES)) {
      const stages = jobOf(id).stages as Rec[]
      expect(stages[1]?.need?.affinity, `${id} 階段二`).toBe(20)
      if (stages.length > 2) expect(stages[2]?.need?.affinity, `${id} 階段三`).toBe(40)
    }
  })

  it('固定雇主的六份照舊：employer 是那位 NPC，沒有 employer_role', () => {
    for (const [id, npc] of Object.entries(FIXED)) {
      const j = jobOf(id)
      expect(j.employer, id).toBe(npc)
      expect(j.employer_role, id).toBeUndefined()
    }
  })

  it('job.unresolved.json 不再有「employer：角色：…（生成）」的 engine-gap', () => {
    const left = unresolved().filter((u) => u.kind === 'job' && u.class === 'engine-gap' && typeof u.text === 'string' && u.text.startsWith('employer：角色：'))
    expect(left.map((u) => u.id)).toEqual([])
  })

  it('十九份都過引擎的格式檢查（employer_role 的格式、employer 與 employer_role 不同時寫）', () => {
    const k = createKernel(allFeatures())
    for (const j of jobs()) expect(employerRoleProblems(j.employer_role), j.id).toEqual([])
    expect(k.content.validate('job', jobs())).toEqual([])
  })
})
