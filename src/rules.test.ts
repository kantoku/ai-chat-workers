import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isUnknownAnswer, needsFixedReply } from './rules.ts';
import { maskPersonal } from './pii.ts';

test('症状・お薬・診断の相談は AI に回さない', () => {
  for (const q of [
    '熱があるのですが受診できますか', '咳が止まりません', 'お腹が痛いです', '頭がいたくて',
    'ロキソニンを飲んでもいいですか', '薬の飲み合わせが心配', 'この数値は病気ですか', '救急で行くべき？',
    'ネツがある', '　熱　が　出た', 'インフルエンザに感染してるかも',
  ]) assert.equal(needsFixedReply(q), true, q);
});

test('案内の質問は AI に回す', () => {
  for (const q of [
    '土曜日は何時までですか', '駐車場はありますか', '予約は必要ですか', '発熱外来は何時からですか',
    'お薬手帳は必要ですか', '持ち物を教えて', '会社の健康診断はできますか', '健康診断の結果はいつ', 'インフルエンザの予防接種はいつから', '診察券を忘れました',
  ]) assert.equal(needsFixedReply(q), false, q);
});

test('「案内に無い」と答えたかを見分ける', () => {
  assert.equal(isUnknownAnswer('その件は案内に載っていないため、お電話で受付におたずねください。'), true);
  assert.equal(isUnknownAnswer('申し訳ありません、案内には記載がございません。'), true);
  assert.equal(isUnknownAnswer('土曜日は9:00〜12:30まで診療しています。'), false);
});

test('電話番号とメールを伏せる', () => {
  assert.equal(maskPersonal('090-1234-5678 にかけて'), '［電話］ にかけて');
  assert.equal(maskPersonal('tanaka@example.com です'), '［メール］ です');
  assert.equal(maskPersonal('9時に行きます'), '9時に行きます');
});
