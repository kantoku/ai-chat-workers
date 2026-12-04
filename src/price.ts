// Gemini API の料金（Standard・100万トークンあたりのドル）と、円に直すときの為替
// ⚠️ 出典: https://ai.google.dev/gemini-api/docs/pricing （2026-12-04 に確認した gemini-3.1-flash-lite の値）。
//    料金は変わるので、使う前に公式で確かめて書き換える
export const PRICE_PER_MTOK = { input: 0.25, output: 1.5 } as const;
/** 円に直すときの為替（仮定。管理画面の見込みに使うだけ） */
export const YEN_PER_USD = 150;

/** トークン数から、料金の見込み（円）を出す */
export function estimateYen(inTokens: number, outTokens: number): number {
  const usd = (inTokens * PRICE_PER_MTOK.input + outTokens * PRICE_PER_MTOK.output) / 1_000_000;
  return usd * YEN_PER_USD;
}
