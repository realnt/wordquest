/* Synthetic Book B for #73 multi-book architecture verification.
 * Loaded as an optional catalog book; activates only when explicitly opened,
 * enabled in tests, or when synthetic-b progress exists in localStorage.
 */
(function (root) {
  'use strict';
  root.WORDQUEST_BOOKS = root.WORDQUEST_BOOKS || {};
  root.WORDQUEST_BOOKS['synthetic-b'] = {
    bookId: 'synthetic-b',
    title: 'Synthetic Book B',
    shortTitle: 'Book B',
    units: ['u1', 'u2'],
    meta: {
      u1: {
        title: 'Space & Discovery',
        tagline: 'Orbital Lab',
        theme: 'Cross-book recall · synthetic test',
        focus: 'Synthetic Unit 1 sharing mission indices (u1:m0) and overlapping words with G7A.',
        focusZh: '合成第一单元，用于验证跨册命名空间与同词同日保护。',
        emoji: '🛰️',
        source: 'Synthetic fixture'
      },
      u2: {
        title: 'Navigation Signals',
        tagline: 'Star Chart',
        theme: 'Direction · synthetic test',
        focus: 'Synthetic Unit 2 for cross-book Continue, Today, and Mistakes.',
        focusZh: '合成第二单元，用于验证跨册续练与复习。',
        emoji: '🧭',
        source: 'Synthetic fixture'
      }
    },
    glossaries: {
      u1: [
        ['creative', '有创意的（合成册语境）'],
        ['brave', '勇敢的（合成册语境）'],
        ['nebula', '星云']
      ],
      u2: [
        ['orbit', '轨道；绕……运行'],
        ['compass', '指南针']
      ]
    },
    missions: {
      u1: [
        {
          missionId: 'synthetic-b:u1:m0',
          word: 'creative',
          title: 'Design the Rover',
          titleZh: '设计探测车',
          scene: 'The robotics team needs an original arm to pick up moon rocks.',
          sceneZh: '机器人小组需要一条有创意的机械臂来抓取月岩。',
          question: 'Which adjective means able to invent original ideas?',
          questionZh: '哪个形容词表示富有独创想法的？',
          mode: 'choice',
          options: ['creative', 'silent', 'fragile'],
          answer: 0,
          hints: ['Think of CREATE.', 'Ends with -IVE.'],
          hintsZh: ['联想动词 CREATE。', '以 -IVE 结尾。'],
          explain: 'CREATIVE means producing original and useful ideas.',
          explainZh: 'CREATIVE 表示有创造力的。',
          connection: 'Synthetic Book B sense check for CREATIVE.',
          connectionZh: '合成册 B 对 CREATIVE 的独立语境练习。',
          tag: 'word formation'
        },
        {
          missionId: 'synthetic-b:u1:m1',
          word: 'brave',
          title: 'First EVA Walk',
          titleZh: '首次舱外行走',
          scene: 'The astronaut steps outside the station calmly despite the dark void.',
          sceneZh: '宇航员面对深空依然沉着地走出空间站。',
          question: 'Which word describes facing danger without fear?',
          questionZh: '哪个词表示面对危险毫不退缩？',
          mode: 'choice',
          options: ['timid', 'brave', 'sleepy'],
          answer: 1,
          hints: ['Opposite of afraid.', 'Starts with BR-.'],
          hintsZh: ['与“胆小”相反。', '以 BR- 开头。'],
          explain: 'BRAVE means ready to face danger or difficulty with courage.',
          explainZh: 'BRAVE 表示勇敢的。',
          connection: 'Shared word with G7A Unit 2, tracked on its own mission ID.',
          connectionZh: '与 G7A 第二单元同词，拥有独立任务编号。',
          tag: 'word meaning'
        },
        {
          missionId: 'synthetic-b:u1:m2',
          word: 'nebula',
          title: 'Glowing Cloud',
          titleZh: '发光星云',
          scene: 'Through the telescope, a huge cloud of dust and gas glows softly.',
          sceneZh: '望远镜里出现一团发出微光的星际尘埃与气体。',
          question: 'Build the astronomy noun for this glowing cloud.',
          questionZh: '拼出表示“星云”的单词。',
          mode: 'build',
          parts: ['neb', 'ula', 'ing'],
          answerParts: ['neb', 'ula'],
          hints: ['Starts with NEB-.', 'Ends with -ULA.'],
          hintsZh: ['以 NEB- 开头。', '以 -ULA 结尾。'],
          explain: 'NEBULA is a giant cloud of gas and dust in space.',
          explainZh: 'NEBULA 表示星云。',
          connection: 'Synthetic build mission.',
          connectionZh: '合成拼词关卡。',
          tag: 'astronomy'
        }
      ],
      u2: [
        {
          missionId: 'synthetic-b:u2:m0',
          word: 'orbit',
          title: 'Keep the Path',
          titleZh: '保持轨道',
          scene: 'The satellite circles Earth every ninety minutes on a steady path.',
          sceneZh: '卫星每隔九十分钟沿着稳定路径绕地球运行一圈。',
          question: 'Which word names this curved path around a planet?',
          questionZh: '哪个词表示围绕行星运行的轨道？',
          mode: 'choice',
          options: ['orbit', 'anchor', 'tunnel'],
          answer: 0,
          hints: ['A curved path in space.', 'Starts with OR-.'],
          hintsZh: ['太空中的环形路径。', '以 OR- 开头。'],
          explain: 'ORBIT is the curved path of an object around a star or planet.',
          explainZh: 'ORBIT 表示轨道。',
          connection: 'Synthetic Book B Unit 2.',
          connectionZh: '合成册 B 第二单元。',
          tag: 'word meaning'
        },
        {
          missionId: 'synthetic-b:u2:m1',
          word: 'compass',
          title: 'Find North',
          titleZh: '寻找北方',
          scene: 'The needle always points north so hikers do not lose their way.',
          sceneZh: '指针总是指向北方，帮助徒步者不迷路。',
          question: 'Which instrument shows direction?',
          questionZh: '哪个工具用来指明方向？',
          mode: 'choice',
          options: ['compass', 'lantern', 'whistle'],
          answer: 0,
          hints: ['Its needle points north.', 'Starts with COM-.'],
          hintsZh: ['指针指向北方。', '以 COM- 开头。'],
          explain: 'A COMPASS shows magnetic north and other directions.',
          explainZh: 'COMPASS 表示指南针。',
          connection: 'Synthetic Book B Unit 2.',
          connectionZh: '合成册 B 第二单元。',
          tag: 'word meaning'
        }
      ]
    }
  };
})(typeof window === 'object' ? window : (typeof globalThis === 'object' ? globalThis : this));
