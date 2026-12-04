-- 答えられなかった質問（電話番号・メールは伏せてから入れる）。同じ質問は回数を足す
CREATE TABLE questions (
  id       INTEGER PRIMARY KEY,
  norm     TEXT NOT NULL UNIQUE,          -- まとめるための形（空白・記号を落とした文）
  text     TEXT NOT NULL,                 -- 最初に来たときの文（伏せたもの）
  count    INTEGER NOT NULL DEFAULT 1,
  first_at TEXT NOT NULL,
  last_at  TEXT NOT NULL,
  status   TEXT NOT NULL DEFAULT 'open'   -- open（未回答）/ answered（答えた）/ dismissed（答えない）
);

-- クリニックの人が管理画面で書いた「よくある質問」。AI に毎回渡し、サイトの Q&A にも出す
CREATE TABLE faq (
  id         INTEGER PRIMARY KEY,
  question   TEXT NOT NULL,
  answer     TEXT NOT NULL,
  created_at TEXT NOT NULL
);

-- 1日ごとの利用量（Gemini を呼んだ回数とトークン数）。料金の見込みと、1日の上限に使う
CREATE TABLE usage (
  day        TEXT PRIMARY KEY,              -- YYYY-MM-DD（日本時間）
  requests   INTEGER NOT NULL DEFAULT 0,
  in_tokens  INTEGER NOT NULL DEFAULT 0,
  out_tokens INTEGER NOT NULL DEFAULT 0
);
