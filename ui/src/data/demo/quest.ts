import type { Change, ContentEntry } from '@engine/src'
import { storyFlag } from '@engine/src/features/quest'
import { blockIdOf, markerOfFacility } from './world'
import { DEMO_OWN_FRAME } from './mech'

/**
 * 示意世界包的任務線部分（M6-ui-quest；dev/work/M6-ui-quest.md 第 7 項）：三條線，整份是資料，沒有規則。
 *   oth_demo_hebo　何伯的鑰匙：npc 開頭（何伯的樓長室）→ story → check → choice（一個選項接 combat）→ 互斥的兩條路 → 結局（mech_grant）；
 *     另帶 counters、feed、later、一個任務點的 dress（紅圍巾，鎖到這一點結束）與一個 5 天的期限（剩 3 天起日誌標紅）。
 *   oth_demo_lian　阿蓮的訂貨：block 開頭（走進阿蓮雜貨，彈出開頭那一幕「接下來／現在不管」）。和「何伯的鑰匙」的檢定點在同一格，示範一格兩條線。
 *   oth_demo_board　牆報的零工：board 開頭（天井市場的牆報板）。
 * 示意模式的選項「示意任務線」才會把三條線的開頭打開（開頭的條件是旗標 oth_demo_on；內容本身一直在包裡，載入檢查照跑）。
 */
type Rec = Record<string, unknown>

export const DEMO_QUEST_ON = 'oth_demo_on'
export const DEMO_QUEST_HEBO = 'oth_demo_hebo'
export const DEMO_QUEST_LIAN = 'oth_demo_lian'
export const DEMO_QUEST_BOARD = 'oth_demo_board'
export const DEMO_SCARF = 'it_demo_scarf'

const TOWER = blockIdOf('hive', '四號塔')
const MARKET = blockIdOf('hive', '天井市場')
const mk = (block: string, id: string): string => {
  const m = markerOfFacility(block, id)
  if (!m) throw new Error(`示意包：${block} 找不到設施 ${id}。`)
  return m
}

const at = (block: string, facility?: string): Rec => ({ where: 'block', block, ...(facility ? { facility: mk(block, facility) } : {}) })
const GATE = { flags: [DEMO_QUEST_ON] }

const hebo: Rec = {
  id: DEMO_QUEST_HEBO, title: '何伯的鑰匙', line: 'other',
  summary: '樓長何伯想把一串備用鑰匙交給你，順便託你去天井市場把一件事談妥。',
  start: { kind: 'npc', npc: 'npc_hebo', where: at(TOWER, 'hebo'), requires: GATE, text: '何伯在樓長室裡招手：「有串備用鑰匙，想請你幫個忙。」' },
  nodes: [
    {
      id: 'key', title: '領備用鑰匙', kind: 'story', at: at(TOWER, 'hebo'),
      text: '何伯把一串舊鑰匙放在你手心。',
      success: {
        text: '鑰匙很沉，上面貼著三個褪色的樓層標籤。', set_flags: ['oth_demo_key'], counters: { truth: 1 }, xp: 10,
        feed: { who: 'npc_hebo', as: 'witness', text: '樓長把一串舊鑰匙交給了新來的住戶。', delay_hours: 2 },
      },
    },
    {
      id: 'lock', title: '把價錢談妥', kind: 'check', at: at(MARKET, 'alian'), requires: { flags: ['oth_demo_key'], counters: { truth: { min: 1 } } },
      text: '阿蓮雜貨的老闆娘不肯鬆口，得好好談。',
      check: { attr: 'charm', skill: 'negotiate', dc: 10 },
      deadline: { kind: 'days', from: 'oth_demo_key', days: 5, on_expire: { close: true } },
      success: { text: '她嘆了口氣，把價錢往下壓了一半。', set_flags: ['oth_demo_deal'] },
    },
    {
      id: 'gate', title: '穿過市場後門', kind: 'choice', at: at(MARKET), requires: { flags: ['oth_demo_deal'] },
      text: '後門口蹲著一隻守夜的野狗。',
      dress: { by: 'npc_hebo', until: 'node', quest: DEMO_QUEST_HEBO, node: 'gate', items: [{ item: DEMO_SCARF }], reason: '何伯要你圍上樓裡的紅圍巾，守門的人才認得。' },
      options: [
        { label: '硬闖過去', text: '不繞路，直接闖。', combat: { foes: [{ en: 'en_nora_hound' }] }, success: { text: '野狗夾著尾巴跑了。', set_flags: ['oth_demo_gate'] } },
        { label: '從後巷繞', text: '多走一段，不驚動牠。', success: { text: '你貼著牆根繞了過去。', set_flags: ['oth_demo_gate'] } },
      ],
    },
    {
      id: 'loud', title: '當眾宣布', kind: 'story', at: at(TOWER, 'rooftop'), requires: { flags: ['oth_demo_gate'] },
      text: '在晾衣場上把事情講給所有人聽。',
      success: { text: '整棟樓都聽到了。', set_flags: ['oth_demo_loud'], counters: { wall: 1, hizakura: -1 }, later: { after_hours: 24, npc: 'npc_hebo', life: '何伯把天井的事講給整棟樓聽。' } },
    },
    {
      id: 'quiet', title: '悄悄交代', kind: 'story', at: at(TOWER, 'rooftop'), requires: { flags: ['oth_demo_gate'] },
      text: '只和小麥一個人說。',
      success: { text: '只有你們兩個知道。', set_flags: ['oth_demo_quiet'], counters: { contract: 1 } },
    },
    {
      id: 'finale', title: '把鑰匙還回去', kind: 'story', at: at(TOWER, 'rooftop'), requires: { flags_any: ['oth_demo_loud', 'oth_demo_quiet'], counters_any: [{ wall: { min: 1 } }, { hizakura: { max: -1 } }, { contract: { min: 1 } }] },
      text: '事情辦完了，只剩鑰匙。',
      success: { text: '何伯收下鑰匙，說樓下停著一具舊機甲，歸你了。', complete: 'good' },
    },
  ],
  exclusive: [['oth_demo_loud', 'oth_demo_quiet']],
  endings: [
    { id: 'good', title: '樓長的謝禮', summary: '何伯把樓下的舊機甲留給了你。', reward: { effects: [{ kind: 'mech_grant', frame: DEMO_OWN_FRAME, pilot: 'pc', where: 'yard' }] } },
  ],
}

const lian: Rec = {
  id: DEMO_QUEST_LIAN, title: '阿蓮的訂貨', line: 'other', summary: '阿蓮有一箱貨要送到樓上。',
  start: { kind: 'block', block: MARKET, facility: mk(MARKET, 'alian'), requires: GATE, text: '阿蓮探出頭：「有一箱貨，能幫我送上樓嗎？」' },
  nodes: [{ id: 'carry', title: '把貨交給她', kind: 'story', at: at(MARKET, 'alian'), text: '一箱罐頭。', success: { text: '貨交出去了。', complete: 'done' } }],
  endings: [{ id: 'done', title: '送到了' }],
}

const board: Rec = {
  id: DEMO_QUEST_BOARD, title: '牆報的零工', line: 'other', summary: '牆報板上徵人幫忙搬貨。',
  start: { kind: 'board', block: MARKET, text: '徵人：搬貨一晚，管一碗麵。', requires: GATE },
  nodes: [{ id: 'move', title: '搬貨', kind: 'story', at: at(MARKET), text: '搬了一晚的貨。', success: { text: '你吃到了那碗麵。', complete: 'done' } }],
  endings: [{ id: 'done', title: '搬完了' }],
}

const item: Rec[] = [
  { id: DEMO_SCARF, name: '樓裡的紅圍巾', desc: '住戶才有的紅圍巾，守門的人看得懂。', category: 'accessory', grade: 1, size: 0, legal: 'free', tags: ['acc:neck'], weight: 0.1, price: 0 },
]

/**
 * 開頭的旗標 oth_demo_on 由開局選項寫（changes），但引擎的載入檢查要求「被讀的旗標有地方寫得出來」：
 * 這裡放一件永遠擲不中（機率 0）的開關事件，資料上寫得出那個旗標；它不會在遊戲裡出現。
 */
const event_scope: Rec[] = [{ id: 'demo_switch', triggers: { demo_switch: 0 }, cooldown_hours: 0, repeat_days: 0, lost: 'drop', roller: 'pc' }]
const event: Rec[] = [{
  id: 'ev_demo_quest_on', scope: 'demo_switch', triggers: ['demo_switch'], category: 'favor', text: '示意任務線的開關。',
  options: [{ id: 'ok', text: '好。', outcomes: { any: [{ kind: 'flag', key: storyFlag(DEMO_QUEST_ON), value: true }] } }],
}]

export function questContent(): Record<string, ContentEntry[]> {
  return { quest: [hebo, lian, board], item, event_scope, event } as unknown as Record<string, ContentEntry[]>
}

/** 開新局的選項「示意任務線」：立起開頭的旗標（story: 前綴由引擎的 storyFlag 加） */
export function demoQuestChanges(): Change[] {
  return [{ op: 'flag', key: storyFlag(DEMO_QUEST_ON), value: true } as unknown as Change]
}
