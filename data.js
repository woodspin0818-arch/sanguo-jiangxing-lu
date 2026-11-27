(function (global) {
  'use strict';

  var FACTIONS = {
    wei: {
      id: 'wei',
      short: '魏',
      name: '曹魏 · 奉诏定鼎',
      motto: '挟许都名器以令四方，宁担骂名先平乱局',
      color: '#C89B54',
      tint: '#261E14',
      banner: '#8E6B32'
    },
    shu: {
      id: 'shu',
      short: '蜀',
      name: '蜀汉 · 兴复汉室',
      motto: '明知王业偏安尤难，犹执孤火北向中原',
      color: '#63A982',
      tint: '#16241C',
      banner: '#386E51'
    },
    wu: {
      id: 'wu',
      short: '吴',
      name: '东吴 · 凭江立国',
      motto: '据长江天险观天下衅，守则固若金汤、攻则火烈风急',
      color: '#CF5A43',
      tint: '#291714',
      banner: '#9A3826'
    },
    qun: {
      id: 'qun',
      short: '群',
      name: '群雄 · 乱世自全',
      motto: '不拘门户正统，乱军之中唯凭智计与兵锋立身',
      color: '#9AA5B1',
      tint: '#1B1F24',
      banner: '#5E6874'
    }
  };

  var STAT_KEYS = [
    { key: 'ldr', label: '统率' },
    { key: 'war', label: '武力' },
    { key: 'int', label: '智力' },
    { key: 'pol', label: '政治' },
    { key: 'cha', label: '魅力' }
  ];

  // 经 768x1376 帅帐舆图画芯实测校准的七城错落坐标：地名统一置于城南（dy>0），红牙旗统一插于城北（y<0），7 局零撞字零粘连
  var MAP_NODES = [
    { id: 'luoyang', name: '洛阳', region: '司隶', x: 476, y: 440, dy: 23 },
    { id: 'guandu', name: '官渡', region: '兖州', x: 566, y: 444, dy: 23, qx: 521, qy: 422 },
    { id: 'longzhong', name: '隆中', region: '荆北', x: 426, y: 502, dy: 23, qx: 500, qy: 476 },
    { id: 'chibi', name: '赤壁', region: '江夏', x: 602, y: 502, dy: 23, qx: 516, qy: 524 },
    { id: 'fancheng', name: '樊城', region: '南阳', x: 518, y: 496, dy: 23, qx: 562, qy: 484 },
    { id: 'yiling', name: '夷陵', region: '西陵', x: 362, y: 508, dy: 23, qx: 438, qy: 518 },
    { id: 'luoshui', name: '洛水', region: '洛阳西', x: 386, y: 444, dy: 23, qx: 360, qy: 478 }
  ];

  var STEP_KANJI = ['壹', '贰', '叁', '肆', '伍', '陆', '柒'];

  var QUESTIONS = [
    {
      id: 'q1',
      stepLabel: '壹',
      year: '建安元年 · 公元 196 年',
      place: '洛阳残垣',
      nodeId: 'luoyang',
      backdropHeroes: ['caocao', 'liubei', 'sunquan'],
      title: '天子东归洛阳，迎还是不迎？',
      scene: '汉献帝逃回烧成白地的洛阳，随行公卿饿得挖野枣充饥。四方州牧都在观望——把皇帝接回来既费军粮，又怕成了群雄围攻的箭靶。',
      chroniclerIntro: '洛阳宫阙只剩断壁残垣。这一步棋，定的不是天子去留，而是主公往后三十年的旗号。',
      options: [
        {
          id: 'q1_a',
          tag: '奉天子令不臣',
          text: '趁四方诸侯迟疑，连夜发兵迎天子入许都，往后谁敢违命便是抗旨',
          feedback: '许都诏书在握！袁本初再想悔已迟了——只是北境大军压境，官渡风紧呐。',
          stats: { ldr: 6, war: 2, int: 6, pol: 10, cha: 4 },
          factions: { wei: 4, shu: 0, wu: 1, qun: 0 },
          heroes: { caocao: 6, simayi: 3, guojia: 4, sunquan: 2 }
        },
        {
          id: 'q1_b',
          tag: '据江东观虎斗',
          text: '不沾中原虚名，趁北方诸侯紧盯洛阳，先夺稳江东六郡渡口',
          feedback: '舍虚名而取实利！大江水寨既成，且看中原群雄在官渡如何厮杀。',
          stats: { ldr: 7, war: 5, int: 6, pol: 7, cha: 3 },
          factions: { wei: 0, shu: 0, wu: 4, qun: 2 },
          heroes: { sunquan: 6, zhouyu: 4, sunshangxiang: 4, jiaxu: 3 }
        },
        {
          id: 'q1_c',
          tag: '倾仓粮护遗民',
          text: '开仓分粮接济流亡旧臣与百姓，哪怕自家弃城也不负汉室名分',
          feedback: '城池虽失，十万军民却记住了主公仁义！转眼五年，官渡大营出了桩棘手案子……',
          stats: { ldr: 5, war: 6, int: 3, pol: 4, cha: 10 },
          factions: { wei: 0, shu: 4, wu: 0, qun: 1 },
          heroes: { liubei: 6, guanyu: 4, zhaoyun: 4, zhugeliang: 4 }
        }
      ]
    },
    {
      id: 'q2',
      stepLabel: '贰',
      year: '建安五年 · 公元 200 年',
      place: '官渡大营',
      nodeId: 'guandu',
      backdropHeroes: ['caocao', 'guojia', 'jiaxu'],
      title: '破营搜出一箱通敌书信',
      scene: '你以弱胜强刚烧毁敌军乌巢粮仓，清点战利品时，竟搜出自家帐下不少将校在战前暗通敌帅求活路的亲笔密信。新胜未稳，这箱信怎么发落？',
      chroniclerIntro: '帐外诸将都在偷偷打量那口木箱。这一把火点与不点，关系三军明日还肯不肯替你卖命。',
      options: [
        {
          id: 'q2_a',
          tag: '当众付之一炬',
          text: '一封不拆，召众将入帐当场烧尽：“强敌压境时连我都难自保，何况诸公”',
          feedback: '火光映红甲叶，写信之人汗透重衣，自此死心塌地！天下大势，也到了该问策荆襄的时候。',
          stats: { ldr: 8, war: 2, int: 7, pol: 9, cha: 8 },
          factions: { wei: 4, shu: 2, wu: 2, qun: 0 },
          heroes: { caocao: 6, liubei: 4, sunquan: 3, zhouyu: 2 }
        },
        {
          id: 'q2_b',
          tag: '秘留书信行间',
          text: '不动声色压进暗匣，借通信人之手故意向敌军残部走漏假粮道军情',
          feedback: '杀人不见血，一箱死信反成了诱敌入瓮的饵！只是中原渐定，下一步路在何方？',
          stats: { ldr: 5, war: 1, int: 10, pol: 7, cha: 1 },
          factions: { wei: 3, shu: 0, wu: 1, qun: 3 },
          heroes: { jiaxu: 6, guojia: 6, simayi: 5 }
        },
        {
          id: 'q2_c',
          tag: '辕门斩首立威',
          text: '按剑入帐，只揪出领头私通的两名校尉斩首号令，余者一概不问',
          feedback: '刀落血冷，全营鸦雀无声！军纪是立住了，且看隆中草庐里如何剖析这天下棋局。',
          stats: { ldr: 7, war: 10, int: 3, pol: 2, cha: 4 },
          factions: { wei: 1, shu: 2, wu: 2, qun: 3 },
          heroes: { lvbu: 7, guanyu: 5, sunshangxiang: 4, zhaoyun: 2 }
        }
      ]
    },
    {
      id: 'q3',
      stepLabel: '叁',
      year: '建安十二年 · 公元 207 年',
      place: '襄阳隆中',
      nodeId: 'longzhong',
      backdropHeroes: ['zhugeliang', 'liubei', 'guojia'],
      title: '天下将分，你择哪一条出山路？',
      scene: '北军已鲸吞冀青幽并四州，江东孙氏据险自守，另有汉室疏属三番五次踏雪叩门求计。乱世立身，你愿托付哪一种出路？',
      chroniclerIntro: '良禽择木而栖。有人图顺势建功，有人偏扶微末危局，也有人只求乱世活命——主公选哪桩？',
      options: [
        {
          id: 'q3_a',
          tag: '扶危主三分天下',
          text: '偏助尚无立锥之地的仁义之主，先取荆益二州，硬从强权嘴里分出半壁山河',
          feedback: '明知山有虎，偏向虎山行！话音未落，北军八十万水陆南下，赤壁江雾已浓……',
          stats: { ldr: 7, war: 3, int: 10, pol: 8, cha: 8 },
          factions: { wei: 0, shu: 5, wu: 1, qun: 0 },
          heroes: { zhugeliang: 7, liubei: 4, zhaoyun: 3 }
        },
        {
          id: 'q3_b',
          tag: '随霸主千里奔袭',
          text: '择兵强马壮的雄主效命，弃重辎轻骑越塞奇袭，一战定北方乾坤',
          feedback: '兵贵神速，白狼山一战定辽东！紧接着旌旗南指，大江之上已是战船蔽日。',
          stats: { ldr: 8, war: 7, int: 9, pol: 3, cha: 6 },
          factions: { wei: 3, shu: 0, wu: 3, qun: 2 },
          heroes: { guojia: 6, zhouyu: 5, lvbu: 4, caocao: 3 }
        },
        {
          id: 'q3_c',
          tag: '献奇策闭门远祸',
          text: '只替眼下能保你性命的人出谋，每献一计便辞赏退居幕后，绝不结党争权',
          feedback: '藏锋于袖，不争一时显赫！可大江南北战云密布，赤壁这一关谁也躲不过去。',
          stats: { ldr: 4, war: 2, int: 9, pol: 9, cha: 2 },
          factions: { wei: 2, shu: 0, wu: 1, qun: 5 },
          heroes: { jiaxu: 7, simayi: 5, sunquan: 3 }
        }
      ]
    },
    {
      id: 'q4',
      stepLabel: '肆',
      year: '建安十三年 · 公元 208 年',
      place: '赤壁大江',
      nodeId: 'chibi',
      backdropHeroes: ['zhouyu', 'sunquan', 'zhugeliang'],
      title: '北军八十万压境，主战还是主和？',
      scene: '北军水寨连绵百里，一封会猎江东的战书摆上帅案，堂下文臣大半劝你奉表迎降以保家眷富贵。满堂目光都盯着你腰间佩剑。',
      chroniclerIntro: '冬月江风刺骨。降，或许失了基业；战，一步踏错便是灰飞烟灭。这柄剑，砍还是不砍？',
      options: [
        {
          id: 'q4_a',
          tag: '拔剑斫案决死战',
          text: '一剑劈断公案：“再敢言降者与此案同！”趁东南风急放蒙冲火船直撞敌军水寨',
          feedback: '烈火照彻江天，八十万大军一夜溃散！十一年后，荆襄樊城的秋雨又涨起来了。',
          stats: { ldr: 10, war: 8, int: 8, pol: 3, cha: 8 },
          factions: { wei: 0, shu: 1, wu: 5, qun: 1 },
          heroes: { zhouyu: 7, sunshangxiang: 5, lvbu: 4, guanyu: 3 }
        },
        {
          id: 'q4_b',
          tag: '拨精兵进退留余',
          text: '先拨三万精锐给前线统帅试探虚实，自家坐镇后方主力，胜则扩地、败可守江',
          feedback: '前锋用命而根本稳固，真乃老成持重之主！转眼汉水暴涨，荆州兵锋已逼近许都。',
          stats: { ldr: 7, war: 3, int: 7, pol: 10, cha: 6 },
          factions: { wei: 2, shu: 0, wu: 4, qun: 2 },
          heroes: { sunquan: 7, simayi: 4, caocao: 3, jiaxu: 3 }
        },
        {
          id: 'q4_c',
          tag: '率轻骑突阵破围',
          text: '不等堂上诸公推诿争执，亲披重甲率本部精骑夜袭乌林水陆接应处',
          feedback: '单骑贯阵，万军辟易！大胜之后天下三分，可建安二十四年的樊城暗藏杀机……',
          stats: { ldr: 8, war: 10, int: 5, pol: 2, cha: 7 },
          factions: { wei: 0, shu: 4, wu: 1, qun: 2 },
          heroes: { zhaoyun: 7, guanyu: 5, lvbu: 5, sunshangxiang: 4 }
        }
      ]
    },
    {
      id: 'q5',
      stepLabel: '伍',
      year: '建安二十四年 · 公元 219 年',
      place: '荆襄樊城',
      nodeId: 'fancheng',
      backdropHeroes: ['guanyu', 'sunquan', 'zhaoyun'],
      title: '前线威震华夏，后方盟友换将',
      scene: '汉水秋霖暴涨，你刚水淹敌方七军生擒主将，中原震恐几欲迁都；可细作急报，江东盟友突然称病换回宿将，改派年轻书生接管陆口水军。',
      chroniclerIntro: '盛名之下最易轻敌。前头是唾手可得的樊城大功，后头是盟友示弱的陆口渡船——要功还是要稳？',
      options: [
        {
          id: 'q5_a',
          tag: '乘破竹之势强攻',
          text: '军威正盛岂容泄气！调荆州守军北上合力猛攻樊城，一举震垮北方中枢',
          feedback: '宁折不弯、气吞山河！然而白衣渡江烽火未举，三年后夷陵峡口已是白幡满江……',
          stats: { ldr: 8, war: 10, int: 4, pol: 1, cha: 7 },
          factions: { wei: 1, shu: 3, wu: 1, qun: 3 },
          heroes: { guanyu: 6, lvbu: 6, guojia: 4, zhouyu: 3 }
        },
        {
          id: 'q5_b',
          tag: '弃孤城回师固本',
          text: '临阵易帅必藏诈谋，当即解樊城之围，星夜撤主力回守江陵粮仓与沿江烽燧',
          feedback: '急流知退，荆襄城防固若金汤！纵如此，乱世盟约脆弱，夷陵那场手足风波终难避免。',
          stats: { ldr: 8, war: 4, int: 9, pol: 8, cha: 5 },
          factions: { wei: 2, shu: 4, wu: 1, qun: 1 },
          heroes: { zhaoyun: 6, zhugeliang: 5, simayi: 4, jiaxu: 4 }
        },
        {
          id: 'q5_c',
          tag: '布疑兵诱敌渡江',
          text: '故意再抽走两处江防营寨示弱，暗伏强弩艨艟于芦苇洲，等偷袭水军半渡击之',
          feedback: '以诈制诈，江面伏矢如雨！眼看三国仇怨越结越深，夷陵峡口的决断已在眼前。',
          stats: { ldr: 7, war: 6, int: 9, pol: 6, cha: 4 },
          factions: { wei: 2, shu: 0, wu: 4, qun: 2 },
          heroes: { sunshangxiang: 6, zhouyu: 4, guojia: 5, sunquan: 4 }
        }
      ]
    },
    {
      id: 'q6',
      stepLabel: '陆',
      year: '章武二年 · 公元 222 年',
      place: '夷陵峡口',
      nodeId: 'yiling',
      backdropHeroes: ['liubei', 'guanyu', 'sunshangxiang'],
      title: '手足遇害失荆州，伐吴还是隐忍？',
      scene: '生死与共的结义兄弟兵败身死、荆州尽失。群臣叩首苦谏：“国力未复，此时东征正遂了曹魏坐山观虎斗的心愿。”当年誓言在耳，这口气咽是不咽？',
      chroniclerIntro: '一边是桃园死生相托的旧盟，一边是满朝文武泣血拦谏的社稷。情义与江山撞在一起，最煎人心。',
      options: [
        {
          id: 'q6_a',
          tag: '倾国东征讨血债',
          text: '昔日盟誓岂是虚言！纵使押上半生攒下的基业顺江东下，这笔血仇也必亲手讨还',
          feedback: '七百里连营顺江而下，纵败于猇亭亦无愧兄弟！岁月流转，洛阳城里的终局近了。',
          stats: { ldr: 6, war: 8, int: 2, pol: 1, cha: 10 },
          factions: { wei: 0, shu: 5, wu: 0, qun: 2 },
          heroes: { liubei: 7, guanyu: 6, lvbu: 4, sunshangxiang: 4 }
        },
        {
          id: 'q6_b',
          tag: '咽血泪重修盟好',
          text: '强压悲愤接回东吴遣来的求和使臣，稳住东线，攒足十年兵粮再举师北伐',
          feedback: '忍常人所难忍，留住元气以图关中！转眼老辈英雄凋零，洛水秋风吹到了最后一局。',
          stats: { ldr: 8, war: 3, int: 9, pol: 10, cha: 6 },
          factions: { wei: 2, shu: 3, wu: 3, qun: 1 },
          heroes: { zhugeliang: 5, zhaoyun: 5, sunquan: 5, caocao: 4 }
        },
        {
          id: 'q6_c',
          tag: '耀兵境上坐收利',
          text: '陈兵白帝城摆出决战架势逼其割让边郡，转头坐看江东与北军在濡须口两败俱伤',
          feedback: '不动刀兵而收渔人之利！六局已过，且看这最后一局高平陵前夕，主公如何收官。',
          stats: { ldr: 6, war: 2, int: 10, pol: 9, cha: 3 },
          factions: { wei: 4, shu: 0, wu: 2, qun: 3 },
          heroes: { simayi: 5, jiaxu: 5, caocao: 4, guojia: 4 }
        }
      ]
    },
    {
      id: 'q7',
      stepLabel: '柒',
      year: '正始九年 · 公元 248 年',
      place: '洛水秋风',
      nodeId: 'luoshui',
      backdropHeroes: ['simayi', 'zhugeliang', 'jiaxu'],
      title: '功高遭忌夺兵权，终局怎么落子？',
      scene: '你替朝廷征战半生熬白了鬓发，少主宠信的宗室权臣却升你为虚职太傅、收走兵符，今日又派亲信登门探病试你虚实。人生收官一手，你如何自处？',
      chroniclerIntro: '半生戎马到了终章。是蛰伏待变一击夺权，是燃尽残躯守住臣节，还是急流勇退？落子便见真身！',
      options: [
        {
          id: 'q7_a',
          tag: '装病蛰伏夺城门',
          text: '故意手抖把汤药洒满衣襟骗走来使，暗蓄死士三千，等权臣出城祭陵那一日封锁洛阳',
          feedback: '洛水为誓，一剑封武库！七局已定，请奉玉玺。',
          stats: { ldr: 9, war: 5, int: 10, pol: 10, cha: 4 },
          factions: { wei: 5, shu: 0, wu: 1, qun: 2 },
          heroes: { simayi: 7, caocao: 5, sunquan: 3 }
        },
        {
          id: 'q7_b',
          tag: '鞠躬尽瘁守孤忠',
          text: '绝不染指少主社稷，哪怕明知油尽灯枯，也要留在军前校阅完最后一卷军籍',
          feedback: '秋风五丈原，臣节昭日月！七局已定，请奉玉玺。',
          stats: { ldr: 9, war: 5, int: 9, pol: 7, cha: 10 },
          factions: { wei: 0, shu: 5, wu: 2, qun: 0 },
          heroes: { zhugeliang: 6, zhaoyun: 5, liubei: 4, zhouyu: 4, guanyu: 3 }
        },
        {
          id: 'q7_c',
          tag: '解印阖门全终始',
          text: '当场奉还印绶遣散门客，从此闭门教子、不问朝堂是非，在猜忌漩涡里保满门平安',
          feedback: '急流解印绶，阖门享天年！七局已定，请奉玉玺。',
          stats: { ldr: 5, war: 7, int: 8, pol: 6, cha: 7 },
          factions: { wei: 1, shu: 0, wu: 2, qun: 5 },
          heroes: { jiaxu: 6, sunshangxiang: 6, guojia: 5, lvbu: 4 }
        }
      ]
    }
  ];

  // 12 位名将：引文全部据《三国志》及裴松之注原话/陈寿史评，判词与品藻词彻底去除现代模板腔
  var HEROES = [
    {
      id: 'caocao',
      name: '曹操',
      courtesy: '孟德',
      faction: 'wei',
      role: '治世奸雄',
      sealText: '魏武挥鞭',
      image: './assets/heroes/caocao.webp',
      baseStats: { ldr: 99, war: 72, int: 92, pol: 95, cha: 96 },
      moment: '建安五年 · 官渡焚毁通敌书信，以少胜多定河北大局',
      quote: '设使国家无有孤，不知当几人称帝，几人称王。',
      verdict: '众人还在观望风向时，你已经把诏书和兵粮攥进了自己掌心。礼法虚名拦不住你，唯才可用、唯势必争；纵使身后褒贬参半，破碎的北方终归是在你手里重新立起了法度。',
      traits: ['奉诏讨逆', '唯才是举', '横槊赋诗'],
      ally: { id: 'guojia', name: '郭嘉 · 奉孝', rel: '奇佐同心', callout: '许都樽酒尚温，谁是我帐下断十胜十败的郭奉孝？' },
      rival: { id: 'liubei', name: '刘备 · 玄德', rel: '青梅煮酒', callout: '天下英雄唯使君与孤——哪位刘玄德来共饮此杯？' }
    },
    {
      id: 'zhugeliang',
      name: '诸葛亮',
      courtesy: '孔明',
      faction: 'shu',
      role: '鞠躬孤臣',
      sealText: '武侯遗风',
      image: './assets/heroes/zhugeliang.webp',
      baseStats: { ldr: 93, war: 38, int: 100, pol: 98, cha: 93 },
      moment: '建安十二年 · 隆中未出茅庐定三分，五丈原抱病督师',
      quote: '鞠躬尽瘁，死而后已；至于成败利钝，非臣之明所能逆睹也。',
      verdict: '草庐里把天下强弱算得最透的人是你，最后甘愿挑起最窄、最苦那副担子的人也是你。受人之托便终人之事，哪怕国小兵弱、星落秋风，只要一息尚存，北伐的旌旗就不肯倒下。',
      traits: ['隆中定计', '赏罚必信', '矢志北伐'],
      ally: { id: 'liubei', name: '刘备 · 玄德', rel: '鱼水君臣', callout: '隆中三分策已成，可有三顾草庐的刘玄德？' },
      rival: { id: 'simayi', name: '司马懿 · 仲达', rel: '祁山对垒', callout: '五丈原前羽扇轻摇，司马仲达可敢出营一战？' }
    },
    {
      id: 'simayi',
      name: '司马懿',
      courtesy: '仲达',
      faction: 'wei',
      role: '鹰视冢虎',
      sealText: '鹰视狼顾',
      image: './assets/heroes/simayi.webp',
      baseStats: { ldr: 97, war: 63, int: 97, pol: 94, cha: 82 },
      moment: '正始十年 · 装病赚过曹爽耳目，高平陵一日收尽京师兵权',
      quote: '军事大要有五，能战当战，不能战当守，不能守当走，余二事惟有降与死耳。',
      verdict: '少年豪杰爱争一城一池的输赢，你却肯把锋芒藏进深宅，静静熬过几代对手的盛年。受辱时不辩、失势时不躁，等执刀人松懈出城的那半日空当，你一击便换了洛阳天地。',
      traits: ['坚壁挫锐', '藏器待时', '老谋深算'],
      ally: { id: 'jiaxu', name: '贾诩 · 文和', rel: '敛锋同道', callout: '闭门静听洛阳风雨，可有看透虚实的同道中人？' },
      rival: { id: 'zhugeliang', name: '诸葛亮 · 孔明', rel: '渭水相持', callout: '天下奇才唯服孔明——可有诸葛亮再来对弈一局？' }
    },
    {
      id: 'zhouyu',
      name: '周瑜',
      courtesy: '公瑾',
      faction: 'wu',
      role: '江左风流',
      sealText: '雄姿英发',
      image: './assets/heroes/zhouyu.webp',
      baseStats: { ldr: 97, war: 71, int: 96, pol: 86, cha: 95 },
      moment: '建安十三年 · 堂前条陈北军四忌请兵三万，赤壁烈火破连环船',
      quote: '大丈夫处世，遇知己之主，外托君臣之义，内结骨肉之恩。',
      verdict: '平日雅量高致、精通音律，众人以为你是温润世家郎，直到大军压江、满堂惊惶劝降之时，唯独你从容剖明北军四忌，请精兵三万进驻夏口。一旦决意迎敌，赢就赢得烈火漫天、干脆利落。',
      traits: ['雄烈胆略', '雅量高致', '谈笑焚舟'],
      ally: { id: 'sunquan', name: '孙权 · 仲谋', rel: '江东柱石', callout: '三万水军已列阵夏口，谁是托付兵符的孙仲谋？' },
      rival: { id: 'zhugeliang', name: '诸葛亮 · 孔明', rel: '赤壁争锋', callout: '江上东风正急，哪位诸葛孔明敢登舟共饮？' }
    },
    {
      id: 'guanyu',
      name: '关羽',
      courtesy: '云长',
      faction: 'shu',
      role: '威震华夏',
      sealText: '义薄云天',
      image: './assets/heroes/guanyu.webp',
      baseStats: { ldr: 95, war: 98, int: 76, pol: 62, cha: 94 },
      moment: '建安二十四年 · 汉水暴涨淹七军擒于禁，声势震动许都',
      quote: '吾受刘将军厚恩，誓以共死，不可背之。',
      verdict: '千金封赏留不住你，白马阵前斩颜良报完了恩，挂印封金也要千里寻回故主。一辈子恩怨摆在明处、傲骨刻进眉宇，善待士卒却看轻士大夫，宁可玉碎麦城也不向宵小低头。',
      traits: ['挂印封金', '刮骨疗毒', '刚而自矜'],
      ally: { id: 'liubei', name: '刘备 · 玄德', rel: '誓同生死', callout: '青龙刀饮露未寒，桃园旧盟的玄德与子龙何在？' },
      rival: { id: 'sunquan', name: '孙权 · 仲谋', rel: '荆襄宿怨', callout: '荆州寸土不借——江东孙仲谋可敢正面一战？' }
    },
    {
      id: 'guojia',
      name: '郭嘉',
      courtesy: '奉孝',
      faction: 'wei',
      role: '天纵奇佐',
      sealText: '算无遗策',
      image: './assets/heroes/guojia.webp',
      baseStats: { ldr: 80, war: 22, int: 99, pol: 84, cha: 91 },
      moment: '建安十二年 · 料敌千里弃辎重奇袭白狼山，遗计定辽东',
      quote: '兵贵神速。今千里袭人，辎重多而难以趋利，不如轻兵兼道以出。',
      verdict: '世俗礼法拘不住你，旁人还在数敌我有多少兵马钱粮，你一眼便瞧破对手主帅性格里的裂痕。行事潇洒不羁，献策却招招奇险致命，一场千里奔袭便抵旁人十年苦战。',
      traits: ['十胜论势', '兵贵神速', '通达放诞'],
      ally: { id: 'caocao', name: '曹操 · 孟德', rel: '知己明公', callout: '帐中温酒未冷，哪位曹孟德来听这十胜十败之论？' },
      rival: { id: 'jiaxu', name: '贾诩 · 文和', rel: '奇正殊途', callout: '我行奇险他求自全——不知贾文和以为然否？' }
    },
    {
      id: 'zhaoyun',
      name: '赵云',
      courtesy: '子龙',
      faction: 'shu',
      role: '白袍孤胆',
      sealText: '一身是胆',
      image: './assets/heroes/zhaoyun.webp',
      baseStats: { ldr: 92, war: 96, int: 78, pol: 70, cha: 93 },
      moment: '建安十三年 · 当阳长坂单骑还入乱军，护幼主与甘夫人免难',
      quote: '霍去病以匈奴未灭，无用家为；今国贼非但匈奴，未可求安也。',
      verdict: '平定益州分赐田宅时你力劝归还百姓，可每逢大军受挫、阵脚危急，单骑杀回乱军救人的必定是你。冲阵敢拼性命，朝堂敢进逆耳之言，乱世名将里最难得这份干净与笃定。',
      traits: ['长坂救主', '辞赐归民', '公忠体国'],
      ally: { id: 'zhugeliang', name: '诸葛亮 · 孔明', rel: '汉中羽翼', callout: '白袍银枪已在帐前，孔明丞相只管传令发兵！' },
      rival: { id: 'caocao', name: '曹操 · 孟德', rel: '景山惜将', callout: '当年景山顶上勒马问名号的曹孟德，如今何在？' }
    },
    {
      id: 'jiaxu',
      name: '贾诩',
      courtesy: '文和',
      faction: 'qun',
      role: '明哲善终',
      sealText: '算尽全身',
      image: './assets/heroes/jiaxu.webp',
      baseStats: { ldr: 84, war: 28, int: 98, pol: 90, cha: 68 },
      moment: '建安二年 · 宛城献计大破强敌，晚年入魏闭门自守位至三公',
      quote: '用兵之道，先胜后战，量敌论将，故举无遗策。',
      verdict: '满堂高谈忠义名节的时候，你只看谁手里的刀快、谁帐中的粮足。平生献计不多，可每一策都能撬翻整座棋局；事成之后立刻阖门谢客、儿女不攀高门，在猜忌最重的朝堂安稳活到终老。',
      traits: ['料敌深远', '阖门自守', '乱世善终'],
      ally: { id: 'simayi', name: '司马懿 · 仲达', rel: '深藏若虚', callout: '朝堂风急少开口——可有同道司马仲达共品清茶？' },
      rival: { id: 'guojia', name: '郭嘉 · 奉孝', rel: '险稳之辨', callout: '他赌天命奇险，我求阖门久安——郭奉孝怎看？' }
    },
    {
      id: 'sunquan',
      name: '孙权',
      courtesy: '仲谋',
      faction: 'wu',
      role: '坐断东南',
      sealText: '紫髯雄主',
      image: './assets/heroes/sunquan.webp',
      baseStats: { ldr: 89, war: 68, int: 86, pol: 93, cha: 92 },
      moment: '建安二十四年 · 奇袭江陵尽收荆州，夷陵拜陆逊稳守三江',
      quote: '能用众力，则无敌于天下矣；能用众智，则无畏于圣人矣。',
      verdict: '父兄留下的江东基业落在十九岁的你肩上，该硬时敢任周瑜赤壁纵火、陆逊夷陵破敌，该软时也能向北称臣换几年喘息。擅长借众人之力制衡大局，把江东六郡守得铁桶一般。',
      traits: ['任贤勿贰', '屈伸有度', '雄踞江东'],
      ally: { id: 'zhouyu', name: '周瑜 · 公瑾', rel: '公瑾托孤', callout: '建业水师已整备完毕，谁是替孤执掌帅印的周公瑾？' },
      rival: { id: 'caocao', name: '曹操 · 孟德', rel: '濡须相拒', callout: '春水方生濡须口——北岸的曹孟德还敢乘舟南望吗？' }
    },
    {
      id: 'lvbu',
      name: '吕布',
      courtesy: '奉先',
      faction: 'qun',
      role: '辕门飞将',
      sealText: '虓虎无双',
      image: './assets/heroes/lvbu.webp',
      baseStats: { ldr: 88, war: 100, int: 42, pol: 30, cha: 78 },
      moment: '建安元年 · 辕门百五十步引弓射中画戟小支，立解两军死斗',
      quote: '诸君观布射戟小支，一发中者诸君当解去，不中可留决斗！',
      verdict: '礼教盟约在你眼里都不如掌中方天戟、胯下赤兔马实在。谁想拿上下尊卑捆住你的手脚，你反手便掀翻他的帅帐；纵使在群雄合围里败亡下邳，这身纵横天下的悍勇也没人能抹去。',
      traits: ['辕门射戟', '轻狡反复', '勇冠三军'],
      ally: { id: 'sunshangxiang', name: '孙尚香 · 枭姬', rel: '刚猛不羁', callout: '画戟指天不拜诸侯——可有不服礼法管束的豪杰？' },
      rival: { id: 'guanyu', name: '关羽 · 云长', rel: '骁勇争锋', callout: '赤兔马嘶风正烈，关云长可敢再来阵前比试刀戟？' }
    },
    {
      id: 'liubei',
      name: '刘备',
      courtesy: '玄德',
      faction: 'shu',
      role: '弘毅宽厚',
      sealText: '昭烈仁风',
      image: './assets/heroes/liubei.webp',
      baseStats: { ldr: 86, war: 76, int: 79, pol: 84, cha: 99 },
      moment: '建安二十四年 · 汉中斩夏侯渊进位称王，聚拢四方寒门志士',
      quote: '勿以恶小而为之，勿以善小而不为；惟贤惟德，能服于人。',
      verdict: '前半生屡战屡败、寄人篱下，可无论退到多窘迫的境地，总有一班猛将谋臣甘愿弃了高官随你流亡。待人赤诚让你白手挣下蜀汉帝业，那份割舍不下的兄弟旧情却也成了你暮年最大的痛。',
      traits: ['折而不挠', '得人死力', '宽仁有度'],
      ally: { id: 'zhugeliang', name: '诸葛亮 · 孔明', rel: '如鱼得水', callout: '半生飘零终立汉中，我的孔明与云长今在何处？' },
      rival: { id: 'caocao', name: '曹操 · 孟德', rel: '两雄难容', callout: '许都雷声一震至今未忘，曹孟德别来无恙否？' }
    },
    {
      id: 'sunshangxiang',
      name: '孙尚香',
      courtesy: '枭姬',
      faction: 'wu',
      role: '弓腰枭姬',
      sealText: '巾帼刚猛',
      image: './assets/heroes/sunshangxiang.webp',
      baseStats: { ldr: 82, war: 87, int: 78, pol: 68, cha: 90 },
      moment: '建安十六年 · 侍婢百余人皆亲自执刀侍立，荆州诸将入室皆凛然',
      quote: '才捷刚猛，有诸兄之风，侍婢百余人，皆亲执刀侍立。',
      verdict: '生在钟鸣鼎食的江东孙氏，偏不爱红妆爱武装。哪怕被推入两国联姻的棋局，闺阁之外照样列满百名执刀侍女，进退去留全凭自家心意决断，半点不受旁人拿捏。',
      traits: ['才捷刚猛', '执刀侍立', '诸兄之风'],
      ally: { id: 'zhaoyun', name: '赵云 · 子龙', rel: '江渚敬惮', callout: '角弓劲矢不输儿郎，可有胆色相投的豪杰共论天下？' },
      rival: { id: 'liubei', name: '刘备 · 玄德', rel: '大江分袂', callout: '荆吴烟水两茫茫，当年入室心凛的刘玄德可还记得？' }
    }
  ];

  function evaluateFate(choiceIds) {
    var rawStats = { ldr: 0, war: 0, int: 0, pol: 0, cha: 0 };
    var rawFactions = { wei: 0, shu: 0, wu: 0, qun: 0 };
    var heroAffinity = {};
    var i, j, q, opt, k;

    for (i = 0; i < HEROES.length; i += 1) {
      heroAffinity[HEROES[i].id] = 0;
    }

    for (i = 0; i < QUESTIONS.length; i += 1) {
      q = QUESTIONS[i];
      opt = null;
      for (j = 0; j < q.options.length; j += 1) {
        if (q.options[j].id === choiceIds[i]) {
          opt = q.options[j];
          break;
        }
      }
      if (!opt) continue;
      for (k in opt.stats) {
        if (Object.prototype.hasOwnProperty.call(opt.stats, k)) {
          rawStats[k] += opt.stats[k];
        }
      }
      for (k in opt.factions) {
        if (Object.prototype.hasOwnProperty.call(opt.factions, k)) {
          rawFactions[k] += opt.factions[k];
        }
      }
      for (k in opt.heroes) {
        if (Object.prototype.hasOwnProperty.call(opt.heroes, k)) {
          heroAffinity[k] = (heroAffinity[k] || 0) + opt.heroes[k];
        }
      }
    }

    var normStats = {};
    for (i = 0; i < STAT_KEYS.length; i += 1) {
      k = STAT_KEYS[i].key;
      var v = Math.round(44 + Math.min(55, Math.max(0, (rawStats[k] - 12) * 1.15)));
      normStats[k] = Math.max(45, Math.min(99, v));
    }

    var bestHero = HEROES[0];
    var bestScore = -99999;

    for (i = 0; i < HEROES.length; i += 1) {
      var h = HEROES[i];
      var direct = (heroAffinity[h.id] || 0) * 3.1;
      var facBonus = (rawFactions[h.faction] || 0) * 1.15;
      var dist = 0;
      for (j = 0; j < STAT_KEYS.length; j += 1) {
        k = STAT_KEYS[j].key;
        var diff = normStats[k] - h.baseStats[k];
        dist += diff * diff;
      }
      var statSim = Math.max(0, 26 - Math.sqrt(dist) * 0.32);
      var total = direct + facBonus + statSim;
      if (total > bestScore) {
        bestScore = total;
        bestHero = h;
      }
    }

    var finalStats = {};
    for (i = 0; i < STAT_KEYS.length; i += 1) {
      k = STAT_KEYS[i].key;
      finalStats[k] = Math.max(38, Math.min(100, Math.round(bestHero.baseStats[k] * 0.68 + normStats[k] * 0.32)));
    }

    var matchRate = Math.max(82, Math.min(98, Math.round(76 + bestScore * 0.24)));

    return {
      hero: bestHero,
      faction: FACTIONS[bestHero.faction],
      stats: finalStats,
      rawStats: rawStats,
      rawFactions: rawFactions,
      matchRate: matchRate
    };
  }

  global.SANGUO_DATA = {
    FACTIONS: FACTIONS,
    STAT_KEYS: STAT_KEYS,
    MAP_NODES: MAP_NODES,
    STEP_KANJI: STEP_KANJI,
    QUESTIONS: QUESTIONS,
    HEROES: HEROES,
    evaluateFate: evaluateFate
  };
})(window);
