# 물빛 낚시 웹 배포판 (261216a)

이 폴더 전체가 그대로 정적 사이트입니다. 빌드 과정은 없습니다.

| 파일 | 역할 |
| --- | --- |
| `index.html` | 로그인 / 회원가입 (이메일 + 비밀번호, Supabase Auth) |
| `game.html` | 게임 본체. 원본 `mulbit.html`에서 친구와 함께하기(mobile.py, `?crew=1`) 기능을 제거하고 로그인 확인, 플레이 로그를 붙였습니다. |
| `js/config.js` | Supabase URL과 publishable 키 (브라우저 공개용 키) |
| `js/guard.js` | 로그인하지 않았으면 `index.html`로 보내고, 계정별 저장 키를 정합니다. |
| `js/playlog.js` | 게임 이벤트를 `public.play_logs` 테이블에 저장합니다. |
| `js/cloudsave.js` | 게임 진행 상태를 계정(`public.game_saves`)에 저장하고, 다른 브라우저에서 접속하면 불러옵니다. |
| `js/auth.js`, `css/auth.css` | 로그인 페이지 동작과 스타일 |
| `vendor/supabase.js` | supabase-js 2.120.1 UMD 빌드 |
| `admin.html`, `js/admin.js`, `css/admin.css` | 관리자 페이지 (플레이어 목록, 플레이 로그, 탭 위치 히트맵) |
| `_headers` | Cloudflare Pages 보안/캐시 헤더 |

## Cloudflare 배포 (Workers Builds)

Cloudflare Worker `fishing01`이 이 저장소와 연결돼 있습니다. Build command는 비워 둡니다.

- main 브랜치 → 운영 배포: `npx wrangler deploy --name fishing01 --assets ./261216a --compatibility-date 2026-12-01`
- 그 외 브랜치/PR → 미리보기: `npx wrangler versions upload --name fishing01 --assets ./261216a --compatibility-date 2026-12-01`
  미리보기 주소는 PR의 Cloudflare 봇 코멘트에 나옵니다.
- 빌드가 "The name in your Wrangler configuration file ... must match the name of your Worker" 로 실패하면,
  Worker를 다시 만든 뒤 빌드 연결 정보가 옛 Worker를 가리키는 것입니다.
  Worker → Settings → Build 에서 Git 연결을 끊었다가 다시 연결하세요.
- 배포 주소를 Supabase → Authentication → URL Configuration 의 Site URL / Redirect URLs 에 등록하세요.

## Supabase

- 프로젝트: `mulbit-fishing` (서울 리전)
- 회원가입 확인 메일: 기본 메일 발송기는 프로젝트 팀원 주소로만 메일을 보냅니다.
  일반 사용자가 바로 가입하게 하려면 Authentication → Sign In / Providers → Email 에서 **Confirm email** 을 끄거나, 직접 SMTP를 설정하세요.

### 플레이 로그 (`public.play_logs`)

| event | data |
| --- | --- |
| `session_start` | 화면 크기, 브라우저 |
| `catch` | 어종 번호·이름·등급, 길이(cm), 무게(kg), 가격, 포인트, 낚시법, 자동/수동, 첫 등록, 기록 경신, XP, 레벨, 골드 |
| `miss` | 실패 이유(조기 챔질, 줄 끊김 등), 포인트, 낚시법 |
| `session_pause` / `session_resume` / `session_end` | 플레이 시간(초) |
| `tap` | 누른 요소(`act:shop`, `#field` 등)와 글자, 화면 좌표 x·y(CSS 픽셀), 화면 크기 w·h, 게임 영역 기준 좌표 ax·ay·aw·ah, 열린 메뉴, 자동/수동, 입력 종류 |

각 사용자는 자기 로그만 쓰고 읽을 수 있습니다(RLS).

### 관리자 페이지 (`/admin.html`)

- 아이디 `admin`은 Supabase 계정 `chunsang0706@naver.com`으로 로그인합니다. 비밀번호는 그 계정의 비밀번호이며 코드에 저장하지 않습니다.
- 권한은 `public.admins` 테이블로 검사합니다. 관리자 함수(`admin_players`, `admin_logs`)는 관리자가 아니면 오류를 냅니다.
- 관리자를 추가하려면 SQL Editor에서: `insert into public.admins (user_id) select id from auth.users where email = '추가할 메일';`

전체 통계는 관리자 페이지나 Supabase SQL Editor에서 조회하세요.

```sql
select event, count(*) from play_logs group by 1 order by 2 desc;
```

## 로컬에서 확인

```bash
cd 261216a && python3 -m http.server 8000
# http://localhost:8000 접속
```

게임 진행 데이터는 브라우저 localStorage(`mulbit.ko.version1:<user id>`)와 계정 저장본(`public.game_saves`)에 함께 저장됩니다. 접속할 때 더 최근 것을 쓰고, 플레이 중에는 10초 안에, 창을 닫거나 숨길 때 바로 계정에 올립니다.

## 게임 아이디와 성별 (2026-12-17)

- 회원가입 때 게임 아이디(한글·영문·숫자 1~6자, 중복 불가)와 성별을 입력합니다. `public.profiles`에 저장되고, 아이디·성별이 없는 기존 계정은 로그인 화면에서 한 번 정합니다.
- 기본 캐릭터는 성별에 맞는 반팔 티셔츠·청바지 차림이며, 코스튬 선택은 나중에 추가합니다.
- 진행 상황은 계정에 저장되므로 게임 안의 백업·불러오기는 없앴습니다.
- 다른 포인트로 이동한 뒤 3분 동안은 다시 이동할 수 없습니다.
- 포인트는 170곳입니다. 해상 좌대는 모두 없앴고, 갯바위는 해역별 분포를 유지하며 30곳만 남겼습니다(민물은 그대로). 없앤 포인트에 있던 저장본은 한강·여의도로 옮깁니다.
