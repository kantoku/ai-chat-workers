#!/usr/bin/env bash
# 完了の前に流す。全部 PASS で exit 0
cd "$(dirname "$0")/.." || exit 1
fail=0
check() { if eval "$2" >/dev/null 2>&1; then echo "  PASS  $1"; else echo "  FAIL  $1"; fail=1; fi; }

check "テスト" "npm test"
check "型チェック" "npx tsc --noEmit"
check ".dev.vars が git に入らない" "git check-ignore -q .dev.vars"
check "ALLOWED_ORIGINS が * でない" "! grep -q '\"ALLOWED_ORIGINS\": *\"\\*\"' wrangler.jsonc"
check "console.log を残していない" "! grep -rn 'console\\.log' src --include=*.ts"
check "test-d1 を本番のコードから読んでいない" "! grep -ln \"test-d1\" src/index.ts src/chat.ts src/admin.ts src/db.ts src/gemini.ts"

if [ $fail -eq 0 ]; then echo "== 全項目 PASS =="; else echo "== FAIL あり =="; fi
exit $fail
