// L0 型別：生圖的人物（核心掛點 image.subject；PROMPTS 10.8 節、dev/work/M7-image-core.md 第 2 項）。
// 只有資料的形狀；問掛點、合併、年齡的檢查在外殼（shell/image/subject.ts）。

/** 要畫的人物：kind 是種類（player 主角、npc……），id 是那個人物的 id（主角與 NPC 都是 ActorId）。 */
export interface ImageSubjectRef {
  kind: string
  id: string
}

/** 人物的一條事實。adult 是成人的事實（性別、私處、器官）：只在成人路由而且「身體的私密描寫」開著時才用。 */
export interface ImageSubjectFact {
  /** 例：look.body.bust_size、cyberware、gear.outfit */
  key: string
  /** 給玩家與預處理讀的值（例：「中」「左臂・軍規」） */
  value: string
  adult?: boolean
  /**
   * 別人看不到（0ei；dev/adr/0108；EQUIPMENT 第 5 節的看得到的規則）：被外套蓋住的、穿在裡面的內衣褲、外套扣上時標了 under_coat 的通用飾品。
   * 看得到的穿著（核心的 seenWear：成人場景的開場交代、寫正文的「現在穿著」）不算它。生圖照舊收：合併時留著（0ek-E：交給預處理時標「穿在裡面」，
   * 照 ElondiaRPG 的鏡頭優先規則不寫），指紋不看它。
   */
  hidden?: boolean
  /**
   * 在身體背面（背、臀；0ek-E，照 ElondiaRPG 的 BACK_PLACES）：交給預處理時標「身體背面」，正面的鏡頭不畫；不影響構圖。指紋不看它。
   */
  back?: boolean
  /**
   * 這條事實看得到時立繪要拉遠到哪裡（0ek-E，照 ElondiaRPG 的 portraitComposition）：full_body（腿上的東西）、cowboy_shot（小腹、露出的內褲）。
   * hidden 或 back 的不算；都沒有是 upper body。指紋不看它。
   */
  frame?: ImageFrame
}

/** 立繪的構圖（ImageSubjectFact.frame）：full_body 從頭到腳、cowboy_shot 到大腿中段（照 ElondiaRPG）。 */
export const IMAGE_FRAMES = ['full_body', 'cowboy_shot'] as const
export type ImageFrame = (typeof IMAGE_FRAMES)[number]

/** 一個功能對 image.subject 的回答。 */
export interface ImageSubjectPart {
  /** 回答的功能（合併時照它排序） */
  from: string
  name?: string
  /** 性別（給人看的詞）。是成人的事實：外殼合併時換成一條 `{ key: 'sex', value, adult: true }`（M7-image-fix），只在成人路由而且「身體的私密描寫」開著時才用 */
  sex?: string
  /** 年齡（歲）。好幾個功能都給時用最小的那個；小於 18 的人物不畫（H5）。沒有人給就照成年人處理 */
  age?: number
  facts: ImageSubjectFact[]
  /** 給預處理讀的一段描述 */
  text?: string
  /**
   * 氣質（0ek-E，照 ElondiaRPG 的 Allure 一行）：給預處理讀的一句（英文或中文都可以），好幾個功能都給時照 from 的順序用頓號接起來。
   * 不是成人的事實（Elondia 一般的描述也帶）；寫的功能自己決定寫不寫。指紋不看它。
   */
  allure?: string
}
