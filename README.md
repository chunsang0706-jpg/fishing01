# fishing01

물빛 낚시 웹게임 저장소입니다.

- `261216a/` — 웹 배포용 소스 (Cloudflare Pages 출력 폴더). 자세한 내용은 [261216a/README.md](261216a/README.md)
- `supabase/migrations/` — Supabase DB 스키마 기록
- `supabase/functions/auto-fish/` — 접속 종료 뒤 자동낚시를 정산하는 서버 함수. `core.js`는 `node tools/build-auto.mjs`가 만듭니다.
- `supabase/rollback/` — 변경을 되돌리는 SQL
- `tests/` — 자동 테스트
