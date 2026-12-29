// 預設的提示詞組（M7-prompt-data；格式見 README.md）。介面建 Game 時傳 promptDefaults: PROMPT_DEFAULTS、promptHistory: PROMPT_HISTORY。
// 全部自己寫，不複製 ElondiaRPG 的原文；每一批資料的出處在 PROMPT_SOURCES（任務與文風的檔裡另有 source 欄，每一段是搬自程式的退路文字還是暫定）。
import version from './version.json'
import hard from './shared/hard.json'
import limits from './shared/limits.json'
import blocks from './shared/blocks.json'
import vars from './shared/vars.json'
import clean from './shared/clean.json'
import judge from './tasks/judge.json'
import reward from './tasks/reward.json'
import narrate from './tasks/narrate.json'
import polish from './tasks/polish.json'
import relate from './tasks/relate.json'
import sceneGate from './tasks/scene_gate.json'
import sceneTurn from './tasks/scene_turn.json'
import sceneTalk from './tasks/scene_talk.json'
import sexRecord from './tasks/sex_record.json'
import sink from './tasks/sink.json'
import tendency from './tasks/tendency.json'
import designPart from './tasks/design_part.json'
import intent from './tasks/intent.json'
import text from './tasks/text.json'
import textStreamGoal from './tasks/text__stream_goal.json'
import textStreamChat from './tasks/text__stream_chat.json'
import textFootageCaption from './tasks/text__footage_caption.json'
import intentPostTake from './tasks/intent__post_take.json'
import intentPrMove from './tasks/intent__pr_move.json'
import commissionGen from './tasks/commission_gen.json'
import npcAct from './tasks/npc_act.json'
import flavorRoster from './tasks/flavor_roster.json'
import flavorShop from './tasks/flavor_shop.json'
import npcNews from './tasks/npc_news.json'
import memoryMerge from './tasks/memory_merge.json'
import imagePrompt from './tasks/image_prompt.json'
import storyboard from './tasks/storyboard.json'
import promptReview from './tasks/prompt_review.json'
import questDesigner from './tasks/quest_designer.json'
import seriesDesigner from './tasks/series_designer.json'
import neonNoir from './styles/neon_noir.json'
import terminalLog from './styles/terminal_log.json'
import lightNovel from './styles/light_novel.json'
import darkReal from './styles/dark_real.json'
import adultSense from './styles/adult_sense.json'
import dollHouse from './styles/doll_house.json'

import designPartSamples from './samples/design_part.json'
import questDesignerSamples from './samples/quest_designer.json'
import seriesDesignerSamples from './samples/series_designer.json'
import imagePromptSamples from './samples/image_prompt.json'
import intentSamples from './samples/intent.json'
import judgeSamples from './samples/judge.json'
import narrateSamples from './samples/narrate.json'
import polishSamples from './samples/polish.json'
import relateSamples from './samples/relate.json'
import rewardSamples from './samples/reward.json'
import sceneGateSamples from './samples/scene_gate.json'
import sceneTalkSamples from './samples/scene_talk.json'
import sceneTurnSamples from './samples/scene_turn.json'
import sexRecordSamples from './samples/sex_record.json'
import sinkSamples from './samples/sink.json'
import storyboardSamples from './samples/storyboard.json'
import tendencySamples from './samples/tendency.json'
import textSamples from './samples/text.json'
import commissionGenSamples from './samples/commission_gen.json'
import npcActSamples from './samples/npc_act.json'
import flavorRosterSamples from './samples/flavor_roster.json'
import flavorShopSamples from './samples/flavor_shop.json'
import npcNewsSamples from './samples/npc_news.json'
import memoryMergeSamples from './samples/memory_merge.json'

export const PROMPT_DEFAULTS = {
  version: version.version, hard, limits, shared: blocks, vars, clean,
  tasks: [
    judge, reward, narrate, polish, relate, sceneGate, sceneTurn, sceneTalk, sexRecord, sink, tendency, designPart,
    intent, intentPostTake, intentPrMove, text, textStreamGoal, textStreamChat, textFootageCaption, imagePrompt, storyboard, promptReview, questDesigner, seriesDesigner,
    commissionGen, npcAct, flavorRoster, flavorShop, npcNews, memoryMerge,
  ],
  styles: [neonNoir, terminalLog, lightNovel, darkReal, adultSense, dollHouse],
}
export const PROMPT_HISTORY: unknown[] = []

const SAMPLE_FILES = [
  designPartSamples, imagePromptSamples, intentSamples, judgeSamples, narrateSamples, polishSamples, questDesignerSamples, relateSamples, rewardSamples, sceneGateSamples, sceneTalkSamples, sceneTurnSamples, seriesDesignerSamples, sexRecordSamples, sinkSamples, storyboardSamples, tendencySamples, textSamples,
  commissionGenSamples, npcActSamples, flavorRosterSamples, flavorShopSamples, npcNewsSamples, memoryMergeSamples,
]
/** 任務的樣本情境（PROMPTS 2.8、13.4）：任務 id → 樣本。介面把它交給 studio 的 samplesFor／trialSources。 */
export const PROMPT_SAMPLES: Record<string, unknown[]> = Object.fromEntries(SAMPLE_FILES.map((f) => [f.task, f.samples]))

/** 每一批資料的出處（JSON 不能寫註解，所以寫在這裡；「暫定」是規格有要點、程式還沒有的，照 PROMPTS 13.4 節先寫一版）。 */
export const PROMPT_SOURCES: Record<string, string> = {
  version: 'PROMPTS 13.4 節：預設的版本號；第一版 0.1.0，PROMPT_HISTORY 是空的；0.2.0 加五個填表任務、intent:pr_move、各任務的 recipe、relate 的 general（M7-ai-wiring-data）；0.3.2 成人場景收尾的五個任務（reward、relate 的 scene 段，sex_record、sink、tendency 的 execution）加 <said> 那一句（待修 0ae；dev/adr/0084）；0.3.3 scene_turn 的規則加 <opening>（開場的交代）那一句（待修 0o）；0.3.4 scene_gate 的規則改寫（會問到表示前提成立，沒有具體的原因就進；待修 #30）、reward 的 framework 加 <people> 與整數那一點（待修 #23；dev/adr/0087）；0.3.5 narrate 的 execution 加「身體的感受只寫報告與 <results> 裡有的」（待修 #28；dev/work/0aw-ai-followups.md）；0.3.6 narrate 的 execution 加視角（主角一律寫成「你」）與天數（第 1 天沒有前幾天），scene_gate 的 framework 說明性質與目的怎麼選、<trigger> 帶玩家的原話（待修 0bi；dev/work/0bi-ai-prose-fixes.md）；0.3.7 narrate 的 framework 加兩條：<results> 與 summary 是系統記下的結果、不是要照抄的句子（待修 0bp L7），正文與對白全用{{language}}、不夾整句或片語的外語（0bp L5；dev/work/0bp-work-intimacy-dup.md）；0.3.8 十七個寫字的任務（narrate、polish、scene_turn、judge、relate、sex_record、npc_act、npc_news、flavor_roster、flavor_shop、commission_gen、memory_merge、design_part、text 與三個文字槽）的 execution 最後加同一條語言規則：所有寫出來的字都用{{language}}，時間、動作、狀語也是（寫「半小時後」，不寫 half an hour later），不夾整句或片語的外語；框架與硬規則 H7 離輸出太遠，真 AI 長局 0.3.7 之後仍有千分之一的英文狀語（0bq；dev/work/0bq-prose-language.md）；0.3.9 語言規則拿掉英文反例、只留中文正面寫法（真 AI 長局 0.3.8 剩的兩句英文正是反例片語 half an hour；0bq 後續）；0.3.10 reward 的 framework 第 3 點加一句「親密度由算關係那一步算，這裡不要寫親密度」：打工與自由行動的親密度由算關係（relate）負責、算回報交了也會被 rewardAfterRelate 拿掉，白花 token（0ce；dev/work/0ce-small-ai-fixes.md）；0.3.11 narrate 多一段 story（<story> 的說明句，一直都在）：功能把玩家剛在畫面上讀到的敘事（任務點、選項與結果的 text 加成立的 text_if）寫在報告的 narration.story，寫正文照這段寫、不要和它矛盾（待修 Q10；dev/work/0cn-quest-narrate-context.md、dev/adr/0091）；0.3.12 narrate 的 story 說明句改成「玩家在畫面上讀過的內容文字」（例子加上建角時的出身與玩家自己寫的背景），多一段 next（<report> 的 next 是主角下一步才會遇到、還沒發生的事，不寫它發生）：開局的幾則日誌合成一段開場白（模式 opening），帶建角畫面的字與出門時會遇到的事（0cw；dev/work/0cw-opening-narration.md、dev/adr/0095）；0.3.13 scene_turn 的 execution 第 2 條（PROMPTS 5.5 節規則 3）「會的體位與技能」改「可以換的體位與會的技能」：體位只在玩家主動換時看會不會，<input> 的 actor.positions 與 <legal> 的切換體位對 NPC 是這個人數的全部（使用者 2026-12-10，0cp；dev/work/0dh-scene-ai-positions.md）；0.3.14 narrate 多一段 net（<report> 的 net 的說明句，一直都在）：主角在網內時報告帶網內的地點（where，外到內）與流竄 AI 的設定（beings），寫正文照網內的寫法、不把內海寫成實體世界（待修 0cv，測試 session S10）；narrate 的模式 opening（程式的 NARRATE_MODES）加強：結尾主角還在屋裡、門還沒開，門外的事最多是跡象（0cv O1；dev/work/0cv-sea-prose.md、dev/adr/0098）；0.3.15 narrate 多一段 stay（<report> 的 stay 的說明句，一直都在）：玩家的話提到某個地方、這一步的位置卻沒有變時，報告帶 stay.not_reached，寫正文只寫主角留在原地，不寫成已經走到；自由行動的算回報交了去不了的「前往」時，那一筆拿掉、換成一行「沒去成」的結果（待修 0ds；dev/work/0ds-whalefall-arrive.md、dev/adr/0100）；0.3.16 narrate 的 next 段改寫：任務這一步開出來的下一個任務點也放 <report> 的 next，正文只寫到這一步本身為止、收尾停在這一步做完的那一刻、不寫主角朝 next 動身（待修 0e1；dev/work/0e1-node-prose-no-preview.md、dev/adr/0101）；narrate 的 net 段多 edge（enter／leave：跨過網內與現實的那一份），包 <net> 的寫法搬到輸出格式（程式的 NET_WRAP_RULE，接在 <covered> 那一句前面），execution 的 layer 那一條改看 net 的 where、收尾的例子不用門；模式 opening 寫出最後一個畫面：主角在屋裡原本待的地方做自己的事，聽見門外的跡象，人還在原處；報告在網內而正文沒包 <net> 的由引擎補（待修 0e3；dev/work/0e3-opening-door-net-wrap.md、dev/adr/0102）；0.3.17 reward 的 framework 加第 4 點：只在玩家要去某個地方時交前往（move），block 用 <places> 裡的 id；自由行動的算回報請求多一段 <places>（可以去的街區，一行「id：名字」：玩家的話提到的、鄰街、現在這一區的），輸出那一句（程式的 rewardOutput）一般的鏈多一句「前往（move）的 block 用 <places> 裡的 id」；使用者：給 AI 足夠的提示就好，填錯就算了，主動行動移動是邊界案例，不強求（待修 0ec；dev/work/0ec-move-block-names.md、dev/adr/0103）；0.3.18 narrate 多一段 fixer（主角摘要裡「出身的中間人」的說明句，一直都在）：注入配方的 actor（narrate、judge 都有）多一行「出身的中間人：名字」（主角出身帶來的那位中間人，和任務的字裡的 $pc.fixer_npc 同一個人、同一個名字；沒有出身的中間人就沒有這一行），寫正文寫到主角的中間人而沒寫名字時用這個名字、不另外替他取名字（待修 0e5，測試 session N5；dev/work/0e5-fixer-name-prompt.md、dev/adr/0105）；judge 多一段 places（<input> 的 places 的說明句，一直都在）：玩家的話提到街區或區時判定的 <input> 帶 places（名字，最多 3 個，現在站的不算），玩家要去那裡時理由與轉折只寫出發與路上、不寫已經到了；自由行動的算回報交了去不了的前往時，算回報的記憶不收、報告的摘要不帶判定的轉折（待修 0ed；dev/work/0ed-twist-memory.md、dev/adr/0106）；0.3.19 narrate 多一段 wear（場景層 <person> 的「現在穿著」的說明句，一直都在）：外殼內建的 pc 描述（主角與夥伴）多一欄「現在穿著」（核心 seenWear：掛點 image.subject 的 gear.* 事實，被外套蓋住、穿在裡面看不到的（EQUIPMENT 第 5 節，裝備功能標 hidden）不列，和成人場景的開場交代同一份規則；一件一個「名字（格位）」，最多 200 字；在網內、什麼都沒穿時沒有），narrate 的 recipe 的 person_desc 的 pc 從 look 改成 look、wear；寫到衣著照它寫、衣著的變化只寫 <results>、<story> 與上一段的結尾裡有的、同一個人的別的穿著描述和它不一樣時以它為準（待修 0ei，使用者瀏覽器回報：穿水手服上衣與百褶裙，正文寫成工裝褲；dev/work/0ei-pc-outfit-in-prose.md、dev/adr/0108）；0.3.20 judge 的 recipe 的 person_desc 多 pc 的 wear（判定的理由與轉折看得到主角現在的穿著；沒穿的也是事實：全裸寫「全裸，身上沒有穿任何衣物」、穿了一些時接「沒穿上衣、下裝、鞋」，外殼 people.ts 的 wearFor 讀裝備功能的 bareOf；待修 0fz，0ei 重驗：全裸時正文寫回百褶裙與外套、判定理由編出袖口；dev/work/0fz-naked-prose.md）；0.3.21 reward 的 framework 加第 5～7 點（進店交前往、block 與 at 照 <facilities> 那一行寫；付錢與交出東西交負數、買到的東西用 <goods> 或參考範圍的 id；時間已經照 <input> 的 minutes 算過、time 只給另外多花的），role 改成「拿到、付出去的東西」，execution 的物品那一條改成 id 只用 <goods> 或參考範圍裡有的、一件都對不上就不給；自由行動的算回報請求多 <facilities>（這一區可以進的店與設施）、<goods>（話裡提到的物品的 id 與標價），<input> 多 minutes；narrate 的 framework 第 2 條多一句錢與東西的進出只照 <results> 寫，wear 段多半句「後面接「沒穿……」的是看得到的地方沒穿的」（待修 0fp，測試 session C10、C11：進店、買東西、時間和結果對不上；dev/work/0fp-free-action-consistency.md、dev/adr/0112）；0.3.22 narrate 的 wear 段改寫、judge 多 wear 與 pronoun 兩段：穿著只照裝備狀態、這一步不會改變它，玩家要主角穿衣（例：「整理一下儀容，準備出門」）時正文與判定的理由只寫拿起、找到、拿在手上、不寫穿上（穿上由玩家到裝備頁操作；使用者 2026-12-11 裁決），「現在穿著」後面多外套敞開或扣上（people.ts 的 wearFor），judge 的 <input> 的 actor 多 pronoun（建角時選的人稱代名詞，有才有）；注入資料 here 的最前面多兩種事實：「時間：第 N 天 HH:MM，時段」（請求原本沒有時刻，08:15 被寫成傍晚的風）與人在自己家裡時的「在家裡：…」（區與街區是屋子所在的外頭，正文卻把人寫在街上）（待修 0ge；0fz 重驗；dev/work/0ge-dress-rule.md）；0.3.23 寫正文與潤色的輸出格式（COVERED_RULE，引擎接在 system 最後）多講輸出只有正文與最後一行 <covered>、沒有編號可列時那一行寫成 <covered></covered>（0ge 重驗：<results> 空的時候 1/10 在正文後面多寫一行英文自言自語），正文收回來後拿掉結尾不是正文語言的行（proseTags.ts 的 cleanStrayTail；只看字的種類，不掃詞）；注入資料 here 的「在家裡：…」多一句出門是玩家自己在家的畫面上做的事、這一步結束時人還在屋裡，玩家說要出門寫到準備好、站在門前為止（0ge 重驗：全裸打「準備出門」，正文 1/10 讓主角開門走去樓梯間排隊）（待修 0gp；dev/work/0gp-prose-leftovers.md）；0.3.24 自由行動買東西的價錢有來源（待修 0gk，0fp 重驗：買熱咖啡扣 2、15、3 不一、3/6 正文寫付了錢現金沒少）：judge 多 goods 段（請求帶 <goods>：玩家的話提到名字的物品與標價，寫到付錢時照標價、沒有標價的不編金額），reward 的 framework 第 6 點加「付的錢照價錢寫」（<goods> 有標價的金額就是標價、沒有標價的照 <prices>——<goods> 沒有任何標價時請求多帶的同類食物標價——同一樣東西每次一樣），算回報交了有標價的東西又交一筆付款時程式把付款換成標價×件數（rewardFormat.ts 的 reconcileSpend），narrate 的 framework 第 2 條多「價錢與金額只照 <results> 寫」；寫正文的 <results> 沒有任何一筆時的事實句（NO_RESULTS）多「report 很簡短時正文只寫那一刻的畫面、視角是你、不用說明正文怎麼寫」（待修 0g5，0ej 重驗：撤退正文寫出 AI 的自言自語又接第一人稱）（dev/work/0gk-0gm-0g5-0gx.md）；0.3.25 開場白的模式說明（NARRATE_MODES.opening，freeAction.ts）改成照夥伴實際的位置寫：開場白請求的 people 裡，出身帶來的夥伴不在主角屋裡時多一欄 where（「不在主角屋裡，現在在…」，shell/opening.ts 與 whereabouts.ts 照出沒表算，不改出沒規則），說明講「有 where 的人，where 就是她現在的位置，照 where 寫；沒有 where 的人才在主角身邊」，取代「people 不一定都在場」（待修 0h9，使用者 2026-12-11 裁決 0gz②；dev/work/0h9-partner-whereabouts.md）；0.3.26 自由行動的錢與物品由引擎先定（待修 0hn，使用者 2026-12-11 裁決：正文照結果寫，不加提示詞規則）：judge 多 outcomes 段（<outcomes>：結果完全由規則表定的行動（殺價）每一種成功程度程式已定的結果，理由與轉折照那一級寫；這種行動判定的轉折程式不收），goods 段多半句站在店裡時標價後面接這間店今天剩幾個；請求的 <goods> 與 <prices> 的價錢改照這個地方的價（店裡是店價、街上是這一區行情的街邊價，trade 的 localOffer），付款的件數最多算到玩家話裡寫的數量（大成功多掉的是白撿的；rewardFormat.ts 的 askedQty）；注入資料 here 多一行「物價：…」（這一區幾樣日常食物的現價，正文不再自編價錢）（dev/work/0hn-money-items.md）；0.3.26 另加（待修 0hm，使用者 2026-12-11 裁決：給請求補上缺的事實，不加提示詞規則，沿用 0.3.26 不再升版）：寫正文與判定的場景層，主角與夥伴多一欄「隨身武器」（recipe 的 person_desc 的 pc 多 hold；攜帶格裡的武器，一把都沒有寫「沒有帶武器，空手」；0fw K21、0gc P10：空手寫槍在掌心、雷沒盾寫盾），請求本身補的資料（here 的隊伍與委託現場、report 的 fighters／foes／sitting_out、算關係的 time、continuity 標上一段的對象）不在提示詞資料裡（dev/work/0hm-ai-facts.md）；0.3.27 加任務設計師 quest_designer 的八段規則（role、framework、outline、nodes、rewards、adult、execution、negative，搬自 engine/src/shell/ai/questDesigner.ts 的 QUEST_DESIGNER_RULES）與三個階段各一個樣本（QD-4；dev/work/QD-4.md、dev/adr/0125）；0.3.28 任務設計師的規則（QD-7，真 AI 實跑 QD-6 之後）：framework 第 5 點加「提到人、地方、屬性、基本功都寫 <catalog> 的中文名字，不寫英文的技能名與設定代號，id 只放在 id 欄位」，outline 的 door 說明加「找你的人當時就站在門口」、who 那一點加「<people> 有點名的人時優先用他們、每一位都要有戲份」；大綱階段的 <catalog> 多給屬性與基本功的中文名（QD-7）；0.3.29 judge、relate、narrate 的 recipe：memories 都是 6 筆，多一類 favors（還沒還的人情）（dev/adr/0139）；0.3.30 會寫到主角的十五個任務的 recipe 多一類 gender（性別與代稱）（dev/work/fix-v015.md Q7）；0.3.31 commission_gen 的 recipe 拿掉 commission、framework 拿掉第 6 條；judge 的 framework 第 1 條改成成功程度照骰值算（dev/work/fix-v016.md S1）；0.3.32 加 series_designer（人物、系列大綱、事件三個階段的規則）、quest_designer 加 series 一段（SD-5；dev/adr/0141）；0.3.33 兩個設計師的成人規則只在寫得到那一格的階段送（series_designer 的人物拆成 adult_person 一段），holder、bound 寫明條款是誰定的（dev/work/triage-sd9.md 乙 6、7），quest_designer 的 combat 那一句寫明打輸會先接敵方自己的戰敗事件（v0.1.8 S4），任務點多一格 retry（失敗之後再試或算做完）、寫明任務點不會把人帶來也不移動主角（v0.1.8 F1）；0.3.34 series_designer 事件的規則拿掉「照線索遇到的不能有先不要」（v0.1.9 H1）',
  'shared/hard': 'PROMPTS 第 4 節的表（H1～H4、H6～H17；H5 是引擎常數，不寫）改寫成給模型看的一兩句；H16、H17 搬自 promptset.ts 的 HARD_CODE_TEXT 改寫',
  'shared/limits': 'PROMPTS 第 8 節；鍵是 versions.ts 的十二個 CONTENT_TAGS 加內容自己的 restraint、public、contract（ui/src/lib/engineView.ts 的 FILTER_TAGS）；句子（暫定）是白話的「不寫什麼」，不點題材的 id 與名字（不變式 334）',
  'shared/blocks.city': 'PROMPTS 6.1 節（城市總覽、用語對照、感覺的詞彙三條，1,500 字以內）；內容照 WORLD 第 1、5、7 節與 PROMPTS 6.5 節的表（暫定的字）',
  'shared/blocks.adult_scene': 'PROMPTS 7.4 節的 16 條（暫定的字；第 16 條的 H5 不寫在資料裡，只留內容界線那一句）；露骨程度照 docs/plan/STYLE.md',
  'shared/blocks.defeat': 'PROMPTS 7.6 節「戰敗規則」的五條（暫定的字）；現在還沒有任務帶它',
  'shared/vars': 'PROMPTS 2.9 節的例子（城市與貨幣照 WORLD 第 7 節）',
  'shared/clean': '搬自 promptset.ts 的 DEFAULT_CLEAN_TAGS（PROMPTS 2.6 節列的例子）',
  tasks: '各任務檔的 source 欄逐一標明：搬自程式（freeAction.ts、sceneTasks.ts、partTask.ts、intentTask.ts、textTask.ts、image/prompts.ts）改寫，或暫定（PROMPTS 第 5 節、10.3 節的要點）；commission_gen、npc_act、flavor_roster、flavor_shop、npc_news 與 intent:pr_move 照 PROMPTS 5.7、5.8 節與各功能的 ai.ts／deals.ts；各任務的 recipe 照 PROMPTS 3.2 與各任務「注入配方」一列（M7-ai-wiring-data）；memory_merge 照 PROMPTS 5.8 節與 npcs/ai.ts 的表（M7-log-memory），沒有 recipe',
  styles: 'PROMPTS 6.6 節的六種內建文風；說明文字是暫定',
  samples: 'PROMPTS 2.8 節；13.4 節（samples/<任務>.json）；輸入照各任務的 build 收的型別，情境與名字是暫定的示意（dev/work/M7-prompt-samples.md）；prompt_review 沒有樣本；quest_designer 三個階段各一個（QD-4；dev/work/QD-4.md、dev/adr/0125），series_designer 也是（SD-4；dev/adr/0141）',
}
