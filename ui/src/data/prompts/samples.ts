import { samplesFor } from '@engine/src'
import type { TrialSample } from '@engine/src'
import * as DATA from '@engine/data'

/**
 * AI 工坊試跑用的樣本情境（PROMPTS 2.8：每個任務兩到三個）。資料在 engine/data/prompts/samples/（PROMPT_SAMPLES，M7-prompt-samples），
 * 這裡只讀：取一個任務的樣本照引擎的 samplesFor。資料還沒有樣本、或這個任務沒有樣本時是空的，試跑只能用最近五樓的輸入。
 */
const SAMPLES = (DATA as unknown as { PROMPT_SAMPLES?: Record<string, readonly TrialSample[]> }).PROMPT_SAMPLES ?? {}

/** 一個任務的樣本（沒有就是空的）。 */
export const samplesOf = (task: string): TrialSample[] => samplesFor(SAMPLES, task)
