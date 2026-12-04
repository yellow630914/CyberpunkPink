import type { TrialSample } from '@engine/src'

/**
 * AI 工坊試跑用的樣本情境（PROMPTS 2.8：每個任務兩到三個）。正式的樣本放在 engine/data/prompts/samples/（PROMPT_SAMPLES，引擎還沒有，見回報）；
 * 在那邊補上之前，這裡先給寫正文（narrate）兩個，讓沒有最近紀錄、或剛讀檔的時候也有東西可以試。鍵是任務的 id；沒有樣本的任務只能用最近五樓的輸入。
 */
export const TRIAL_SAMPLES: Record<string, TrialSample[]> = {
  narrate: [
    {
      id: 'neon_sign', name: '抬頭看霓虹招牌（成功）',
      input: { mode: 'new', report: { action: '抬頭看霓虹招牌', where: '四十二番街・中城段', time: '深夜' }, results: ['你抬頭看那塊閃爍的招牌，認出了角落裡被人塗掉的店名。', '路過的人偶沒有注意你。'] },
    },
    {
      id: 'bar_talk', name: '在酒吧後場問價（失敗）',
      input: { mode: 'new', report: { action: '向酒吧老闆問委託的價錢', where: '酒吧後場', time: '夜' }, results: ['老闆擦著杯子，說今天不談價錢。', '你沒有問出任何數字。'], direction: '氣氛要壓低，對話短一點' },
    },
  ],
}

/** 一個任務的樣本（沒有就是空的）。 */
export const samplesOf = (task: string): TrialSample[] => TRIAL_SAMPLES[task] ?? []
