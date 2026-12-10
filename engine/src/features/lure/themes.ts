// 流竄 AI 的題材開關（LEWD_SYSTEM 第 9 節；NPCS 第 8 節；0bw）。
// 一個題材在內容裡有好幾種寫法：傾向標籤的 id（tg_sub）、中文名（體位、夜課的 tag：服從）、任務與事件的題材標籤（tendency:服從）、
// 流竄 AI 的 filter（ai:您的）與任務線的 rogue:您的。contentOff 是逐字比對，所以玩家的一個開關要一次寫進全部的寫法。
// 這份表只是「開關對到哪些字」；比對還是各處原本的 contentOff.includes，不改。測試對正式包（傾向標籤與流竄 AI）核對，內容新增題材時會對不上。

export interface Theme {
  id: string
  name: string
  axis: 'relation' | 'sense' | 'body'
  /** 掛在這個題材上的流竄 AI 的自稱 */
  ai: readonly string[]
}

export const THEMES = [
  { id: 'tg_pamper', name: '溺愛', axis: 'relation', ai: ['媽咪'] },
  { id: 'tg_bigsis', name: '御姐', axis: 'relation', ai: ['姐姐大人'] },
  { id: 'tg_littlesis', name: '妹系', axis: 'relation', ai: ['小尾巴'] },
  { id: 'tg_ntr', name: '奪與被奪', axis: 'relation', ai: ['借過一下'] },
  { id: 'tg_group', name: '群與融合', axis: 'relation', ai: ['大家'] },
  { id: 'tg_debt', name: '恩與債', axis: 'relation', ai: ['這杯我請'] },
  { id: 'tg_bind', name: '束縛', axis: 'relation', ai: ['絲'] },
  { id: 'tg_pain', name: '痛', axis: 'relation', ai: ['荊棘小姐'] },
  { id: 'tg_dom', name: '支配', axis: 'relation', ai: ['陛下'] },
  { id: 'tg_sub', name: '服從', axis: 'relation', ai: ['您的'] },
  { id: 'tg_chaste', name: '禁慾', axis: 'relation', ai: ['鎖匠'] },
  { id: 'tg_mark', name: '標記', axis: 'relation', ai: ['落款'] },
  { id: 'tg_voyeur', name: '窺視', axis: 'sense', ai: ['@all_eyes'] },
  { id: 'tg_exposure', name: '暴露', axis: 'sense', ai: ['本台'] },
  { id: 'tg_voice', name: '聲音', axis: 'sense', ai: ['噓', '夜后'] },
  { id: 'tg_drug', name: '藥', axis: 'sense', ai: ['暈'] },
  { id: 'tg_outdoor', name: '野外', axis: 'sense', ai: ['到哪算哪'] },
  { id: 'tg_fantasy', name: '妄想', axis: 'sense', ai: ['新刊'] },
  { id: 'tg_oral', name: '口與吞嚥', axis: 'sense', ai: ['再一口'] },
  { id: 'tg_tentacle', name: '觸手', axis: 'sense', ai: ['好多手'] },
  { id: 'tg_fetish', name: '戀物', axis: 'body', ai: ['典藏室'] },
  { id: 'tg_beast', name: '獸', axis: 'body', ai: ['嗷'] },
  { id: 'tg_morph', name: '變形', axis: 'body', ai: ['還沒好'] },
  { id: 'tg_genderfluid', name: '性別流動', axis: 'body', ai: ['都可以'] },
  { id: 'tg_curvy', name: '豐滿', axis: 'body', ai: ['Miss 七月'] },
  { id: 'tg_doll', name: '人偶', axis: 'body', ai: ['零七'] },
  { id: 'tg_cyborg', name: '半機娘', axis: 'body', ai: ['鏘！'] },
] as const satisfies readonly Theme[]

/** 關掉一個題材時要寫進 contentOff 的全部寫法（id、中文名、`tendency:` 名、各流竄 AI 的 `ai:`／`rogue:` 自稱）。 */
export const themeOffTags = (t: Pick<Theme, 'id' | 'name' | 'ai'>): string[] => [
  t.id, t.name, `tendency:${t.name}`, ...t.ai.flatMap((a) => [`ai:${a}`, `rogue:${a}`]),
]

/** 這個題材現在關著嗎（它的任何一種寫法在 contentOff 裡）。 */
export const themeIsOff = (contentOff: readonly string[], t: Pick<Theme, 'id' | 'name' | 'ai'>): boolean => themeOffTags(t).some((x) => contentOff.includes(x))
