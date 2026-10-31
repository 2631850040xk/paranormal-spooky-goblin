/* CET Word Lab — grammar lessons and practice */
window.GRAMMAR_DATA = [
  {
    id: "tenses",
    title: "时态",
    subtitle: "一般现在 / 进行 / 完成 / 将来",
    intro: "时态不是背表格，而是先判断动作发生在什么时间、与现在有没有联系、是否强调进行或完成。",
    rules: [
      { title: "一般现在时", text: "表示习惯、事实、客观规律；第三人称单数动词加 -s/-es。", example: "She reads English every morning." },
      { title: "现在完成时", text: "have/has + 过去分词，强调过去动作对现在的影响，或持续到现在。", example: "I have lived here for five years." },
      { title: "将来表达", text: "will 表示临时决定或预测；be going to 表示计划或已有迹象。", example: "Look at the clouds — it is going to rain." },
    ],
    examples: [
      { en: "By the time we arrived, the film had already started.", zh: "我们到达时，电影已经开始了。" },
      { en: "He has been working on the project since Monday.", zh: "他从周一开始一直在做这个项目。" },
    ],
    quiz: [
      { q: "By the end of last year, she ______ in London for ten years.", options: ["lived", "has lived", "had lived", "lives"], answer: 2, explain: "by the end of last year 是过去的时间终点，表示“过去的过去”，用过去完成时。" },
      { q: "Look! The train ______.", options: ["leaves", "is leaving", "has left", "left"], answer: 1, explain: "Look 提示正在发生的动作，用现在进行时表示即将离开。" },
      { q: "I ______ this book twice, so I can lend it to you.", options: ["read", "am reading", "have read", "had read"], answer: 2, explain: "twice 强调到目前为止的经历，用现在完成时。" },
    ],
  },
  {
    id: "passive",
    title: "被动语态",
    subtitle: "be + 过去分词",
    intro: "当句子强调动作的承受者、不知道执行者，或执行者不重要时，用被动语态。",
    rules: [
      { title: "基本结构", text: "be + 过去分词；时态体现在 be 上。", example: "The bridge was built in 1890." },
      { title: "情态动词被动", text: "情态动词 + be + 过去分词。", example: "The problem can be solved easily." },
      { title: "主动变被动", text: "宾语提前作主语，动词变被动，原主语用 by 引出（可省略）。", example: "The teacher praised him. → He was praised by the teacher." },
    ],
    examples: [
      { en: "A new library is being built near the campus.", zh: "校园附近正在建一座新图书馆。" },
      { en: "The results must be checked before Friday.", zh: "结果必须在周五前核对。" },
    ],
    quiz: [
      { q: "The meeting ______ until next Monday.", options: ["has postponed", "has been postponed", "postponed", "is postponing"], answer: 1, explain: "会议是被推迟的，且对现在有影响，用现在完成时的被动语态。" },
      { q: "All the documents ______ before the manager left.", options: ["had checked", "had been checked", "were checking", "have checked"], answer: 1, explain: "文件被检查，且发生在 manager left 之前，用过去完成时的被动语态。" },
      { q: "This kind of disease can ______ by mosquitoes.", options: ["spread", "be spread", "be spreading", "have spread"], answer: 1, explain: "情态动词 can 后接 be + 过去分词，构成被动。" },
    ],
  },
  {
    id: "relative",
    title: "定语从句",
    subtitle: "who / which / that / whose",
    intro: "定语从句用来修饰名词。先找先行词，再看先行词在从句中作主语、宾语还是所有格。",
    rules: [
      { title: "关系代词", text: "who 指人，which 指物，that 可指人或物，whose 表示所属。", example: "The girl who won the prize is my sister." },
      { title: "介词 + which/whom", text: "介词提前时，不能用 that；介词后指人用 whom。", example: "The house in which he lives is very old." },
      { title: "非限制性定语从句", text: "用逗号隔开，不能用 that；which 可指代整个主句。", example: "He passed the exam, which surprised everyone." },
    ],
    examples: [
      { en: "This is the book whose cover was designed by my friend.", zh: "这就是那本封面由我朋友设计的书。" },
      { en: "The city where I was born has changed a lot.", zh: "我出生的城市变了很多。" },
    ],
    quiz: [
      { q: "The scientist ______ research changed the world won the Nobel Prize.", options: ["who", "whose", "which", "whom"], answer: 1, explain: "research 与 scientist 是所属关系，用 whose。" },
      { q: "This is the village ______ we visited last summer.", options: ["where", "which", "whose", "when"], answer: 1, explain: "visit 是及物动词，缺宾语，用 which/that；village 指物。" },
      { q: "He failed the exam, ______ made his parents worried.", options: ["that", "which", "what", "who"], answer: 1, explain: "逗号后的非限制性定语从句指代整个主句，用 which。" },
    ],
  },
  {
    id: "noun-clause",
    title: "名词性从句",
    subtitle: "主语 / 宾语 / 表语 / 同位语",
    intro: "名词性从句在句中充当名词成分。关键是选对连接词，并保持陈述语序。",
    rules: [
      { title: "that", text: "无实际意义，不作成分；宾语从句中常可省略。", example: "I believe (that) he is right." },
      { title: "whether / if", text: "表示“是否”；介词后、句首主语从句、同位语从句通常用 whether。", example: "Whether he will come is still unknown." },
      { title: "特殊疑问词", text: "what/where/when/why/how 等保留疑问含义，但从句用陈述语序。", example: "I don't know where he lives." },
    ],
    examples: [
      { en: "What matters is not the result but the process.", zh: "重要的不是结果，而是过程。" },
      { en: "The news that our team won excited everyone.", zh: "我们队获胜的消息让大家很兴奋。" },
    ],
    quiz: [
      { q: "______ he said at the meeting surprised us all.", options: ["That", "What", "Which", "Whether"], answer: 1, explain: "said 缺宾语，用 what 引导主语从句，表示“他说的话”。" },
      { q: "I have no idea ______ the project will be finished.", options: ["that", "when", "which", "what"], answer: 1, explain: "同位语从句表示“何时完成”，用 when。" },
      { q: "It depends on ______ we have enough time.", options: ["that", "if", "whether", "what"], answer: 2, explain: "介词 on 后表示“是否”，用 whether，不用 if。" },
    ],
  },
  {
    id: "nonfinite",
    title: "非谓语动词",
    subtitle: "to do / doing / done",
    intro: "一个句子只能有一个谓语。其他动词要变成不定式、动名词或分词。先判断它作什么成分，再判断主动/被动、先后关系。",
    rules: [
      { title: "不定式", text: "常表示目的、将来或具体一次动作；可作主语、宾语、定语、状语。", example: "She went to the library to study." },
      { title: "动名词", text: "表示习惯性、抽象动作；介词后和部分动词后接 doing。", example: "I enjoy reading before sleep." },
      { title: "分词", text: "现在分词表示主动/进行，过去分词表示被动/完成，可作定语或状语。", example: "The book written by him is popular." },
    ],
    examples: [
      { en: "Having finished his homework, he went out to play.", zh: "完成作业后，他出去玩了。" },
      { en: "The problem discussed at the meeting remains unsolved.", zh: "会上讨论的问题仍未解决。" },
    ],
    quiz: [
      { q: "______ from the top of the hill, the city looks beautiful.", options: ["Seeing", "Seen", "To see", "See"], answer: 1, explain: "城市是被看的，用过去分词作状语，表示被动。" },
      { q: "I forgot ______ the door, so I went back.", options: ["locking", "to lock", "lock", "locked"], answer: 1, explain: "forget to do 表示“忘记去做（还没做）”；forget doing 表示“忘记做过”。" },
      { q: "He is used to ______ up early.", options: ["get", "getting", "got", "be getting"], answer: 1, explain: "be used to 中 to 是介词，后接动名词。" },
    ],
  },
  {
    id: "subjunctive",
    title: "虚拟语气",
    subtitle: "与事实相反的假设",
    intro: "虚拟语气表达与现在、过去或将来事实相反的假设、愿望或建议。先判断时间，再选动词形式。",
    rules: [
      { title: "与现在相反", text: "if 从句用一般过去时（be 用 were），主句用 would/could/might + 动词原形。", example: "If I were you, I would accept the offer." },
      { title: "与过去相反", text: "if 从句用 had + 过去分词，主句用 would/could/might have + 过去分词。", example: "If he had left earlier, he would have caught the train." },
      { title: "建议/要求", text: "suggest/insist/demand/order 等后的从句用 (should) + 动词原形。", example: "The doctor suggested that he (should) rest." },
    ],
    examples: [
      { en: "Without your help, I could not have finished the work.", zh: "没有你的帮助，我不可能完成这项工作。" },
      { en: "It is necessary that everyone (should) obey the rules.", zh: "每个人都遵守规则是有必要的。" },
    ],
    quiz: [
      { q: "If I ______ more time, I would travel around the world.", options: ["have", "had", "have had", "will have"], answer: 1, explain: "与现在事实相反，if 从句用一般过去时。" },
      { q: "If she had studied harder, she ______ the exam.", options: ["would pass", "would have passed", "passed", "will pass"], answer: 1, explain: "与过去事实相反，主句用 would have + 过去分词。" },
      { q: "The manager insisted that the report ______ before Friday.", options: ["is finished", "was finished", "be finished", "will finish"], answer: 2, explain: "insist 表示“坚持要求”，从句用 (should) be + 过去分词。" },
    ],
  },
  {
    id: "agreement",
    title: "主谓一致",
    subtitle: "主语和谓语的单复数",
    intro: "主谓一致要看真正的主语，而不是靠近谓语的词。注意集合名词、并列主语和特殊结构。",
    rules: [
      { title: "就近原则", text: "either...or, neither...nor, not only...but also 连接主语时，谓语与最近的主语一致。", example: "Neither the students nor the teacher was late." },
      { title: "集合名词", text: "family/team/class 作整体时用单数，强调成员时用复数。", example: "My family is large. / My family are all early risers." },
      { title: "特殊结构", text: "the number of + 复数名词，谓语用单数；a number of + 复数名词，谓语用复数。", example: "The number of students is increasing." },
    ],
    examples: [
      { en: "Each of the students has a dictionary.", zh: "每个学生都有一本词典。" },
      { en: "Not only the teacher but also the students were excited.", zh: "不仅老师，学生们也很兴奋。" },
    ],
    quiz: [
      { q: "The number of visitors ______ increasing every year.", options: ["are", "is", "were", "have been"], answer: 1, explain: "the number of 表示“……的数量”，谓语用单数。" },
      { q: "Neither he nor his friends ______ interested in the film.", options: ["is", "are", "was", "has been"], answer: 1, explain: "neither...nor 遵循就近原则，靠近 friends，用 are。" },
      { q: "Everyone in the class ______ required to attend the meeting.", options: ["are", "is", "were", "have been"], answer: 1, explain: "everyone 作主语视为单数，用 is。" },
    ],
  },
  {
    id: "prepositions",
    title: "介词搭配",
    subtitle: "固定搭配与语境",
    intro: "介词题先看搭配，再看语境。把动词、形容词、名词与介词的常见组合当成一个整体记忆。",
    rules: [
      { title: "动词 + 介词", text: "depend on, result in, account for, consist of, adapt to。", example: "The result depends on how hard you work." },
      { title: "形容词 + 介词", text: "be aware of, be responsible for, be capable of, be similar to。", example: "She is capable of solving the problem." },
      { title: "名词 + 介词", text: "access to, reason for, solution to, effect on, attitude towards。", example: "We need a solution to the problem." },
    ],
    examples: [
      { en: "His success resulted from years of practice.", zh: "他的成功来自多年的练习。" },
      { en: "The report accounts for the recent changes.", zh: "这份报告解释了最近的变化。" },
    ],
    quiz: [
      { q: "The new policy will have a great effect ______ small businesses.", options: ["to", "on", "for", "with"], answer: 1, explain: "have an effect on 是固定搭配，表示“对……有影响”。" },
      { q: "She is responsible ______ the daily operation of the team.", options: ["of", "for", "to", "with"], answer: 1, explain: "be responsible for 表示“对……负责”。" },
      { q: "The company is trying to adapt ______ the changing market.", options: ["with", "to", "for", "at"], answer: 1, explain: "adapt to 表示“适应”。" },
    ],
  },
];
