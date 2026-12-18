# 계약서 이메일: 주소 검사 · 발송 상태 · 반송 확인 · 재발송

## 무엇이 바뀌었나

| 영역 | 내용 |
|---|---|
| 주소 검사 (`src/lib/emailCheck.ts`) | 형식 → 예시·시험용 도메인(example.com, *.test 등) → 흔한 오타(gmial.com, naver.con…) → DNS MX / Null MX(RFC 7505) / A 레코드. DNS 응답 없음·SERVFAIL·시간 초과는 `temp`(주소 오류 아님)로 따로 구분하고, "없는 도메인" 답도 gmail.com 확인까지 실패하면 우리 쪽 DNS 장애로 본다. |
| 발송 상태 (`src/lib/mailLog.ts`) | 미발송 · 주소 오류 · 발송 대기 · SMTP 서버 접수 · 전달 미확인 · 전달 지연 · 전달 확인 · 반송 · 발송 실패. SMTP 접수는 '전달 확인'이 아님. 15분간 반송이 없으면 '전달 미확인'. '전달 확인'은 관리자가 '받음 확인'을 눌렀을 때만. |
| 발송 기록 (`data/mail-log.json`, `src/lib/mailStore.ts`) | 시도마다 고유 ID + 직접 붙인 Message-ID + 받는 사람 1명. 직원용·관리자 보관용은 따로 보내고 따로 기록. 첨부 PDF SHA-256 도 기록. 직원 자료(employees.json)와 분리되어 반송이 계약서 서명 상태를 바꿀 수 없음. |
| 반송 확인 (`src/lib/bounceParse.ts`, `src/lib/bounceCheck.ts`, `/api/mail/bounces`) | 발송 계정 Gmail 메일함(전체보관함)을 5분마다 읽기 전용으로 확인. 기본은 **메일 발송에 쓰는 앱 비밀번호로 IMAP 접속**(추가 설정 없음, 2026-12-18 원장님 선택). `GMAIL_CLIENT_ID/SECRET/REFRESH_TOKEN` 이 있으면 Gmail API 를 대신 쓰고, `BOUNCE_SOURCE=off` 로 끌 수 있음. DSN에서 받는 사람·Status·Diagnostic-Code·원래 Message-ID 를 꺼내 연결. Message-ID 가 없는 예전 기록은 주소+시각(3일 이내)으로만 덧붙임. 처리한 반송 메일 ID를 저장해 중복 기록 없음. |
| 관리자 화면 (`/admin/contracts`) | 서명 상태와 이메일 상태 열 분리, 직원용/보관용 줄 따로, 반송·실패 시 빨간 행 + 사유·시각, 이메일 주소 고치기(검사 후 저장, 오타면 고친 주소 버튼), 다시 보내기(직원/보관용/둘 다), 발송 이력 전체, 필터(이메일 문제·반송·실패·서명 대기), 지금 반송 확인. |
| 재발송 (`resendContract`) | 저장된 서명본 PDF 바이트를 그대로 첨부(재생성·덮어쓰기 없음, 재서명 없음). 서명 때 기록한 SHA-256 과 다르면 보내지 않고, 보낸 뒤 저장본을 다시 읽어 해시 비교. 중복 방지: 버튼 잠금 + 요청 토큰 + 같은 받는 사람에게 1분 안 재발송 막음 + 동시 발송 대기 검사. |
| 계약서 작성·서명 | 계약서 만들 때 직원 이메일 검사(오류면 저장 막음, DNS 일시 장애는 통과). 서명 저장을 먼저 끝낸 뒤 메일을 보내므로 메일 실패가 서명에 영향 없음. |

예전 `signRequests[].mails` 기록은 그대로 두고 읽기만 합니다. 성공 기록은 'SMTP 서버 접수 (이전 기록)'으로 보이며 '전달 확인'으로 올리지 않습니다.

## 운영 적용 순서 (원장님 승인 후)

1. PR 병합 후 배포. SMTP_USER/SMTP_PASS(Gmail 앱 비밀번호)가 있으면 반송 확인도 IMAP 으로 바로 켜집니다.
2. (선택, IMAP 대신) Gmail API 읽기 권한 (발송용 Gmail 계정으로):
   - Google Cloud 콘솔에서 프로젝트 만들기 → Gmail API 사용 설정
   - OAuth 동의 화면: 외부, 앱 이름 아무거나, **게시 상태를 '프로덕션'으로** (테스트 상태면 갱신 토큰이 7일 뒤 만료됨). 개인용이라 검수 없이 '확인되지 않은 앱' 경고만 뜹니다.
   - OAuth 클라이언트 ID(웹) 만들기 → OAuth Playground 등으로 범위 `https://www.googleapis.com/auth/gmail.readonly` 승인 → refresh token 받기
   - Vercel 환경변수: `GMAIL_CLIENT_ID`, `GMAIL_CLIENT_SECRET`, `GMAIL_REFRESH_TOKEN`, `CRON_SECRET`(긴 임의 문자열)
3. 자동 호출: `vercel.json` 에 하루 1번(08:00 KST) 예약 실행이 들어 있고(Hobby 요금제 한도), 관리자가 계약서 화면을 열 때 5분이 지났으면 그때도 확인합니다. 더 촘촘히 하려면 (택1):
   - GitHub Actions: 저장소 Secrets 에 `BOUNCE_CHECK_URL`=`https://gjgpay.vercel.app/api/mail/bounces`, `CRON_SECRET` 추가 (`.github/workflows/bounce-check.yml`). GitHub 예약 실행은 몇 분 늦을 수 있음.
   - Vercel Pro 요금제라면 `vercel.json` 에 `{"crons":[{"path":"/api/mail/bounces","schedule":"*/5 * * * *"}]}` (Vercel 이 `CRON_SECRET` 을 자동으로 붙여 보냄). Hobby 요금제는 하루 1번만 허용되어 배포가 실패하니 쓰지 마세요.
   - 아무것도 안 해도 관리자가 계약서 화면을 열 때 5분이 지났으면 한 번 확인합니다.
4. 배포 후 확인: 설정 화면 '테스트 메일' → 계약서 화면 상단 '반송 자동 확인: 5분 간격 (Gmail) · 마지막 확인 …' 이 실패 없이 보이는지.

## 롤백

- 코드: Vercel 대시보드에서 직전 배포로 Promote(Instant Rollback) 하거나 이 PR 을 revert 후 재배포.
- 데이터: 이 변경은 `data/mail-log.json` 을 새로 만들 뿐 기존 `employees.json`·계약서 PDF 를 고치지 않습니다(이메일 주소 고치기를 누른 경우의 `email` 값만 바뀜). 되돌린 코드는 mail-log.json 을 읽지 않으므로 지울 필요 없음. 되돌린 뒤 보낸 메일은 예전 방식(`mails` 배열)으로 다시 기록됩니다.
- 반송 확인만 끄기: Vercel 의 `GMAIL_*` 환경변수 삭제(또는 GitHub Secrets 삭제) 후 재배포.

## 테스트

- `npm run test:mail` : 주소 검사·반송 해석·상태 연결 단위 테스트 (네트워크 없음)
- `npm run test:mail:e2e` : 로컬 `.data` + `MAIL_TRANSPORT=mock`(실제 발송 없이 `.data/mock-outbox/*.eml` 저장) + `MAIL_DNS_MOCK`(가짜 DNS) + 가짜 Gmail 받은편지함(`.data/mock-inbox/*.eml`) 으로 계약서 작성→카톡 링크 서명→발송→반송→주소 수정→재발송→권한까지 브라우저로 확인. 스크린샷은 `OUT` 폴더(기본 `/tmp/e2e-mail`).
