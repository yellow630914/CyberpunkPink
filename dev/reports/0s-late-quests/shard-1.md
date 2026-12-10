# 0s 任務巡覽 片 1（34 條）

自動產生（tests/real-ai/quest-sweep.test.ts；2026-12-10T02:58:09.727Z）。繞過：任務線直接寫成進行中、任務點用 world.arrive 直接到。

## 概況

- 任務線 34；做了的任務點 44；走完 4；卡住 6；沒有開著的點 7；帶 AI 正文的報告 245；照條件開了 20、開不了 6
- AI：352 次呼叫、約 US$0.186、錯誤 0、拒絕 0；重試 0、用規則代替 0
- 卡住的原因：開不了任務點：機師「…」正在進行，先把這一步做完。×1；開不了任務點：蜜腺生技：白袍正在進行，先把這一步做完。×1；開不了任務點：黑泉能源：乾淨的土地正在進行，先把這一步做完。×1；視窗等著（地盤戰：輿論戰）×1；開不了任務點：親衛隊：上面正在進行，先把這一步做完。×1；任務點在 bridge（巡覽不進）×1

## 內容面

- （沒有）

## 系統面


## 每一條

- pth_pilot（path）機師「再開一次」：（等到下一個點） → 機師艙：撬開艙門 → 拖車：commission → 事件 cm_civilian_witness → 副本撤退 → 拖車：commission → 副本撤退 → 拖車：commission → 事件 cm_civilian_witness → 副本撤退 → 拖車：commission → 副本撤退 → 卡住：開不了任務點：機師「再開一次」正在進行，先把這一步做完。
- pth_fixer（path）掮客「第九個位子」：（開不了：要先完成『回到四號塔』）
- fx_monroe（fixer）夢露「第四次」：（沒有開著的任務點）
- fx_viv（fixer）薇薇安·柯爾「回去或毀了它」：（沒有開著的任務點）
- fd_monroe（fixer）夢露「半夢的鑰匙」：修菸嘴：check → 事件 hm_res_hiding → 修菸嘴：check → 帶妹妹們出門：check → 自己點的菜：讓她們各自點自己想吃的 → （等到下一個點） → 頂樓的粥：問她是不是也怕過 → （走完：三件都做完）
- fd_eliza（fixer）伊萊莎·瓦爾加「第四排第七格」：
- cp_cheng（partner）澄「還活著的那一個」：（開不了：「澄「還活著的那一個」」已經在進行中了。）
- cp_akari（partner）燈「讓歌被聽到」：（開不了：「燈「讓歌被聽到」」已經在進行中了。）
- cp_rei（partner）久我玲「家屬欄」：七筆外包費：check → 名單：勸她燒掉、辭職
- ntr_ray（other）雷 × 奈奈：兩邊押注的第三邊：（開不了：「雷 × 奈奈：兩邊押注的第三邊」已經在進行中了。）
- fc_nectar（faction）蜜腺生技：白袍：試驗田的夜班：commission → 副本撤退 → 試驗田的夜班：commission → 副本撤退 → 試驗田的夜班：commission → 副本撤退 → 試驗田的夜班：commission → 副本撤退 → 卡住：開不了任務點：蜜腺生技：白袍正在進行，先把這一步做完。
- fc_blackspring（faction）黑泉能源：乾淨的土地：精煉廠的護衛：檢查站：用隱匿遮好 → 精煉廠的護衛：commission → 副本撤退 → 精煉廠的護衛：commission → 事件 cm_target_moved → 副本撤退 → 精煉廠的護衛：commission → 副本撤退 → 精煉廠的護衛：commission → 副本撤退 → 卡住：開不了任務點：黑泉能源：乾淨的土地正在進行，先把這一步做完。
- fc_tokko（faction）特攻姬：街上的日本：町費：替她墊 → 千本通南口的站崗：combat → 戰鬥 lose → 事件 df_chrome_forge_pit → 事件 df_chrome_forge_pit → 事件 df_chrome_forge_pit → 場景（forced；pc+tmp_3_a；pos_face_to_face；可切換 pos_face_to_face、pos_from_behind、pos_side_by_side、pos_kneel、pos_ride、pos_entwine、pos_lap、pos_bound） → 戰敗 → 千本通南口的站崗：combat → 戰鬥 lose → 事件 df_chrome_forge_pit → 事件 df_chrome_forge_pit → 事件 df_chrome_forge_pit → 場景（forced；pc+tmp_6_a；pos_face_to_face；可切換 pos_face_to_face、pos_from_behind、pos_side_by_side、pos_kneel、pos_ride、pos_entwine、pos_lap、pos_bound） → 戰敗 → 千本通南口的站崗：combat → 戰鬥 lose → 事件 df_chrome_forge_pit → 事件 df_chrome_forge_pit → 事件 df_chrome_forge_pit → 場景（forced；pc+tmp_9_a；pos_face_to_face；可切換 pos_face_to_face、pos_from_behind、pos_side_by_side、pos_kneel、pos_ride、pos_entwine、pos_lap、pos_bound） → 戰敗 → 千本通南口的站崗：combat → 戰鬥 lose → 事件 df_chrome_forge_pit → 事件 df_chrome_forge_pit → 事件 df_chrome_forge_pit → 場景（forced；pc+tmp_12_a；pos_face_to_face；可切換 pos_face_to_face、pos_from_behind、pos_side_by_side、pos_kneel、pos_ride、pos_entwine、pos_lap、pos_bound） → 戰敗 → 千本通南口的站崗：combat → 戰鬥 lose → 事件 df_chrome_forge_pit → 事件 df_chrome_forge_pit → 事件 df_chrome_forge_pit → 場景（forced；pc+tmp_15_a；pos_face_to_face；可切換 pos_face_to_face、pos_from_behind、pos_side_by_side、pos_kneel、pos_ride、pos_entwine、pos_lap、pos_bound） → 戰敗 → 千本通南口的站崗：combat → 戰鬥 lose → 事件 df_chrome_forge_pit → 事件 df_chrome_forge_pit → 事件 df_chrome_forge_pit → 場景（forced；pc+tmp_18_a；pos_face_to_face；可切換 pos_face_to_face、pos_from_behind、pos_side_by_side、pos_kneel、pos_ride、pos_entwine、pos_lap、pos_bound） → 戰敗 → 千本通南口的站崗：combat → 戰鬥 lose → 事件 df_chrome_forge_pit → 事件 df_chrome_forge_pit → 事件 df_chrome_forge_pit → 場景（forced；pc+tmp_21_a；pos_face_to_face；可切換 pos_face_to_face、pos_from_behind、pos_side_by_side、pos_kneel、pos_ride、pos_entwine、pos_lap、pos_bound） → 戰敗 → 千本通南口的站崗：combat → 戰鬥 lose → 事件 df_chrome_forge_pit → 事件 df_chrome_forge_pit → 事件 df_chrome_forge_pit → 場景（forced；pc+tmp_24_a；pos_face_to_face；可切換 pos_face_to_face、pos_from_behind、pos_side_by_side、pos_kneel、pos_ride、pos_entwine、pos_lap、pos_bound） → 戰敗 → 千本通南口的站崗：combat → 戰鬥 lose → 事件 df_chrome_forge_pit → 事件 df_chrome_forge_pit → 事件 df_chrome_forge_pit → 場景（forced；pc+tmp_27_a；pos_face_to_face；可切換 pos_face_to_face、pos_from_behind、pos_side_by_side、pos_kneel、pos_ride、pos_entwine、pos_lap、pos_bound） → 戰敗
- fc_festival（faction）祭典組：因為想：擺攤：把煙火架好 → 擺攤：把煙火架好 → 擺攤：把煙火架好 → 擺攤：帶一段遊行 → 擺攤：花火師：check → 倉庫的共通點：check → 倉庫的共通點：check → 夏祭：照炸 → 倉庫的共通點：怎麼說：告訴狐面你知道了 → 夏祭：照炸：combat
- fc_guard（faction）親衛隊：上面：搶票：認出黃牛的人頭 → 搶票：認出黃牛的人頭 → 搶票：排到前面 → 地盤戰：打一場短的輿論戰 → 地盤戰：輿論戰：opinion → 卡住：視窗等著（地盤戰：輿論戰） → 卡住：開不了任務點：親衛隊：上面正在進行，先把這一步做完。
- fc_angel（faction）天使急救：保單範圍：
- fc_police（faction）市警：按合約辦事：
- oth_return（other）回頭路：（開不了：開頭的條件還沒有成立。）
- bq_cheng（bond）澄「那一圈」：
- bq_akari（bond）燈「安可」：
- bq_shiori（bond）詩織「窗邊」：
- bq_viv（bond）薇薇安·柯爾「沒有羞辱」：
- bq_lulu（bond）露露「吃飽沒」：
- bq_nagi（bond）凪「請注意場合」：
- bq_fengfeng（bond）縫縫「劑量」：藥單：只替她泡一杯茶 → （等到下一個點） → 白袍：讓縫縫跨到你身上，由她一邊問這裡痛不痛，一邊動 → 白袍：只讓她量脈搏 → 白袍：讓縫縫跨到你身上，由她一邊問這裡痛不痛，一邊動 → 場景（mutual／please；pc+npc_fengfeng；pos_ride；可切換 pos_face_to_face、pos_from_behind、pos_side_by_side、pos_kneel、pos_ride、pos_entwine、pos_lap、pos_bound） → （等到下一個點） → 最小的那一格：不用，把針筒放回冰箱 → 最小的那一格：只用四分之一劑量，躺下讓她一手按著你的脈搏，由她主導做愛 → 場景（mutual；pc+npc_fengfeng；pos_side_by_side；可切換 pos_face_to_face、pos_from_behind、pos_side_by_side、pos_kneel、pos_ride、pos_entwine、pos_lap、pos_bound） → （走完：兩個人的劑量）
- bq_sanmao（bond）三毛「擠成一團」：小朋友，過來：只聽，不碰 → 小朋友，過來：只聽，不碰 → （等到下一個點） → 尾巴：和三毛並排躺下，用你的手撫摸她尾巴的根部 → 場景（mutual；pc+npc_sanmao；pos_side_by_side；可切換 pos_face_to_face、pos_from_behind、pos_side_by_side、pos_kneel、pos_ride、pos_entwine、pos_lap、pos_bound） → （等到下一個點） → 睡覺的那一團：只和三毛一個人做愛，請其他人背過身去睡 → 睡覺的那一團：只和三毛一個人做愛，請其他人背過身去睡 → 場景（mutual；pc+npc_sanmao；pos_face_to_face；可切換 pos_face_to_face、pos_from_behind、pos_side_by_side、pos_kneel、pos_ride、pos_entwine、pos_lap、pos_bound） → （走完：尾巴的位子）
- bq_shentang（bond）沈棠「一筆一筆」：清單：說這些帳不用算 → （等到下一個點） → 長袍：反過來讓她說出她要的，坐到你的膝上和你做愛 → 場景（mutual；pc+npc_shen_tang；pos_lap；可切換 pos_face_to_face、pos_from_behind、pos_side_by_side、pos_kneel、pos_ride、pos_entwine、pos_lap、pos_bound） → （等到下一個點） → 多出來的一行：留下那一行空白，讓她寫上你的名字，兩個人交纏著做愛 → 多出來的一行：把紙收進火盆燒掉，兩個人並躺著做愛 → 多出來的一行：沒有表態，陪她把茶喝完 → （走完：空白的一行）
- bq_enya（bond）金恩雅「打火機」：（開不了：開頭的條件還沒有成立。）
- bq_dolly（bond）多莉「副駕駛座」：拍立得：反過來替他拍一張 → 拍立得：把照片貼到牆上，自己寫一行字 → （等到下一個點） → 卡住：任務點在 bridge（巡覽不進）
- os_touka（bond）榊冬華「恢復室的小蛋糕」：搭上：讓榊冬華解開白袍，坐到你的膝上，由她主導 → 場景（mutual；pc+npc_touka；pos_lap；可切換 pos_face_to_face、pos_from_behind、pos_side_by_side、pos_kneel、pos_ride、pos_entwine、pos_lap、pos_bound） → （沒有開著的任務點）
- os_baiwei（bond）白薇「這一次沒有紙」：搭上：拿起白薇脖子上的絲巾，讓她跪著，由你主導 → 搭上：把那份契約書收回她的手提包，說今晚不談 → 搭上：讓白薇把黑色皮項圈放進你手裡，再坐到你的膝上，由她主導 → 搭上：讓白薇把黑色皮項圈放進你手裡，再坐到你的膝上，由她主導 → 場景（mutual；pc+npc_baiwei；pos_lap；可切換 pos_face_to_face、pos_from_behind、pos_side_by_side、pos_kneel、pos_ride、pos_entwine、pos_lap、pos_bound） → （沒有開著的任務點）
- os_runa（bond）水城瑠奈「手環放在桌上」：搭上：讓瑠奈面對面自己動，由她主導 → 場景（mutual；pc+npc_runa；pos_face_to_face；可切換 pos_face_to_face、pos_from_behind、pos_side_by_side、pos_kneel、pos_ride、pos_entwine、pos_lap、pos_bound） → （沒有開著的任務點）
- os_jess（bond）潔絲「不算欠」：搭上：和潔絲並排躺下，把攝影棚那一半的燈全關 → 搭上：說不用她還 → 搭上：讓潔絲坐到你的膝上，由她主導 → 搭上：讓潔絲坐到你的膝上，由她主導 → 場景（mutual；pc+npc_jess；pos_lap；可切換 pos_face_to_face、pos_from_behind、pos_side_by_side、pos_kneel、pos_ride、pos_entwine、pos_lap、pos_bound） → （沒有開著的任務點）
- ex_kate（bond）凱特·沃克「來我這邊」：孩子，來我這邊：謝謝，不用 → （沒有開著的任務點）
