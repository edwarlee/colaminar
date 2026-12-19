import type { DemoCopy } from "./en";

export const zh: DemoCopy = {
  guest: "访客",
  ai: "AI",
  unavailable: "暂时无法连接 AI 服务，请重试。",
  limited: "请求过多，请稍后再试。",
  drop: "自由落体",
  question:
    "在真空中，从同一高度同时松开一个 1 kg 的球和一个 3 kg 的球。哪个先落地？",
  first: {
    heavy: "3 kg 的球",
    light: "1 kg 的球",
    equal: "两个球同时落地",
  },
  insight:
    "质量变成 3 倍，重力也变成 3 倍。每千克受到的重力相同，所以两个球加速得一样快。",
  toss: "竖直上抛",
  transfer:
    "还是在真空中，这次从同一高度以相同的初速度把两个球竖直向上抛。哪个升得更高？",
  second: {
    light: "1 kg 的球",
    equal: "两个球升得一样高",
    heavy: "3 kg 的球",
  },
  connection:
    "和下落时一样，两个球向下的加速度相同。上升时，它们减速得一样快，在同一高度达到最高点。",
  strength: {
    both: "你正确判断出两个球会同时落地，上抛时也会升到同一高度。",
    first: "你正确判断出两个球会同时落地。",
    second: "换到上抛的情境，你正确判断出两个球会升到同一高度。",
    neither: "你分别预测了两个球下落和上抛时的运动情况。",
  },
  practice: {
    both: "空气阻力会怎样改变结果？",
    first: "为什么上升时重力让两个球减速得一样快？",
    second: "为什么力更大，加速度却不一定更大？",
    neither: "力和质量如何共同决定加速度？",
  },
};
