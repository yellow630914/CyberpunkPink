// 不變式（待編號）：0is（dev/work/0is.md 第三節；dev/adr/0119）。資料要重建 pack.json 才會綠（python3 -I tools/import/quests.py && python3 -I tools/import/build_all.py）。
//  正式包原本有 58 個任務點的成人場景只留在 design_note（轉換器沒認得寫法或名字）。接上之後：54 個任務點、60 處帶 adult_scene（0dp-1：fc_hizakura ⑤ 拆成三組，56 個、62 處）；
//  例外 4 個（ntr_club 3 設計寫明不開；rg_ako 2、rg_lounge 2、fc_eden 2 是委託副本，場景是委託內容的目標）。
//  這一場的臨時對象（$a～$d）寫在同一處的 cast；整包載入沒有錯誤，questWarnings 沒有「全關掉之後，結局走不到」。
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it, vi } from 'vitest'
import { Game } from '../../src'
import { RULES_PACK } from '../../data'
import { allFeatures } from '../../src/features'
import { allQuestProblems, questWarnings } from '../../src/features/quest/check'

vi.setConfig({ testTimeout: 180_000 })

type Rec = Record<string, any>
const FORMAL = JSON.parse(readFileSync(fileURLToPath(new URL('../../packs/base/pack.json', import.meta.url)), 'utf8')) as { content: Record<string, Rec[]> }
const quest = (id: string) => FORMAL.content.quest!.find((q) => q.id === id)!
const node = (qid: string, nid: string) => quest(qid).nodes.find((n: Rec) => n.id === nid)!

/** 接上的 56 個任務點：'node' 是任務點自己帶，其餘是帶場景的選項的 label（一條路徑上最多一個）。 */
const CONNECTED: Record<string, string[]> = {
  'pth_performer/1': ['戴晶片上班'],
  'pth_performer/3b': ['留下接待'],
  'cp_shiori/5': ['node'],
  'ntr_ray/4a': ['一起進去，三個人做愛', '在沙發上看他們做愛，被奈奈叫過去後，三個人一起做愛'],
  'ntr_kuga/4a': ['陪她上去，三個人做愛', '在客廳等'],
  'ntr_club/3a': ['一起上樓，三個人做愛', '坐在扶手椅上看，被詩織叫過去後三個人一起做愛'],
  'rg_mommy/4': ['讓他繼續睡下去'],
  'rg_bigsis/4': ['讓牠替你排好一週的行程'],
  'rg_tail/3b': ['兩個一起'],
  'rg_excuse/4': ['接受'],
  'rg_everyone/6': ['讓牠唱完'],
  'rg_treat/4': ['替牠討最後一筆，好好談', '替牠討最後一筆，施壓'],
  'rg_silk/4': ['讓牠用線把你綁住'],
  'rg_thorn/4': ['站在荊棘小姐那邊'],
  'rg_majesty/4a': ['node'],
  'rg_lock/4': ['請牠讓你進門'],
  'rg_signet/4': ['讓牠在你背上落一次款'],
  'rg_alleyes/4': ['給牠看一樣你藏的東西'],
  'rg_onair/5': ['自己站進燈裡'],
  'rg_hush/5': ['讓牠成為你的耳語'],
  'rg_haze/4': ['把配方散出去'],
  'rg_roam/4': ['跟著車隊走一趟'],
  'rg_newissue/4': ['讓畫裡的事發生'],
  'rg_onemore/5': ['把一群人養熟'],
  'rg_hands/4': ['留在水裡八個小時'],
  'rg_curio/3a': ['node'],
  'rg_awoo/3a': ['node'],
  'rg_unfinished/3a': ['node'],
  'rg_either/3a': ['node'],
  'rg_july/2a': ['node'],
  'rg_unit07/3a': ['node'],
  'rg_hiss/3a': ['node'],
  'rg_next/3a': ['node'],
  'rg_xian/2b': ['node'],
  'rg_absolve/2a': ['node'],
  'rg_headmaid/3a': ['node'],
  'rg_encore/3a': ['node'],
  'rg_outlaw/2c': ['node'],
  'rg_outlaw/2e': ['node'],
  'rg_firstsight/3b': ['node'],
  'rg_paladin/3a': ['node'],
  'rg_purify/3a': ['node'],
  'rg_justice/3b': ['node'],
  'rg_atelier/3a': ['node'],
  'rg_queen/3a': ['node'],
  // 0dp-1：⑤ 拆成每人一組，場景對象是被試的那一位（固定 NPC，沒有 cast）
  'fc_hizakura/5b': ['誘惑她'],
  'fc_hizakura/5c': ['誘惑他'],
  'fc_hizakura/5d': ['誘惑他'],
  'fc_nectar/2': ['接受流動體驗'],
  'fc_nightingale/2a': ['讓它留客'],
  'fc_eden/2a': ['試用的接待'],
  'fc_blackspring/2b': ['走進格窗的另一邊'],
  'fc_chrome/2': ['接受，加入她們的多人場景', '拒絕，不接上她們的同步'],
  'fc_whisper/3': ['接受'],
  'fc_banquet/2': ['對不知情的客人下手', '找一位收錢的「捐獻者」'],
  'bq_mashiro/bq_mashiro_2': ['不用口令，只用名字叫她'],
}

/** 例外：設計書提到成人場景、轉出來不帶 adult_scene 的任務點與理由。 */
const EXCEPTIONS: Record<string, string> = {
  'ntr_club/3': '設計寫明主角不在場的兩個走法不寫 adult_scene（她上樓之後用 later 交代）',
  'rg_ako/2': '委託副本：場景是委託內容 rg_ako_c_standin 的目標（goal.kind scene）',
  'rg_lounge/2': '委託副本：場景是委託內容 rg_lounge_c_guest 的目標（goal.kind scene）',
  'fc_eden/2': '委託副本：場景是委託內容 fc_eden_c_member 的目標（goal.kind scene）',
}

/** 這一場的臨時對象（cast）：照設計書的登場（沒寫登場的是不限條件）。 */
const CASTS: Record<string, unknown> = {
  'pth_performer/1 戴晶片上班': [{ role: 'a' }],
  'pth_performer/3b 留下接待': [{ role: 'a', gen: { occupation: '主管' } }],
  'rg_everyone/6 讓牠唱完': [{ role: 'a' }, { role: 'b' }, { role: 'c' }, { role: 'd' }],
  'fc_nectar/2 接受流動體驗': [{ role: 'a', gen: { gender: 'trans_f' } }],
  'fc_nightingale/2a 讓它留客': [{ role: 'a', gen: { gender: 'female' } }],
  'fc_eden/2a 試用的接待': [{ role: 'b' }],
  'fc_blackspring/2b 走進格窗的另一邊': [{ role: 'b', gen: { gender: 'female' } }],
  'fc_chrome/2 接受，加入她們的多人場景': [{ role: 'a', gen: { gender: 'female' } }, { role: 'b', gen: { gender: 'female' } }],
  'fc_chrome/2 拒絕，不接上她們的同步': [{ role: 'a', gen: { gender: 'female' } }, { role: 'b', gen: { gender: 'female' } }],
  'fc_whisper/3 接受': [{ role: 'a', gen: { gender: 'female' } }],
  'fc_banquet/2 對不知情的客人下手': [{ role: 'a' }],
  'fc_banquet/2 找一位收錢的「捐獻者」': [{ role: 'b' }],
}

/** 場景規格的寫法（設計書的簡寫、物件寫法、同上）。 */
const SPEC = /adult_scene`?\s*(?:[：:]\s*(?:`?(?:always|success|fail)|\{|when)|同上)/

function holders(): Array<{ key: string; label: string | null; scene: Rec; cast?: Rec[] }> {
  const out: Array<{ key: string; label: string | null; scene: Rec; cast?: Rec[] }> = []
  for (const q of FORMAL.content.quest!) {
    for (const n of q.nodes as Rec[]) {
      const key = `${q.id}/${n.id}`
      if (n.adult_scene) out.push({ key, label: null, scene: n.adult_scene, ...(n.cast ? { cast: n.cast } : {}) })
      for (const o of (n.options ?? []) as Rec[]) if (o.adult_scene) out.push({ key, label: o.label, scene: o.adult_scene, ...(o.cast ? { cast: o.cast } : {}) })
    }
  }
  return out
}

describe('0is：任務的成人場景接上（資料）', () => {
  it('56 個任務點、62 處帶 adult_scene（任務點自己帶的與帶場景的選項照上表）', () => {
    expect(Object.keys(CONNECTED)).toHaveLength(56)
    expect(Object.values(CONNECTED).flat()).toHaveLength(62)
    for (const [key, labels] of Object.entries(CONNECTED)) {
      const [qid, nid] = key.split('/') as [string, string]
      const n = node(qid, nid)
      expect(n, key).toBeTruthy()
      if (labels[0] === 'node') {
        expect(n.adult_scene, `${key} 任務點的場景`).toBeTruthy()
        expect(((n.options ?? []) as Rec[]).filter((o) => o.adult_scene), `${key} 任務點帶了，選項就不帶`).toEqual([])
      } else {
        expect(n.adult_scene, `${key} 任務點不帶`).toBeUndefined()
        const got = ((n.options ?? []) as Rec[]).filter((o) => o.adult_scene).map((o) => o.label)
        for (const l of labels) expect(got, `${key} 選項「${l}」`).toContain(l)
      }
    }
  })

  it('例外 4 個：任務點與選項都不帶 adult_scene；design_note 留著設計書的那一段', () => {
    for (const key of Object.keys(EXCEPTIONS)) {
      const [qid, nid] = key.split('/') as [string, string]
      const n = node(qid, nid)
      expect(n.adult_scene, key).toBeUndefined()
      expect(((n.options ?? []) as Rec[]).filter((o) => o.adult_scene), key).toEqual([])
      expect(String(n.design_note ?? ''), key).toContain('adult_scene')
    }
  })

  it('除了例外，沒有任務點的 design_note 或玩家文字還留著場景規格（設計書寫了、轉出來沒帶的就是漏接）', () => {
    const left: string[] = []
    for (const q of FORMAL.content.quest!) {
      for (const n of q.nodes as Rec[]) {
        const key = `${q.id}/${n.id}`
        if (SPEC.test(String(n.design_note ?? '')) && !EXCEPTIONS[key]) left.push(`${key} design_note`)
        if (SPEC.test(String(n.text ?? ''))) left.push(`${key} text`)
        for (const o of (n.options ?? []) as Rec[]) for (const br of ['success', 'fail']) if (SPEC.test(String(o[br]?.text ?? ''))) left.push(`${key} 選項「${o.label}」${br}`)
      }
    }
    expect(left).toEqual([])
  })

  it('這一場的臨時對象：circles 的 $a～$d 每一位都寫在同一處的 cast，cast 照設計書的登場', () => {
    const got: Record<string, unknown> = {}
    const bad: string[] = []
    for (const h of holders()) {
      const tokens = [...new Set([...(h.scene.with ?? []), ...((h.scene.circles ?? []) as string[][]).flat()].filter((t: string) => t.startsWith('$') && t !== '$pc'))]
      const roles = (h.cast ?? []).map((c) => `$${c.role}`)
      if ([...tokens].sort().join() !== [...roles].sort().join()) bad.push(`${h.key} ${h.label ?? '（任務點）'}：場景 ${tokens.join('、')}，cast ${roles.join('、')}`)
      if (h.cast) got[`${h.key} ${h.label ?? '（任務點）'}`] = h.cast
    }
    expect(bad).toEqual([])
    expect(got).toEqual(CASTS)
  })

  it('整包照 strict 載入，任務的載入檢查 0 個錯誤；questWarnings 沒有「全關掉之後，結局走不到」', () => {
    const g = new Game({ features: allFeatures(), content: [{ id: 'rules', content: RULES_PACK.content }, { id: 'base', content: FORMAL.content }] as never, strict: true, ai: { ai: 0 } } as never)
    g.newGame({ seed: 1 })
    expect(allQuestProblems(g.k)).toEqual([])
    const lines = new Set(Object.keys(CONNECTED).map((k) => k.split('/')[0]!))
    const bad = questWarnings(g.k).filter((w) => /全關掉之後/.test(w) && [...lines].some((l) => w.includes(l)))
    expect(bad).toEqual([])
  })
})
