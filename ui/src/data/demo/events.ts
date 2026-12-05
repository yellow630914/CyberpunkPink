import type { ContentPack } from '@engine/src'
import { storyCounterKey } from '@engine/src'
import { CORE_PACK } from '@engine/data'
import { coreRow } from './core'

/**
 * 示意世界包的事件部分：兩個範圍（街頭、交通）與幾件示意的街頭事件。
 * 機率、冷卻、成功率都是資料，由引擎的導演與事件視窗執行；這裡只是內容。之後的介面工單再往裡加。
 *
 * 吉祥物（M7-engine-followups-6）：規則表的故事計數器 mascot（IMP-17／AUDIT-events E28）在有任務線的世界裡要有人推、有人讀，
 * 否則載入檢查會警告（DATA 14.12）；示意包本來就照顧每一個計數器（何伯的鑰匙推、讀 wall、hizakura、contract、truth），這裡補第五個：
 * 一件照 EVENTS_CITY 吉祥物一節新寫法的樣本（回頭看＝目擊 +1；目擊 3 以上才有的選項讀計數器）。
 * 示意包把吉祥物範圍的機率關成 0：樣本只給編輯器與載入檢查看，不在示意局裡擲（很多測試在走路、搭車，固定種子的結果不受影響）。
 *
 * 流竄 AI 的親近（M7-red-sweep；IMP-19 把 QUESTS「流竄 AI 的線」每條一個 rogue_<id> 加進規則表 counters.json）：照 dev/adr/0042 第三節，
 * 示意包補一件樣本推它、讀它——一個選項把規則表裡每一個 rogue_ 開頭的計數器各 +1，一個選項讀它們（任一個到 3）。同樣放在機率 0 的吉祥物範圍，
 * 不在示意局擲。之後規則表再加 rogue_ 計數器會自動被涵蓋；別種新的計數器照舊要手補（「資料檢查沒有警告」會紅，這正是它要抓的）。
 */
const cash = (amount: number) => ({ kind: 'cash', amount })
const flag = (key: string) => ({ kind: 'flag', key, value: true })

export function eventContent(): NonNullable<ContentPack['content']> {
  // 兩個範圍用 engine/data 的 street、transit 為底，只換示意要的機率、冷卻、擲骰的人（其餘的觸發點與上限照核心）；mascot 照核心、機率全關（見檔頭）
  const coreTriggers = (id: string): Record<string, number> => (coreRow('event_scope', id).triggers ?? {}) as Record<string, number>
  const event_scope = [
    { ...coreRow('event_scope', 'street'), triggers: { ...coreTriggers('street'), walk: 0.22, enter_block: 0.08 }, cooldown_hours: 1, repeat_days: 0, roller: 'pc' },
    { ...coreRow('event_scope', 'transit'), triggers: { ...coreTriggers('transit'), transit_stop: 0.3, transit_wait: 0.2 }, repeat_days: 0, roller: 'pc' },
    { ...coreRow('event_scope', 'mascot'), triggers: Object.fromEntries(Object.keys(coreTriggers('mascot')).map((t) => [t, 0])) },
  ]
  const sighting = { kind: 'counters', values: { mascot: 1 } }
  const rogue = ((CORE_PACK.content as Record<string, Array<{ id: string }>> | undefined)?.counter ?? []).map((c) => c.id).filter((id) => id.startsWith('rogue_'))
  const event = [
    {
      id: 'ev_street_tout', scope: 'street', triggers: ['walk'], category: 'trouble',
      text: '一個瘦高的男人貼過來，壓低聲音說「要不要看點好貨」，手已經搭上你的袖口。',
      options: [
        { id: 'pay', text: '塞他 C$20 打發走。', need: { kind: 'money', wallet: 'cash', min: 20 }, show_locked: '你身上的現金不到 C$20。', outcomes: { any: [cash(-20)] } },
        { id: 'push', text: '甩開他的手，直接走過去。', check: ['intimidate', 'resolve', 'easy'], outcomes: { critical: [flag('tout_afraid')], success: [], fail: [cash(-10)], fumble: [cash(-30)] } },
        { id: 'ignore', text: '裝作沒聽見。', outcomes: { any: [] } },
      ],
    },
    {
      id: 'ev_street_stall', scope: 'street', triggers: ['enter_block'], category: 'favor',
      text: '路邊的攤子冒著熱氣，老闆朝你揮了揮勺子：「剛起鍋的，來一碗？」',
      options: [
        { id: 'buy', text: '坐下來吃一碗（C$8）。', need: { kind: 'money', wallet: 'cash', min: 8 }, show_locked: '你身上的現金不到 C$8。', outcomes: { any: [cash(-8), { kind: 'time', hours: 0.25 }] } },
        { id: 'chat', text: '站著聊兩句，順便打聽消息。', check: ['negotiate', 'charm', 'normal'], outcomes: { critical: [flag('stall_tip'), cash(15)], success: [flag('stall_tip')], fail: [], fumble: [] } },
        { id: 'leave', text: '揮揮手走開。', outcomes: { any: [] } },
      ],
    },
    {
      id: 'ev_transit_pickpocket', scope: 'transit', triggers: ['transit_stop'], category: 'trouble',
      text: '車廂擠得轉不過身。有人貼得太近，你感覺到外套的口袋被輕輕勾了一下。',
      options: [
        { id: 'grab', text: '一把抓住那隻手。', check: ['streetwise', 'intellect', 'normal'], outcomes: { critical: [cash(20)], success: [], fail: [cash(-25)], fumble: [cash(-50)] } },
        { id: 'move', text: '側身擠開，換個位置。', check: ['athletics', 'body', 'easy'], outcomes: { success: [], critical: [], fail: [cash(-15)], fumble: [cash(-15)] } },
        { id: 'ignore', text: '假裝沒發現。', outcomes: { any: [cash(-20)] } },
      ],
    },
    {
      id: 'ev_transit_busker', scope: 'transit', triggers: ['transit_wait'], category: 'rumor',
      text: '月台上有人抱著三味線彈唱，腳邊的帽子裡只有幾枚零錢。',
      options: [
        { id: 'tip', text: '丟 C$5 進帽子，聽完一首。', need: { kind: 'money', wallet: 'cash', min: 5 }, show_locked: '你身上的現金不到 C$5。', outcomes: { any: [cash(-5), flag('busker_heard')] } },
        { id: 'pass', text: '點個頭，繼續等車。', outcomes: { any: [] } },
      ],
    },
    {
      // 三個人的成人場景（M4-ui-scene）：兩位登場角色加主角一圈（完整版才展開成一圈三個人；精簡版只展開一個、另一位收成旁邊的圈）
      id: 'ev_street_trio', scope: 'street', triggers: ['enter_block'], category: 'favor', adult: true,
      text: '二樓包廂的門半掩著，裡頭兩個你認識的人朝你招手：「別站著，進來坐。」',
      cast: [{ role: 'a', gen: { kind: 'citizen', name: '兩位熟客之一' } }, { role: 'b', gen: { kind: 'citizen', name: '兩位熟客之二' } }],
      options: [
        { id: 'in', text: '推門進去。', outcomes: { any: [] }, adult_scene: { when: 'always', gate: 'fixed', nature: 'mutual', role: 'none', goal: 'none', circles: [['$pc', '$a', '$b']], tags: [] } },
        { id: 'no', text: '笑著搖頭，往樓下走。', outcomes: { any: [] } },
      ],
    },
    {
      // 吉祥物的樣本（見檔頭）：示意包的吉祥物範圍機率是 0，不會在示意局出現
      id: 'ev_mascot_window', scope: 'mascot', triggers: ['transit_stop'], category: 'rumor',
      text: '列車停靠。對面月台的柱子旁站著一隻粉紅色的兔子玩偶裝，手裡一把氣球，歪著頭朝你這節車廂看。',
      options: [
        { id: 'look', text: '看著它，直到列車開走。', outcomes: { any: [sighting] } },
        { id: 'wave', text: '朝它揮手。', need: { kind: 'counter', key: storyCounterKey('mascot'), min: 3 }, show_locked: '你還沒見過它幾次，不會想這麼做。', outcomes: { any: [sighting, { kind: 'sink', amount: 1 }] } },
        { id: 'away', text: '低頭看手機，不回頭。', outcomes: { any: [] } },
      ],
    },
  ]
  if (rogue.length > 0) {
    // 流竄 AI 親近的樣本（見檔頭）：吉祥物範圍的機率是 0，不會在示意局出現
    event.push({
      id: 'ev_rogue_counters_sample', scope: 'mascot', triggers: ['walk'], category: 'rumor',
      text: '視野的角落閃過一行不屬於任何廣告的字，像是有誰在網的另一頭跟你打招呼。',
      options: [
        { id: 'answer', text: '回它一句。', outcomes: { any: [{ kind: 'counters', values: Object.fromEntries(rogue.map((id) => [id, 1])) }] } },
        { id: 'talk', text: '和它多聊幾句。', need: { kind: 'any', of: rogue.map((id) => ({ kind: 'counter', key: storyCounterKey(id), min: 3 })) }, show_locked: '你和它還不熟。', outcomes: { any: [] } },
        { id: 'ignore', text: '當作沒看到。', outcomes: { any: [] } },
      ],
    } as unknown as (typeof event)[number])
  }
  return { event_scope, event } as unknown as NonNullable<ContentPack['content']>
}
