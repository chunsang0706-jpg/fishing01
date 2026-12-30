# 물빛 낚시 웹 배포판 (261216a)

이 폴더 전체가 그대로 정적 사이트입니다. 배포할 때의 빌드는 없지만, **이 폴더의 파일을 고친 뒤에는 `node tools/build-pwa.mjs`를 실행하고 바뀐 `sw.js`도 함께 커밋하세요.** 하지 않으면 이미 설치한 사용자가 새 버전을 받지 못합니다(`tests/pwa.test.mjs`가 확인).

| 파일 | 역할 |
| --- | --- |
| `index.html` | 로그인 / 회원가입 (이메일 + 비밀번호, Supabase Auth) |
| `game.html` | 게임 본체. 원본 `mulbit.html`에서 친구와 함께하기(mobile.py, `?crew=1`) 기능을 제거하고 로그인 확인, 플레이 로그를 붙였습니다. |
| `js/session.js` | 로그인 상태 확인, 로그아웃 표시, 오류 구분, 되풀이 방지. 로그인 페이지와 게임이 같이 씁니다. |
| `js/art.js`, `img/` | 그림 297장과 이름표. 첫 화면에 필요한 그림부터 받습니다. |
| `sw.js`, `js/pwa.js`, `manifest.webmanifest`, `icons/` | 홈 화면 설치, 게임 파일 보관, 업데이트 |
| `js/config.js` | Supabase URL과 publishable 키 (브라우저 공개용 키) |
| `js/guard.js` | 로그인하지 않았으면 `index.html`로 보내고, 계정별 저장 키를 정합니다. |
| `js/playlog.js` | 게임 이벤트를 `public.play_logs` 테이블에 저장합니다. |
| `js/cloudsave.js` | 게임 진행 상태를 계정(`public.game_saves`)에 저장하고, 다른 브라우저에서 접속하면 불러옵니다. |
| `js/weather.js`, `js/skyfx.js` | 실제 날씨 불러오기와 맑음·흐림·비·눈 화면 효과 |
| `js/ground.js` | 포인트 종류별 발판(갯바위, 항구, 방파제, 백사장, 강, 호수, 선상)과 물가의 파도 |
| `js/pointmap.js`, `js/koreamap.js` | 확대·축소 포인트 지도와 해안선 자료(Natural Earth 1:10m, 퍼블릭 도메인) |
| `js/gearart.js` | 장비 137종 그림. 이미지 파일 없이 SVG로 그립니다. `gearArt(종류, id)`, 그림이 없으면 기본 그림을 쓰고 `gearArtMissing`에 남깁니다. |
| `js/genre.js` | 낚시 장르 공통 자료(`GENRES`)와 부품: 수역·장르 탭, 바텀시트, 메인 화면 장르 줄, 장비·미끼 부족 확인, 장르 변경(`genreApply`) |
| `js/balance.js` | 장비 능력치와 파이팅 계산(`kitStats`, `biteWait`, `autoChance`, `autoTime`, `manualFight`). 조절값은 `BALANCE` 한 곳에 있습니다. |
| `js/engine.js` | 투척 판정(꽝·어종·크기·랜딩 이탈·미끼·쿨러·판매금)을 한 곳에 모은 규칙. 브라우저와 서버 함수가 같은 파일을 씁니다. |
| `js/multi.js` | 수동 다대(2~3대) 진행, 양손 파이팅, 의자·거치대·민물 올림찌 그림 |
| `js/away.js` | 접속을 끊은 동안의 결과 요약과 자동낚시 상태 표시 |
| `js/haptics.js` | 진동 세기(끔·하·중·상)와 진동 테스트 |
| `js/reelswap.js` | 예전 릴 30종을 새 릴 15종으로 바꾸는 표와 저장본 전환·복원(`swapReels`, `undoReels`) |
| `js/myinfo.js` | 내 정보(장비·가방·기록 탭의 상단, 장비·기록 화면)와 메인 화면의 준비 요약. 접기·간단히 보기 설정은 이 기기의 `mulbit.ui`에만 저장합니다. |
| `js/gearui.js` | 가방(`kitView`)·상점(`shopView`) 화면, 7단계 등급 이름(`TIERS`), 비교 창, 구매·장착 처리(`kTrade`) |
| `js/live.js` | 챔피언쉽, 랭킹, 생생조과통 화면 |
| `js/sound.js` | 파도·강물·비·바람·새·릴 소리(Web Audio 합성, 음원 파일 없음)와 진동 |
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

## 2026-12-17 기획 반영

- 물고기 크기: 평균을 중심으로 한 정규분포(표준편차 = (최대−평균)/3), 하한은 평균의 90%, 상한은 최대 길이. 분포 안에서 상위 20%는 준대물(판매가 ×1.25), 상위 5%는 대물(×1.6). 무게 계수는 그대로.
- 자동낚시에서 준대물·대물이 걸리면 5초 동안 파이팅 모션(물보라, 힘쓰는 캐릭터)이 나온 뒤 끌어올립니다.
- 고대 등급 어종 7종과 관련 데이터(섬 전용 낚싯대·릴 등) 삭제. 등급 몫은 모든 포인트에서 흔함 45 / 보통 35 / 희귀 14 / 유니크 5 / 전설 1.
- 돈은 '원'으로 표시합니다.
- 게임 시간은 실제 한국 시간이고, 계절도 실제 달(12~2월 겨울, 3~5월 봄, 6~8월 여름, 9~11월 가을)을 따릅니다. 시간대(새벽·낮·해질녘·밤)는 달별 일출·일몰 시각으로 정합니다.
- 낚시 장르 9개: 민물 루어, 민물 대낚시, 바다 찌낚시, 원투낚시, 바다 루어, 선상 외수질·다운샷, 타이라바, 에깅, 빅게임.
- 로드는 장르별 5등급(T1~T5), 릴은 6종류 × 5등급입니다. T1은 기본 지급. 예전 낚싯대·릴은 산 가격만큼 돈으로 돌려줍니다.
- 내 정보 › 장비: 착용 중인 로드·릴·줄·미끼·쿨러를 한눈에 보고, 각 줄을 누르면 가방의 해당 종류가 열립니다. 쿨러는 상점에서 사면 가장 큰 것이 자동으로 쓰입니다.
- 선상: 매시 정각과 30분에 출항(서버 시각 기준). 선상 포인트를 눌러 예약하고, 출항하면 1시간 동안 배에 있다가 가장 가까운 육지 포인트에 내립니다.
- 실제 기상: `point_weather` 테이블을 Edge Function `weather-sync`가 매시 50분에 기상청 API로 채웁니다(풍속 초단기실황, 파고 단기예보, 수온 해수욕장 부이). 인증키는 Supabase Edge Function 비밀값 `KMA_SERVICE_KEY`(공공데이터포털 Decoding 키). 값이 없으면 월평균 수온을 씁니다.
- 민물 수온: 월평균에서 해가 뜬 뒤 15시까지 최대 +4도로 오르고, 다음 일출까지 −1도로 내려갑니다(1시간 단위).

## 2026-12-24 화면·소리 개선

- 날씨: `point_weather.sky`(clear/cloud/rain/snow). 강수형태(PTY) 실황이 있으면 비·눈, 없으면 단기예보 하늘상태(SKY)로 1은 맑음, 3·4는 흐림. 진눈깨비는 기온 1도 이하면 눈, 아니면 비. 민물 12곳도 표에 넣었습니다. 자료가 6시간 넘게 오래되면 맑음으로 그립니다.
- 랜딩: 물고기가 물에서 나와 줄에 매달려 발앞 바닥에 놓이고, 낚싯대는 물고기가 바닥에 닿은 뒤 내려옵니다(`landingPath`, `HAUL_TIME` 1.75초).
- 포인트 화면: 리스트 대신 지도에서 고르고, 정보와 이동 버튼은 지도 아래에 나옵니다. 이름은 겹치지 않는 만큼만 보이고 확대하면 모두 보입니다.
- 설정: 소리(`S.sound`)와 진동(`S.vib`). 소리는 이번 업데이트에서 한 번 켜집니다. 진동은 브라우저의 Vibration API를 쓰므로 아이폰에서는 울리지 않습니다.
- 눈: 눈송이, 쌓인 눈, 설경 배경은 날씨가 실제로 눈일 때만 나옵니다(계절과 상관없음). 눈이 없는 겨울 배경은 가을 배경의 단풍을 마른 갈색으로 바꿔 그립니다(`backdropPanel`).

## 2026-12-24 장비 화면 개편 (1차)

- 등급 이름: T1 베이직, T2 스탠다드, T3 어드밴스, T4 프로, T5 엘리트, T6 마스터, T7 시그니처. 저장본의 `tier` 숫자(0~4)와 성능은 그대로이고 이름만 바뀝니다. T6·T7은 이름과 색만 정해 두었고 상품은 없습니다. 장비 강화는 없습니다.
- 가방(예전 태클박스)과 상점은 종류·비교창·장착 처리를 같이 씁니다. 물고기를 담는 쿨러(`S.bag`, `bagView`)와는 다릅니다. 낚시법을 바꿔 둘러보는 것은 미리보기이며 저장하지 않습니다. 실제 변경은 "이 낚시법으로 변경", 장착, 구매를 눌렀을 때만 일어납니다.
- 구매는 "구매만 하기"와 "구매 후 장착"으로 나뉩니다. `kTrade`가 소유·잔액·파이팅·쿨러 크기를 모두 확인한 뒤 한 번에 반영합니다.
- 예상 입질 대기와 채비 힘은 실제 낚시와 같은 함수로 계산합니다(지금은 `js/balance.js`).
- 저장본에 더한 항목은 즐겨찾기 `S.fav`(예: `rod-1003`) 하나입니다. 없으면 빈 목록으로 봅니다. 서버 표는 바뀌지 않았습니다.
- 새 장비를 넣을 때는 `DB.gear`와 `js/gearart.js`에 같은 ID로 추가하고 아래 테스트로 누락을 확인하세요.

## 2026-12-28 낚시 장르 선택 개편

- 장르 드롭다운을 없앴습니다. 상점·가방은 수역(민물·바다)과 장르 2단계 탭, 내 정보는 아래에서 올라오는 선택창, 메인 화면과 지도는 그 장소에서 할 수 있는 장르 버튼입니다. 정렬·필터·규격 드롭다운은 그대로입니다.
- 둘러보는 장르(`kBrowse`, 지도는 `mapGenre`, 선택창은 `gPick`)와 실제 낚시 장르(`S.genre`)는 따로입니다. 실제 장르는 `genreApply`와 이동·출항에서만 바뀝니다. 수역마다 마지막으로 본 장르와 접기 상태는 이 기기의 `mulbit.ui`에만 저장하고, 게임 저장본은 바뀌지 않았습니다.
- 전체 탭에서는 상품마다 맞는 장르를 골라 그 장르의 장비와 비교하고 장착합니다(`kAim`).
- 새 장르 넣기: `GENRES`에 한 줄을 더하고, 어종 `gen`, 낚싯대 `fit`, 미끼 `g`에 같은 글자를 넣습니다. 쓸 수 있는 릴 크기는 `GENRES`의 `reels`에 적습니다. 낚싯대·릴은 T1이, 미끼는 하나 이상 있어야 합니다. 아이콘은 `js/gearart.js`의 `GENRE_ART`에 더합니다(없으면 낚싯바늘 그림).
- 장비 프리셋은 아직 없습니다. 만들 때 `sheetOpen({ title, sub, body, foot, focus })`를 다시 쓰면 됩니다.

## 2026-12-28 챔피언쉽·랭킹·생생조과통

- 메인과 수동낚시 화면 오른쪽에 버튼 3개가 있습니다. 파이팅 중에는 게이지를 가리지 않게 숨깁니다. 화면을 열어 둔 동안 5초마다 새로 읽습니다(`js/live.js`).
- 챔피언쉽: 5개 지역(동해·서해·남해·제주·민물)마다 잡은 물고기 판매가의 0.01%가 상금으로 쌓입니다. 잡은 사람의 판매금에서 떼지 않습니다. 한 주는 한국 시간 월요일 0시부터이고, 그 주에 가장 무거운 한 마리를 잡은 사람이 그 지역 상금을 모두 받습니다(원 단위 올림, 무게가 같으면 먼저 잡은 사람). 순위에는 사람마다 가장 무거운 한 마리만 올라갑니다.
- 적립률 바꾸기: `update public.championship_settings set rate = 0.01;` (1%). 그 주 전체에 새 비율이 적용됩니다.
- 집계는 서버가 `play_logs`의 `catch` 이벤트에서 합니다. `fish_limits`의 어종별 한계를 넘는 무게·가격은 순위와 상금에서 뺍니다. 어종이나 크기·가격을 바꾸면 이 표도 바꿔야 합니다(`tests/live.test.mjs`가 확인).
- 정산은 pg_cron `championship-settle`이 매시 1분에 끝난 주만 처리합니다. 게임은 접속할 때 `my_championship_prizes`로 상금을 받고, 마지막으로 받은 번호(`S.prizeId`)를 돈과 함께 저장해 한 번만 지급합니다.
- 랭킹: `game_saves.lv`, `xp`(저장할 때 트리거가 채움)로 매깁니다. 진행 상황은 브라우저가 저장하므로 레벨은 서버가 검증한 값이 아닙니다.
- 생생조과통: 지역 안 포인트들의 `point_weather`를 묶어 보여주고, 최근 대물 10마리(`big_catches`)가 자막으로 지나갑니다.

## 2026-12-28 메인 채비·장비 능력치·릴 통합 (3차)

- 메인: 장르 줄(전체 장르·모드 전환 고정)과 낚싯대·릴·줄·미끼 4칸이 항상 보입니다. 상점·가방·장르 선택창은 민물·바다·선상 권역(`ZONES`)으로 나눕니다.
- 자동 파이팅은 `autoFight`에 따로 담고, 체력·텐션 게이지가 실제 지속시간에 맞춰 움직입니다.
- 장비 능력치: 낚싯대 `ctl`·`kg`, 줄 `kg`·`wait`, 릴 `size`·`ctl`·`wait`. 종합 제어력은 낚싯대+릴(최대 100), 종합 권장 중량은 낚싯대와 줄 중 낮은 쪽, 입질 대기는 `6 × (1+줄%) × (1+릴%) × (0.8+0.4u)`초(2~10초)입니다. 예전 `cap`·`pw`·`m`·`bite`·`sec`·`ws`는 없앴습니다.
- 자동낚시는 권장 중량 이내에서 항상 성공하고, 넘으면 초과 비율과 제어력으로 성공률이 정해집니다. **예전처럼 항상 성공하게 하려면 `js/balance.js`의 `BALANCE.auto.fail`을 `false`로 바꾸세요.** 감소 폭은 `drop`, 최저 성공률은 `floor`입니다.
- 릴은 소형(2100~2104)·중형(2110~2114)·대형(2120~2124) 15종입니다. 저장본은 새 버전으로 처음 열 때 한 번 바뀌고, 겹친 유상 릴은 가장 싼 1개를 남긴 나머지를 예전 정가로 돌려줍니다. 내역은 저장본의 `S.reel3`에 남습니다.
- 예전 버전으로 되돌려야 하면 저장본마다 `undoReels(저장본)`을 거친 결과를 저장하세요. 전환 전의 릴·장착·즐겨찾기·돈으로 돌아갑니다.
- 미리보기 주소에서는 계정 저장본을 불러오기만 하고 올리지 않습니다(`js/cloudsave.js`의 `preview`). 병합 전 확인이 운영 저장본을 바꾸지 않습니다.
- 장비 검수표: `tests/fixtures/mulbit-items-137.csv`(현재), `mulbit-items.csv`(예전 152종, 전환 검증용).

## 2026-12-29 v4.2

- 꽝 20%, 랜딩 이탈 5%는 장비와 관계없이 고정입니다. 조절값은 `js/balance.js`의 `BALANCE`에 있습니다. 수온은 적정 구간에서 벗어난 만큼 등장 비중을 1 / 0.7 / 0.5 / 0.3으로 낮춥니다.
- 미끼는 1개 단위로 팝니다. 개당 가격은 `tests/fixtures/bait-unit.csv`에 있습니다. 예전에 가진 개수는 그대로입니다.
- 다대: 대낚시 3대, 원투 2대. 보유 수는 `S.qty`, 거치 수는 `S.lay`에 저장합니다.
- 진행 중인 투척은 `S.live`에 판정까지 저장합니다. 새로고침해도 결과가 다시 뽑히지 않습니다.
- `game.html`의 DB, `js/balance.js`, `js/engine.js`를 바꾸면 **`node tools/build-auto.mjs`를 실행하고 서버 함수도 다시 배포**하세요. 하지 않으면 접속 중과 접속 종료 뒤의 규칙이 달라집니다(`tests/engine.test.mjs`가 묶음 파일의 차이를 확인).

### 브라우저 종료 후 자동낚시 배포

2026-12-29 운영에 적용했습니다. 새로 설치하거나 규칙을 바꿔 다시 배포할 때의 순서입니다. 지금 배포된 함수의 `core.js`는 PR 15 병합 커밋(9feb395)의 파일을 가리키므로, 규칙을 바꾸면 2번을 반드시 다시 하세요. 서버 함수가 없어도 게임은 예전처럼 창을 연 동안 진행됩니다.

1. `supabase/migrations/20261229090000_auto_fishing.sql` 적용
2. `supabase functions deploy auto-fish --no-verify-jwt` (로그인 토큰은 함수가 직접 확인합니다)
3. `supabase/migrations/20261229091000_auto_fishing_cron.sql` 적용 (5분마다 정산)

되돌리기: `supabase/rollback/auto_fishing.sql`. 서버 전용 키는 함수 환경에만 두고 이 폴더에는 넣지 않습니다.

## 2026-12-30 자동 로그인·PWA·로딩

- 자동 진입: 저장된 로그인과 게임 아이디·성별이 있으면 `index.html`이 바로 `game.html`로 바꿉니다(`location.replace`). 직접 로그아웃하면 `mulbit.signedOut` 표시가 남아 다시 로그인할 때까지 멈춥니다. 로그아웃은 이 기기만 끝냅니다.
- 로그인 정보는 서버가 무효라고 답할 때만 지웁니다. 연결 끊김, 시간 초과, 429, 5xx는 다시 시도 버튼을 보여줍니다. 20초 안에 세 번 넘게 자동 진입하면 멈춥니다.
- 저장본 잠금: 계정 저장본(자동낚시 정산 포함)을 받을 때까지 `window.mulbitLock`이 켜져 있어 게임 진행, 조작, 이 기기 저장, 올리기가 모두 멈춥니다.
- 서비스 워커는 게임 파일과 그림만 보관합니다. Supabase로 가는 요청은 다루지 않습니다. 새 버전은 모든 파일의 지문이 맞을 때만 설치되고, 게임 중에는 안내 버튼을 눌렀을 때, 아니면 다음 접속 때 적용됩니다.
- 그림을 더하거나 바꿀 때: `img/fish/번호.webp`로 넣고 `node tools/build-pwa.mjs`를 실행하면 이름과 `js/art.js`가 정리됩니다.
- **서비스 워커가 없던 버전으로 되돌릴 때는 `tools/sw-remove.js`를 `261216a/sw.js`로 함께 올리세요.** 그냥 지우면 설치한 사용자는 옛 화면에 남습니다.

```bash
# Node 20 이상과 Playwright(Chromium)가 필요합니다. 모의 계정만 쓰고 실제 서버에는 접속하지 않습니다.
node --test tests/gear.test.mjs tests/info.test.mjs tests/live.test.mjs tests/genre.test.mjs tests/main.test.mjs tests/balance.test.mjs tests/reels.test.mjs tests/engine.test.mjs tests/multi.test.mjs tests/away.test.mjs tests/pwa.test.mjs
# away.test의 DB 시험은 PGLITE=<@electric-sql/pglite를 불러오는 파일>이 있을 때만 실행하고, 없으면 건너뜁니다.
```
