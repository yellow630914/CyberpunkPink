// M7-skill-mech-a 給轉換器的驗收（pending；交給轉換器的負責人，dev/work/M7-skill-mech-a.md 第 5 節）。
// 引擎這一半已經做完（dev/adr/0058）：牽著走、咬牙忍住、開震動的延伸寫得出（IMP-28 IP3），看對象的四種場景條件（DOC-NL-1 NL1-3）、
// 帶著服裝的條件 has_outfit（IMP-28 IP2、DOC-NL-1 NL1-6）都有了。這裡驗轉換器的產出（tools/import/out/night-skill.pack.json）照下面寫。
// 轉換器改完、重跑之後這個檔全綠，搬到 tests/data/。
//
// 要做的（tools/import/night_skills.py、dict/night_skill_scenes.json；細節見工單）：
// - dict outside：牽著走、咬牙忍住、開震動三列從 outside_gaps 搬到 outside（cells 照 NIGHT_LESSONS 延伸表份量欄開頭的數字）。
// - 借過一下、抱緊、蹭蹭：效果欄「用的時候看對象」那一句寫成 scene.needs（DOC-NL-1 T8；dict link_extras 的 covers）。
// - 變身、換成你喜歡的：學習條件寫 has_outfit（NIGHT_LESSONS 的句子由文件代理改，見工單；轉換器照這裡的形狀）。

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { CORE_PACK } from '../../data'
import { Game } from '../../src'
import { allFeatures } from '../../src/features'
import { runCli } from '../../scripts/check-pack'

type Rec = Record<string, unknown>
const ROOT = fileURLToPath(new URL('../../../', import.meta.url))
const ENGINE = fileURLToPath(new URL('../../', import.meta.url))
const PACK_PATH = `${ROOT}tools/import/out/night-skill.pack.json`
/**
 * 0ew-3 起載入時多兩句「入口在守衛視線裡」（fixer/reach.ts 的 sightWarnings；SITES 12.5 節、COMMISSIONS 第 9 節）：
 * 暫定世界（engine/data 的 BASE_PACK，--fill-legacy 補進來的就是它）有兩張圖的入口進圖那一格真的在守衛看得到的地方——
 * map_office_small 的二樓窗（E1）落地那一格就在主管室門口（G1）旁邊、map_club 的正門（E4）裡面就站著正門的守衛（G2）。
 * 改資料屬於 0ew-4；改完之後這兩句會消失，這裡跟著改回 0 個警告。
 */
const SIGHT_WARNINGS_0EW4 = ['special_map/map_office_small：圖頁 office 的入口 E1 在 G1 的視線裡', 'special_map/map_club：圖頁 dance 的入口 E4 在 G2 的視線裡']
const DICT_PATH = `${ROOT}tools/import/dict/night_skill_scenes.json`

const pack = (): { content: { night_skill: Rec[] } } => JSON.parse(readFileSync(PACK_PATH, 'utf8'))
const skill = (id: string): Rec => {
  const s = pack().content.night_skill.find((x) => x.id === id)
  if (!s) throw new Error(`轉換器的產出沒有 ${id}`)
  return s
}
const sceneOf = (id: string): Rec => skill(id).scene as Rec
const requiresOf = (id: string): Rec[] => (((skill(id).requires as Rec | undefined)?.conditions as Rec[] | undefined) ?? [])
/** 去掉 text（轉換器照原句寫，這裡不鎖句子） */
const bare = (c: Rec): Rec => {
  const { text: _t, ...rest } = c
  return Array.isArray(rest.of) ? { ...rest, of: (rest.of as Rec[]).map(bare) } : rest
}

describe('M7-skill-mech-a（轉換器）：延伸的三列寫得出了（IMP-28 IP3）', () => {
  it('牽著走：現實的主動，2 行每場 1 次，近身、這一場過載過的敵人，制伏 +4（DATA 3.1 的範例）', () => {
    const o = skill('nt_rel_leash_3').outside as Rec
    expect(o).toMatchObject({
      cap: 2, kind: 'active', cells: 2,
      use: { ap: 2, per_fight: 1 },
      meat: { target: 'enemy', range: [1, 1], needs: { overloaded: 'battle' }, do: [{ op: 'subdue', bonus: 4 }] },
    })
    expect(o.net ?? null).toBeNull()
  })

  it('咬牙忍住：內海的反應，每場 1 次，0 行；勸降（檢定標籤 persuade）對你擲時 DC +6', () => {
    const o = skill('nt_grit').outside as Rec
    expect(o).toMatchObject({
      cap: 3, kind: 'reaction', cells: 3.5,
      use: { ap: 0, per_fight: 1 },
      net: { trigger: { on: 'checked', who: 'self', if: 'persuade' }, react: { dc: 6 } },
    })
    expect(o.meat ?? null).toBeNull()
  })

  it('開震動：內海的反應，每場 1 次，0 行；受到快感類傷害（pleasure）的那一下 −8', () => {
    const o = skill('nt_vibe').outside as Rec
    expect(o).toMatchObject({
      cap: 2, kind: 'reaction', cells: 2,
      use: { ap: 0, per_fight: 1 },
      net: { trigger: { on: 'damaged', who: 'self', type: 'pleasure' }, react: { damage: -8 } },
    })
    expect(o.meat ?? null).toBeNull()
  })

  it('dict：三列在 outside、不在 outside_gaps', () => {
    const d = JSON.parse(readFileSync(DICT_PATH, 'utf8')) as { outside: Record<string, Rec>; outside_gaps: Record<string, Rec> }
    const gapIds = Object.values(d.outside_gaps).map((v) => v.id)
    const outIds = Object.values(d.outside).map((v) => v.id)
    for (const id of ['nt_rel_leash_3', 'nt_grit', 'nt_vibe']) {
      expect(gapIds).not.toContain(id)
      expect(outIds).toContain(id)
    }
  })
})

describe('M7-skill-mech-a（轉換器）：用的時候看對象寫成 scene.needs（DOC-NL-1 NL1-3、T8）', () => {
  it('借過一下：對方最喜歡的人不是你，或對方是契約人', () => {
    expect(sceneOf('nt_rel_cutin_5').needs).toEqual([{ kind: 'any', of: [{ kind: 'scene_vs_favorite', is: 'not_me' }, { kind: 'scene_vs_contracted' }] }])
  })

  it('抱緊：自己或對方的體型是豐滿', () => {
    expect(sceneOf('nt_body_clasp_1').needs).toEqual([{ kind: 'any', of: [{ kind: 'look', field: 'build', value: '豐滿' }, { kind: 'scene_vs_look', field: 'build', value: '豐滿' }] }])
  })

  it('蹭蹭：自己或對方有獸化改造', () => {
    expect(sceneOf('nt_body_nuzzle_2').needs).toEqual([{ kind: 'any', of: [{ kind: 'beast' }, { kind: 'scene_vs_beast' }] }])
  })
})

describe('M7-skill-mech-a（轉換器）：帶著服裝的學習條件（IMP-28 IP2、DOC-NL-1 NL1-6）', () => {
  it('變身：帶著魔法少女風格的服裝，或帶 magical_girl 標籤的道具（閃亮亮）', () => {
    expect(requiresOf('nt_costume_transform_3').map(bare)).toEqual([{ kind: 'any', of: [{ kind: 'has_item', tag: 'magical_girl' }, { kind: 'has_outfit', style: 'magical_girl' }] }])
  })

  it('換成你喜歡的：背包裡另外帶著一件服裝（穿著的那件也算服裝，所以是兩件）', () => {
    expect(requiresOf('nt_costume_your_style_4').map(bare)).toEqual([{ kind: 'has_outfit', min: 2 }])
  })
})

describe('M7-skill-mech-a（轉換器）：寫出來的引擎收得下', () => {
  it('scene.needs 與學習條件的每一條，條件登記表的格式檢查都沒有問題（場景的 needs 載入時不查條件細節，這裡補查）', () => {
    const g = new Game({ features: allFeatures(), content: [CORE_PACK] })
    const problems: string[] = []
    for (const s of pack().content.night_skill) {
      const needs = ((s.scene as Rec | undefined)?.needs as Rec[] | undefined) ?? []
      needs.forEach((c, i) => problems.push(...g.k.conditions.validate(c, `${String(s.id)}.scene.needs[${i}]`)))
      const req = ((s.requires as Rec | undefined)?.conditions as Rec[] | undefined) ?? []
      req.forEach((c, i) => problems.push(...g.k.conditions.validate(c, `${String(s.id)}.requires.conditions[${i}]`)))
    }
    expect(problems).toEqual([])
  })

  it('check-pack（--fill-legacy）0 錯；警告只有暫定世界入口在守衛視線裡那兩句（0ew-4 改資料後是 0）：outside 的 meat、net 照技能的寫法查（checkAbilities）', () => {
    const r = runCli(['--fill-legacy', '--compact', PACK_PATH], ENGINE)
    const report = JSON.parse(r.stdout) as { errorCount: number; warningCount: number; errors: Array<{ msg: string }>; warnings: Array<{ msg: string }> }
    expect(report.errors.map((e) => e.msg)).toEqual([])
    expect(report.warnings.map((w) => w.msg)).toEqual(SIGHT_WARNINGS_0EW4)
    expect([report.errorCount, report.warningCount, r.code]).toEqual([0, SIGHT_WARNINGS_0EW4.length, 0])
  })
})
