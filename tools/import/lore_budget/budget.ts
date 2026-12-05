// PROMPTS 9.6 預算試跑（IMP-5c）：把 out/lore_entry.json 放進引擎的世界書（features/lore 的 answerLore），
// 對幾個典型情境算「送出去幾條、幾個字、哪些 over_budget」。比對文字（scan）是照 PROMPTS 9.4 手組的：地點的名字、出場的人與勢力的名字。
import { readFileSync } from 'node:fs'
import { loreFeature, answerLore, LORE_CAPS } from '../../../engine/src/features/lore'
import { makeGame } from '../../../engine/src/testkit'

type Rec = Record<string, any>

interface Scenario { name: string; district?: string; subnet?: boolean; sink?: number; adult?: boolean; task?: string; scan: string }

const SCENARIOS: Scenario[] = [
  { name: '蜂巢：四號塔，阿蓮與何伯在場', district: 'hive', scan: '蜂巢 四號塔 天井市場 阿蓮 何伯 小麥 孤星連 緋櫻銀行' },
  { name: '四十二番街：琉璃宮，夢露與琥珀在場', district: 'kabuki42', scan: '四十二番街 番街 琉璃宮 半夢 夢露 琥珀 伊甸園 蜜糖會 人偶' },
  { name: '冠冕區：議事堂，緋櫻與星旗的人在場', district: 'crown', scan: '冠冕區 議事堂 緋櫻塔 緋櫻千歲 緋櫻正嗣 星旗 理事會 市警' },
  { name: '櫻町：劇場前，特攻姬與親衛隊', district: 'sakuramachi', scan: '櫻町 緋櫻劇場 千本通 特攻姬 鬼塚凜 親衛隊 戰姬 偶像' },
  { name: '舊港：夜市碼頭，胭脂堂與無宿眾', district: 'oldport', scan: '舊港 夜市碼頭 海棠樓 胭脂堂 無宿眾 拆體客 九姑 彈坑灣' },
  { name: '地下層：聖堂，牆語者與野良', district: 'under', scan: '地下層 聖堂 牆語者 野良 貓道 轉播站 粉牆' },
  { name: '網內：內海大街，蕾絲與粉牆', district: 'hive', subnet: true, scan: '內海 大街 蕾絲 粉牆 樂園島 暗礁 子網 化身 構裝' },
  { name: '成人路由：四十二番街，同上', district: 'kabuki42', adult: true, scan: '四十二番街 番街 琉璃宮 半夢 夢露 琥珀 伊甸園 蜜糖會 人偶' },
  { name: '沉溺 60：蜂巢，牆外的事', district: 'hive', sink: 60, scan: '蜂巢 粉牆 流竄 AI 妖精 牆外 絲 噓' },
  { name: '壞情況：一份請求同時提到十幾個名字', district: 'kabuki42', scan: '四十二番街 緋櫻 星旗 蜜腺 伊甸園 萬華鏡 胭脂堂 無宿眾 特攻姬 牆語者 素體教 阿蓮 夢露 琥珀 鬼塚凜 九姑 市警 鎮溺隊 內海 蕾絲 粉牆 抑制劑 偶像 女僕 契約' },
]

export function runTrial(entriesPath: string): Rec {
  const entries = JSON.parse(readFileSync(entriesPath, 'utf8')) as Rec[]
  const { game } = makeGame({ features: [loreFeature], content: [{ id: 'lore_trial', content: { lore_entry: entries as never } }] })
  const byId = new Map(entries.map((e) => [e.id as string, e]))
  const out: Rec[] = []
  for (const s of SCENARIOS) {
    const st = game.state
    st.location = { ...st.location, district: s.district as never, subnet: s.subnet ? ('trial_net' as never) : undefined } as never
    st.actors[st.pc!]!.sink = s.sink ?? 0
    const hits = answerLore(game.k, { state: st, task: s.task ?? 'narrate', target: s.task ?? 'narrate', adult: s.adult ?? false, scan: s.scan, budget: 12000, explain: true })
    const sent = hits.filter((h) => h.status === 'triggered' || h.status === 'constant')
    const over = hits.filter((h) => h.status === 'over_budget')
    const group = (h: { id: string }) => (byId.get(h.id)!.extensions.cpp.mode === 'district' ? 'region' : 'keyword')
    const chars = (xs: readonly { text: string }[]) => xs.reduce((n, x) => n + x.text.length, 0)
    const lenOf = (id: string) => (byId.get(id)!.content as string).length
    out.push({
      scenario: s.name,
      sent: sent.length,
      chars_region: chars(sent.filter((h) => group(h) === 'region')),
      chars_keyword: chars(sent.filter((h) => group(h) === 'keyword')),
      chars_total: chars(sent),
      over_budget: over.map((h) => `${h.id}（${byId.get(h.id)!.name}，${lenOf(h.id)} 字）`),
      gated: hits.filter((h) => h.status === 'gated').length,
      adult_skipped: hits.filter((h) => h.status === 'adult').length,
      sent_ids: sent.map((h) => `${h.id}:${byId.get(h.id)!.name}（${h.text.length}）`),
    })
  }
  return { caps: LORE_CAPS, entries: entries.length, scenarios: out }
}
