import type { DemoCopy } from "./en";

export const zh: DemoCopy = {
  notice: "演示中的同学和 AI 回复均为模拟",
  restart: "重新开始演示",
  exit: "退出演示",
  you: "你",
  thinking: "思考中",
  submitted: "已提交",
  explaining: "正在讲解",
  typing: (name) => `${name} 正在输入`,
  hello: "考前再来一道？",
  welcome: "先各自选，再对答案。",
  privateHint: "大家先独立作答。",
  drop: "自由落体",
  question:
    "在真空中，从同一高度同时松开一个 1 kg 的球和一个 3 kg 的球。哪个先落地？",
  first: { heavy: "3 kg 的球", light: "1 kg 的球", equal: "两个球同时落地" },
  confidence: (value) => `把握程度 ${value}/5`,
  reviewing: "正在对比大家的私密答案…",
  diagnosis: {
    heavy: "你选了 3 kg 的球。",
    light: "你选了 1 kg 的球。",
    equal: "你觉得两个球会同时落地。答对了！",
  },
  coach: {
    teach: {
      low: "你还不太确定。试着跟 Leo 说说你的想法。",
      mid: "给 Leo 讲讲，看看自己的推理是否说得通。",
      high: "你很有把握。给 Leo 讲讲原因吧。",
    },
    ask: {
      low: "你还不太确定。问问 Maya，质量变了，什么也会跟着变？",
      mid: "听听 Maya 的思路，再看看你的判断是否成立。",
      high: "你刚才很有把握。试着找找 Maya 的推理有没有漏洞。",
    },
  },
  split: {
    teach: "大家的答案不一样，我安排你和 Leo 一组。",
    ask: "大家的答案不一样，我请 Maya 来讲讲她的思路。",
  },
  opening: {
    teach: "等等，3 kg 的球受到的重力不是更大吗？",
    ask: "我把 3 kg 的球想成三个绑在一起的 1 kg 小球。",
  },
  prompt: { teach: "你会怎么给 Leo 解释？", ask: "你想问 Maya 什么？" },
  replies: {
    teach: {
      force: "对，但要让它有同样的加速度，所需的力也是 3 倍。",
      bundle: "想象一下，三个 1 kg 的球正往下落，绑在一起就会落得更快吗？",
    },
    ask: {
      force: "那重力不就变成原来的 3 倍了吗？",
      bundle: "绑在一起会影响它们下落的速度吗？",
    },
  },
  answer: {
    force: "对，重力变成了 3 倍，质量也变成了 3 倍。算出来的加速度一样。",
    bundle: "每个球都受到重力。绑在一起，每千克受到的重力还是一样的。",
  },
  followUp: "那羽毛怎么就比硬币落得慢呢？",
  resolution: "空气阻力对羽毛的影响更大。把空气抽掉，它们就同时落地了。",
  test: "同时松开两个球",
  landed: "两个球同时落地。",
  insight:
    "质量变成 3 倍，重力也变成 3 倍。每千克受到的重力相同，所以两个球加速得一样快。",
  replayMotion: "重播动画",
  nextQuestion: "换个情境试试",
  toss: "竖直上抛",
  transfer:
    "还是在真空中，这次从同一高度以相同的初速度把两个球竖直向上抛。哪个升得更高？",
  second: { light: "1 kg 的球", equal: "两个球升得一样高", heavy: "3 kg 的球" },
  check: "检查答案",
  review: {
    light: "较轻的球受到的重力更小，但也更容易减速。",
    heavy: "较重的球更难减速，但它受到的重力也更大。",
    equal: "两个球升得一样高。",
  },
  connection:
    "正如 Maya 说的，两个球向下的加速度相同。上升时，它们减速得一样快，速度降到零时到达同一高度。",
  seeMemory: "查看会话 Memory",
  concepts: "自由落体、质量与加速度",
  local: "演示中的回答只保留在当前标签页。",
  takeaway: "讨论要点",
  strength: {
    both: "你正确判断出两个球会同时落地，上抛时也会升到同一高度。",
    first: "你正确判断出两个球会同时落地。",
    second: "换到上抛的情境，你正确判断出两个球会升到同一高度。",
    force: "你追问了重力如何随质量变化。",
    bundle: "你问了把球绑在一起有什么影响，借此检验 Maya 的思路。",
  },
  practice: {
    both: "空气阻力会怎样改变结果？",
    first: "为什么上升时重力让两个球减速得一样快？",
    second: "为什么力更大，加速度却不一定更大？",
    neither: "力和质量如何共同决定加速度？",
  },
  next: {
    both: "比较一张平铺的纸和一个纸团下落的情况，先考虑有空气时，再考虑真空中。",
    first: "画出两个球从抛出到最高点的速度变化图，每隔一秒标出各自的速度。",
    second: "用 Maya 的三个小球的例子，给朋友讲讲两个球为什么同时落地。",
    neither: "比较两个球每千克受到的重力，再预测一次哪个球先落地。",
  },
  invite: "和同学一起备考",
  invitation: "选个下次考试要复习的主题，把房间码发给同学。",
  create: "创建学习房间",
  join: "加入房间",
  replay: "再体验一次",
};
