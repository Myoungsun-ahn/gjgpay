// 규장각 전자계약서 템플릿 6종 (확정 문구, 2026-12-12, ⑥ 추가 2026-12-26)
// - 이 파일 하나가 계약서 문구의 원본입니다. 사이트(관리자 계약서 작성 화면, PDF, 이메일)와
//   검토 문서 모두 여기서 만들어집니다. 문구를 고칠 때는 이 파일만 고치세요.
// - 조 번호(제N조)와 항 번호(①②…)는 렌더러가 자동으로 매깁니다. 본문에 조 번호를 직접 쓰지 마세요.
// - 본문의 {{key}} 는 입력 항목 또는 계산 값으로 바뀝니다. type 이 money/date/percent 인 값은 자동 서식.
// - showIf: 'key' (참일 때), '!key' (거짓일 때), 'key==값' (같을 때)
// - required 와 showIf 가 함께 있으면 '보일 때만 필수'입니다. missingRequired()가 이 규칙으로 검사합니다.

export const COMPANY = {
  name: '규장각주식회사',
  ceoTitle: '대표이사',
  ceoName: '안명선',
  // 학원 주소 = 근무장소. 원장님이 고정 (2026-12-13, 문구 2026-12-18). 입력 칸 없이 모든 계약서에 이 주소가 들어갑니다.
  address: '수원시 팔달구 정조로 667, 마이온프라자 8층',
};

// ⑥ 관리형 학습관 사업장 (원장님이 보낸 사업자등록증 2026-07-14 발급, 계약서 표기 '규장각 주식회사'는 원장님 2026-12-26)
// 등록증의 법인명(단체명)은 '규장각 관리형학습관'이라 고용주는 법인 이름, 학습관은 사업장으로 적습니다.
export const STUDY_HALL = {
  name: '규장각 주식회사',
  site: '규장각 관리형학습관',
  bizNo: '441-85-03054',
  corpNo: '135811-0379694',
  siteAddress: '경기도 수원시 팔달구 효원로109번길 24(매교동, 태정빌딩)',
  address: '경기도 수원시 팔달구 정조로 667, 803~806호(매교동, 마이온프라자)',
};

// 연도별 최저임금 (시급). 계약 시작일의 연도로 찾습니다.
export const MIN_WAGE = { 2026: 10320, 2027: 10700 };

// 업무내용·위탁업무 고정 문구 (원장님 2026-12-18): ③ 조교 계약서를 뺀 ①②④⑤에 입력 칸 없이 들어갑니다.
export const TASK_TEXT = '학교별 수업, 내신 관리, 수업 후 익힘을 위한 클리닉 관리';

const WEEKDAYS = ['월요일', '화요일', '수요일', '목요일', '금요일', '토요일', '일요일'];

// ---------- 연장·야간·휴일근로 사전 승인 (원장님 요청 2026-12-18, 근로계약서 ①②③) ----------
// 서면 사전 승인을 원칙으로 하되, 회사가 지시했거나 알고도 허용한 근로는 승인이 없어도 근로시간이라
// 수당을 줘야 한다(근로기준법 제15조·제56조). 그래서 '임의 근로는 인정하지 않는다 + 지시·묵인·사후승인은 예외'로 씁니다.
// ④ 위탁계약서에는 넣지 않습니다(근무시간 통제 조항이 근로자성 근거가 됨).
const overtimeApproval = (what) => [
  `${what}는 회사의 사전 승인을 받아서 한다. 근로자는 날짜, 예상 시간, 사유를 미리 회사에 신청하고, 회사는 서면(이메일, 문자, 메신저 등 전자문서를 포함한다)으로 승인한다.`,
  `회사의 사전 승인 없이 근로자가 임의로 한 이러한 근로는 근로시간으로 인정하지 않는다. 다만 회사가 그 근로를 지시하였거나 알고도 허용한 경우, 또는 긴급한 사정으로 미리 승인을 받지 못하여 다음 근무일까지 회사에 사후 승인을 신청하여 승인받은 경우에는 그러하지 아니하다.`,
];

// ---------- 즉시 해지·해고 사유 (원장님 요청 2026-12-18: 성희롱 등) ----------
// 위탁계약(④⑤)은 '즉시 해지', 근로계약(①②③)은 근로기준법 제23조(정당한 이유)·제26조(해고예고)·제27조(서면통지)를 지키는 '해고'로 씁니다.
// 해지·해고 민원 사유 — 원장님 2026-12-18: 모든 계약서에 같은 구조로 (위탁 ④⑤ 제9조 ③ 과 같은 가·나·다)
const COMPLAINT_CAUSES = '가. 수업 준비 부족 또는 수업 중 잡담\n나. 학생 관리 소홀\n다. 수강생에게 불쾌감이나 모욕감을 주는 언행(성적인 농담, 외모·성별에 대한 언급, 수업과 무관한 훈계나 사생활 간섭 등)';
// 근로계약(①②③)은 근로기준법 제23조(정당한 이유)·제26조(해고예고)·제27조(서면통지) 때문에 '즉시 해지' 대신 '해고 절차에 따라 해고'로 씁니다.
const dismissalArticle = (handover) => ({ title: '퇴직 및 해고', items: [
  `근로자가 퇴직하려는 경우 ${handover} 인수인계를 위하여 퇴직 희망일 30일 전까지 회사에 알리도록 노력한다.`,
  '회사는 정당한 이유 없이 근로자를 해고하지 않으며, 해고하려면 해고 사유와 해고 시기를 서면(전자문서 포함)으로 알린다. 근로기준법 제26조의 예외에 해당하지 않으면 30일 전에 예고하거나 30일분 이상의 통상임금을 지급한다.',
  `근로자에게 다음 사유로 수강생 또는 학부모의 민원이 반복되거나 중대한 민원이 발생한 경우, 회사는 그 내용을 서면(전자문서 포함)으로 알려 즉시 시정을 요구한다.\n${COMPLAINT_CAUSES}\n시정되지 않거나 다시 발생하면 회사는 제2항의 절차에 따라 근로자를 해고할 수 있다.`,
  '회사는 제3항에 따라 해고하기 전에 근로자에게 사실관계를 확인하고 소명할 기회를 준다.',
] });

// ---------- CCTV (원장님 요청 2026-12-13, 모든 계약서) ----------
// 강의실·클리닉실·스터디 카페 모두 영상+음성 녹화 중이며, 학생·학부모 동의는 학원이 미리 받아 둠 (원장님, 2026-12-13).
// 장비가 이미 설치되어 있어 동의/거부를 묻지 않고 '고지 + 확인 서명'으로 받습니다 (원장님 결정).
// 남는 위험(직원 음성 녹음에 대한 자유로운 동의 여부)은 노무사 확인 권장. '복도'와 '근무 감시·평가 미사용' 문구는 원장님 요청으로 뺌 (2026-12-14).
export const CCTV_KEEP_DAYS = 30;
export const CCTV_PLACES = '강의실, 클리닉실, 스터디 카페';
export const CCTV_NOTICE = {
  title: 'CCTV 운영 안내',
  rows: [
    ['운영 목적', '학생 관리와 안전, 시설 보안, 화재·도난 예방, 안전사고·분쟁이 생겼을 때 사실 확인'],
    ['설치 장소', CCTV_PLACES],
    ['녹화 방식', '세 곳 모두 영상과 음성을 함께 녹화합니다 (학생·학부모 동의 완료).'],
    ['보관 기간', `촬영일부터 ${CCTV_KEEP_DAYS}일 (사고·분쟁 확인이 필요하면 해결될 때까지)`],
  ],
};
const cctvArticle = (me, co) => ({ title: '영상정보처리기기(CCTV) 운영', items: [
  `${co}는 학생 관리와 안전, 시설 보안, 화재·도난 예방을 위하여 ${CCTV_PLACES}에 영상정보처리기기(CCTV)를 설치·운영하고 있다.`,
  `위 장소의 CCTV는 모두 영상과 음성을 함께 녹화하며, ${co}는 학생과 학부모의 동의를 받아 이를 운영한다.`,
  `영상의 보관 기간은 촬영일부터 ${CCTV_KEEP_DAYS}일로 하며, 촬영 범위·관리책임자는 사업장 안내판과 영상정보처리기기 운영·관리 방침에 따른다.`,
  `${me}는 음성 녹화를 포함하여 위와 같이 CCTV가 설치·운영되고 있음을 고지받았으며, 이에 동의한다.`,
], confirm: true });

// ---------- 모든 계약서 공통 항목 ----------
// source: 'employee' = 직원 정보에서 자동으로 채움 (관리자가 수정 가능)
// source: 'self' = 직원이 서명하기 전에 직접 입력 (관리자 화면에는 없음, 원장님 2026-12-18)
const COMMON_FIELDS = [
  { key: 'empName', label: '성명', type: 'text', required: true, source: 'employee' },
  { key: 'empBirth', label: '생년월일', type: 'text', required: true, source: 'employee', help: '예: 1990. 3. 15. (주민등록번호 뒷자리는 받지 않습니다)' },
  { key: 'empAddress', label: '주소', type: 'text', required: true, source: 'self' },
  { key: 'empPhone', label: '연락처', type: 'text', required: true, source: 'self' },
  { key: 'empEmail', label: '이메일 (완성본 발송용)', type: 'email', required: true, source: 'self' },
  { key: 'contractDate', label: '계약 체결일', type: 'date', required: true, default: 'today' },
];

// ---------- ① 정규직 (4대보험) ----------
const regular = {
  id: 'regular',
  title: '근로계약서',
  subtitle: '정규직 · 4대보험 적용',
  partyLabel: '근로자',
  fields: [
    { key: 'startDate', label: '근로 시작일', type: 'date', required: true },
    { key: 'probation', label: '수습기간 사용', type: 'checkbox', default: false },
    { key: 'probationMonths', label: '수습기간(개월)', type: 'number', required: true, default: 3, min: 1, max: 3, showIf: 'probation' },
    { key: 'workDayFrom', label: '근무 시작 요일', type: 'select', options: WEEKDAYS, default: '월요일' },
    { key: 'workDayTo', label: '근무 끝 요일', type: 'select', options: WEEKDAYS, default: '금요일' },
    { key: 'startTime', label: '시업 시각', type: 'time', required: true, help: '예: 13:00' },
    { key: 'endTime', label: '종업 시각', type: 'time', required: true, help: '휴게 1시간 포함 9시간 뒤. 예: 22:00' },
    { key: 'breakStart', label: '휴게 시작', type: 'time', required: true },
    { key: 'breakEnd', label: '휴게 끝', type: 'time', required: true },
    { key: 'weeklyHoliday', label: '주휴일', type: 'select', options: WEEKDAYS, default: '일요일' },
    { key: 'baseSalary', label: '기본급(월)', type: 'money', required: true },
    { key: 'leaveAllowance', label: '연차수당 선지급(월)', type: 'money', required: true, help: '화면에 표시되는 법정 최소액 이상. 보통 150,000~200,000원' },
    { key: 'meal', label: '식대(월)', type: 'money', default: 200000 },
    { key: 'settleUsedLeave', label: '사용한 연차만큼 연말 정산(공제)', type: 'checkbox', default: true },
    { key: 'leaveNoticeDays', label: '연차 신청 기한(사용일 며칠 전)', type: 'number', default: 3 },
  ],
  articles: [
    { title: '근로계약기간', items: [
      '근로계약기간은 {{startDate}}부터 기간의 정함이 없는 것으로 한다.',
      { t: '입사일부터 {{probationMonths}}개월은 수습기간으로 하며, 수습기간에도 이 계약의 임금을 100% 지급한다.', showIf: 'probation' },
    ] },
    { title: '근무장소 및 업무', items: [
      '근무장소: {{workplace}}',
      `업무내용: ${TASK_TEXT}`,
      '회사는 업무상 필요한 경우 근로자와 협의하여 담당 업무와 반을 조정할 수 있다.',
    ] },
    { title: '소정근로시간 및 휴게', items: [
      '근무일: 매주 {{workDayFrom}}부터 {{workDayTo}}까지 주 5일',
      '근무시간: {{startTime}}부터 {{endTime}}까지 (1일 8시간, 주 40시간)',
      '휴게시간: {{breakStart}}부터 {{breakEnd}}까지 (1시간)',
      '시험대비 기간 등 업무상 필요한 경우 근로자의 동의를 얻어 1일 소정근로시간 범위에서 시업·종업 시각을 조정할 수 있다.',
    ] },
    { title: '연장·야간·휴일근로', items: [
      '연장근로는 근로자와 합의하여 1주 12시간 이내에서 한다(근로기준법 제53조).',
      ...overtimeApproval('연장·야간(22시~06시)·휴일근로'),
      '연장·야간(22시~06시)·휴일근로에 대하여는 실제 근로시간에 따라 근로기준법이 정하는 가산수당을 계산하여 다음 달 임금과 함께 별도로 지급한다. 이 수당은 아래 월 임금에 포함되어 있지 않다.',
    ] },
    { title: '임금', blocks: [
      { items: ['월 임금은 다음과 같다.'] },
      { table: { head: ['항목', '금액', '성격'], rows: [
        ['기본급', '{{baseSalary}}', '월 소정근로시간(주휴 포함 209시간)에 대한 임금'],
        ['연차수당(선지급)', '{{leaveAllowance}}', '연차유급휴가 조항에 따라 매월 미리 지급하는 연차휴가 미사용수당'],
        ['식대', '{{meal}}', '회사가 식사를 현물로 제공하지 않는 경우 지급 (비과세)'],
        ['월 임금 합계', '{{monthlyTotal}}', ''],
      ] } },
      { items: [
        '특강수당, 내신대비수당 등은 실제 근무에 따라 회사가 정한 기준으로 산정하여 별도로 지급한다.',
        '임금은 매월 1일부터 말일까지를 산정기간으로 하여 다음 달 10일에 근로자 명의 계좌로 지급한다. 지급일이 휴일이면 그 전날 지급한다.',
        '회사는 근로소득세와 4대보험 근로자 부담분을 원천공제하며, 매월 항목별 금액과 계산방법을 적은 임금명세서를 서면 또는 전자문서로 교부한다.',
      ] },
    ] },
    { title: '휴일', items: [
      '주휴일은 매주 {{weeklyHoliday}}로 하며, 1주 소정근로일을 개근한 경우 유급으로 한다.',
      '근로자의 날(5월 1일)과 관공서 공휴일·대체공휴일은 유급휴일로 한다.',
      '수업 일정상 공휴일 근무가 필요한 경우 회사는 근로자대표와 서면으로 합의하여 공휴일을 다른 근로일로 대체할 수 있다(근로기준법 제55조 제2항). 이 경우 원래의 공휴일 근무는 휴일근로로 보지 않는다.',
    ] },
    { title: '연차유급휴가와 연차수당 선지급', items: [
      '회사는 근로기준법 제60조에 따라 연차유급휴가를 부여하며, 근로자는 이를 사용할 수 있다.',
      '회사는 연차휴가 미사용수당을 임금표의 "연차수당(선지급)" 항목으로 매월 미리 지급한다. 이 금액은 1일 통상임금에 해당 연도 연차일수를 곱하고 12로 나눈 금액 이상으로 한다.',
      '연차수당을 미리 받았다는 이유로 연차휴가 사용이 제한되지 않으며, 회사는 연차휴가 사용을 이유로 근로자에게 불이익을 주지 않는다.',
      '근로자의 휴가 청구 시기가 시험대비 기간 등 학원 운영에 막대한 지장을 주는 경우 회사는 그 시기를 변경할 수 있다(근로기준법 제60조 제5항).',
      '회사는 근로자대표와 서면으로 합의하여 방학 중 휴원일, 명절 전후 휴무일 등 특정한 근로일에 근로자를 휴무시키고 이를 연차휴가로 대체할 수 있다(근로기준법 제62조).',
      { t: '연차 산정기간이 끝나면 회사는 선지급한 연차수당과 실제로 사용하지 않은 연차일수에 대한 법정 수당을 비교하여 정산한다. 법정 수당이 더 많으면 회사가 차액을 지급하고, 선지급액이 더 많으면 회사는 근로자에게 정산 내역을 서면 또는 전자문서로 알리고 근로자의 동의를 받아 다음 달 임금에서 공제할 수 있다.', showIf: 'settleUsedLeave' },
      { t: '회사는 근로자가 연차휴가를 사용한 경우에도 이미 지급한 연차수당을 돌려받거나 공제하지 않는다. 다만 연차 산정기간이 끝났을 때 사용하지 않은 연차일수에 대한 법정 수당이 선지급 총액보다 많으면 회사가 그 차액을 지급한다.', showIf: '!settleUsedLeave' },
      '연차휴가를 사용하려는 근로자는 사용일 {{leaveNoticeDays}}일 전까지 회사에 신청한다.',
    ] },
    { title: '퇴직급여', p: '계속근로기간이 1년 이상이고 4주 평균 1주 소정근로시간이 15시간 이상인 경우 근로자퇴직급여 보장법에 따라 퇴직금을 지급한다.' },
    { title: '사회보험', p: '회사는 근로자를 국민연금, 건강보험(장기요양보험 포함), 고용보험, 산업재해보상보험에 가입시킨다.' },
    { title: '채용 시 확인', p: '근로자는 학원의 설립·운영 및 과외교습에 관한 법률, 아동·청소년의 성보호에 관한 법률 제56조, 아동복지법 제29조의3에 따라 회사가 성범죄 경력과 아동학대 관련 범죄 전력을 조회하는 데 동의하며, 강사로 근무하는 경우 강사 등록에 필요한 서류를 제출한다.' },
    cctvArticle('근로자', '회사'),
    { title: '비밀유지', p: '근로자는 재직 중은 물론 퇴직 후에도 업무상 알게 된 학생·학부모의 개인정보와 회사의 교재·수업자료를 회사의 허락 없이 외부에 공개하거나 사용하지 않는다.' },
    dismissalArticle('학생'),
    { title: '전자계약 및 교부', items: [
      '이 계약은 전자문서와 전자서명으로 체결할 수 있으며, 전자서명은 서면 서명과 같은 효력을 가진다.',
      '회사는 계약 체결 즉시 이 계약서를 근로자에게 전자문서(이메일 또는 웹페이지)로 교부하며, 근로자는 언제든지 이를 내려받을 수 있다.',
    ] },
    { title: '기타', p: '이 계약에 정하지 않은 사항은 근로기준법 등 관계 법령과 회사의 취업규칙에 따른다.' },
  ],
};

// ---------- ② 비율제 강사 (4대보험) ----------
const ratio = {
  id: 'ratio',
  title: '근로계약서',
  subtitle: '비율제 강사 · 4대보험 적용',
  partyLabel: '근로자',
  fields: [
    { key: 'startDate', label: '근로 시작일', type: 'date', required: true },
    { key: 'workDays', label: '근무 요일', type: 'text', required: true, help: '예: 월요일, 수요일, 금요일' },
    { key: 'startTime', label: '시업 시각', type: 'time', required: true },
    { key: 'endTime', label: '종업 시각', type: 'time', required: true },
    { key: 'breakStart', label: '휴게 시작', type: 'time', required: true },
    { key: 'breakEnd', label: '휴게 끝', type: 'time', required: true, help: '4시간 근무에 30분, 8시간 근무에 1시간 이상' },
    { key: 'dailyHours', label: '1일 소정근로시간', type: 'number', required: true },
    { key: 'weeklyHours', label: '주 소정근로시간', type: 'number', required: true, help: '15시간 미만이면 연차·주휴·퇴직금이 생기지 않아 이 양식과 맞지 않습니다' },
    { key: 'weeklyHoliday', label: '주휴일', type: 'select', options: WEEKDAYS, default: '일요일' },
    { key: 'ratePercent', label: '비율(%)', type: 'percent', required: true },
    { key: 'revenueExclusions', label: '실수납액에서 빼는 항목', type: 'text', default: '환불액과 교재비' },
    { key: 'leaveAllowance', label: '연차수당 선지급(월, 정액)', type: 'money', required: true },
    { key: 'meal', label: '식대(월)', type: 'money', default: 200000 },
    { key: 'minGuarantee', label: '월 최저보장액 사용', type: 'checkbox', default: false },
    { key: 'minGuaranteeAmount', label: '월 최저보장액', type: 'money', required: true, showIf: 'minGuarantee' },
    { key: 'settleUsedLeave', label: '사용한 연차만큼 연말 정산(공제)', type: 'checkbox', default: true },
    { key: 'leaveNoticeDays', label: '연차 신청 기한(사용일 며칠 전)', type: 'number', default: 3 },
  ],
  intro: '근로자는 회사의 근로자로서 4대보험과 근로기준법의 적용을 받으며, 임금 중 기본급은 담당 수업의 수강료에 비례하여 정한다.',
  articles: [
    { title: '근로계약기간', p: '근로계약기간은 {{startDate}}부터 기간의 정함이 없는 것으로 한다.' },
    { title: '근무장소 및 업무', items: [
      '근무장소: {{workplace}}',
      `업무내용: ${TASK_TEXT}`,
      '담당 반과 시간표는 회사가 근로자와 협의하여 학기마다 정한다.',
    ] },
    { title: '소정근로시간 및 휴게', items: [
      '근무일: 매주 {{workDays}} (주휴일 제외)',
      '근무시간: {{startTime}}부터 {{endTime}}까지 (1일 {{dailyHours}}시간, 주 {{weeklyHours}}시간)',
      '휴게시간: {{breakStart}}부터 {{breakEnd}}까지',
      '수업 준비, 상담, 보강 등 회사가 지시하거나 승인한 업무 시간은 근로시간에 포함한다.',
      '연장·야간(22시~06시)·휴일근로는 근로자와 합의하여 하며, 연장근로는 1주 12시간 이내로 한다(근로기준법 제53조).',
      ...overtimeApproval('연장·야간·휴일근로'),
      '연장·야간·휴일근로에 대하여는 실제 근로시간에 따라 근로기준법이 정하는 가산수당을 별도로 지급한다.',
    ] },
    { title: '임금', blocks: [
      { items: [
        '월 비율급 산정액은 해당 월 담당 반 수강료 실수납액에 {{ratePercent}}%를 곱한 금액으로 한다.',
        '수강료 실수납액은 해당 월에 실제로 납부된 수강료에서 공제 항목({{revenueExclusions}})을 뺀 금액으로 한다. 회사는 매월 반별 수강생 수, 실수납액, 산정액을 적은 산정 내역을 임금명세서와 함께 근로자에게 제공한다.',
        '회사는 월 비율급 산정액을 다음 항목으로 나누어 지급한다.',
      ] },
      { table: { head: ['항목', '금액', '성격'], rows: [
        ['연차수당(선지급)', '{{leaveAllowance}} (정액)', '연차유급휴가 조항에 따라 매월 미리 지급하는 연차휴가 미사용수당'],
        ['식대', '{{meal}}', '회사가 식사를 현물로 제공하지 않는 경우 지급 (비과세)'],
        ['기본급', '산정액 − 위 두 항목', '소정근로시간에 대한 임금'],
      ] } },
      { items: [
        '기본급과 식대의 합계가 소정근로시간에 최저임금을 곱한 금액(주휴수당 포함)보다 적은 달에는 회사가 그 차액을 기본급에 더하여 지급한다.',
        { t: '회사는 월 임금(연차수당 제외)이 {{minGuaranteeAmount}}에 못 미치는 달에는 그 차액을 기본급에 더하여 지급한다.', showIf: 'minGuarantee' },
        '특강·내신대비 수업은 회사가 정한 기준에 따라 별도 수당으로 지급한다.',
        '임금은 매월 1일부터 말일까지를 산정기간으로 하여 다음 달 10일에 근로자 명의 계좌로 지급하며, 지급일이 휴일이면 그 전날 지급한다.',
        '회사는 근로소득세와 4대보험 근로자 부담분을 원천공제하고, 매월 임금명세서를 서면 또는 전자문서로 교부한다.',
      ] },
    ] },
    { title: '휴일', items: [
      '주휴일은 매주 {{weeklyHoliday}}로 하며, 1주 소정근로일을 개근한 경우 유급으로 한다.',
      '근로자의 날(5월 1일)과 관공서 공휴일·대체공휴일은 유급휴일로 하되, 회사는 근로자대표와 서면으로 합의하여 공휴일을 다른 근로일로 대체할 수 있다.',
    ] },
    { title: '연차유급휴가와 연차수당 선지급', items: [
      '회사는 근로기준법 제60조에 따라 연차유급휴가를 부여하며, 근로자는 이를 사용할 수 있다. 1주 소정근로시간이 40시간 미만이면 연차는 시간 단위로 비례하여 부여한다(통상근로자 연차일수 × 근로자의 주 소정근로시간 ÷ 40 × 8시간).',
      '회사는 연차휴가 미사용수당을 임금표의 "연차수당(선지급)" 항목으로 매월 미리 지급한다. 이 금액은 법정 연차수당을 12로 나눈 금액 이상으로 한다.',
      '연차수당 계산의 기준이 되는 1일 통상임금은 근로기준법 시행령 제6조에 따라 직전 3개월간 기본급·식대 총액을 그 기간의 총 소정근로시간으로 나눈 시간급에 1일 소정근로시간을 곱하여 정한다.',
      '연차수당을 미리 받았다는 이유로 연차휴가 사용이 제한되지 않으며, 회사는 연차휴가 사용을 이유로 근로자에게 불이익을 주지 않는다.',
      '근로자의 휴가 청구 시기가 시험대비 기간 등 학원 운영에 막대한 지장을 주는 경우 회사는 그 시기를 변경할 수 있다(근로기준법 제60조 제5항).',
      '회사는 근로자대표와 서면으로 합의하여 방학 중 휴원일, 명절 전후 휴무일 등 특정한 근로일에 근로자를 휴무시키고 이를 연차휴가로 대체할 수 있다(근로기준법 제62조).',
      { t: '연차 산정기간이 끝나면 회사는 선지급한 연차수당과 실제로 사용하지 않은 연차에 대한 법정 수당을 비교하여 정산한다. 법정 수당이 더 많으면 회사가 차액을 지급하고, 선지급액이 더 많으면 회사는 근로자에게 정산 내역을 서면 또는 전자문서로 알리고 근로자의 동의를 받아 다음 달 임금에서 공제할 수 있다.', showIf: 'settleUsedLeave' },
      { t: '회사는 근로자가 연차휴가를 사용한 경우에도 이미 지급한 연차수당을 돌려받거나 공제하지 않는다. 다만 연차 산정기간이 끝났을 때 사용하지 않은 연차에 대한 법정 수당이 선지급 총액보다 많으면 회사가 그 차액을 지급한다.', showIf: '!settleUsedLeave' },
      '연차휴가를 사용하려는 근로자는 사용일 {{leaveNoticeDays}}일 전까지 회사에 신청한다.',
    ] },
    { title: '퇴직급여 및 사회보험', items: [
      '계속근로기간이 1년 이상이고 4주 평균 1주 소정근로시간이 15시간 이상인 경우 근로자퇴직급여 보장법에 따라 퇴직금을 지급한다.',
      '회사는 근로자를 국민연금, 건강보험(장기요양보험 포함), 고용보험, 산업재해보상보험에 가입시킨다.',
    ] },
    { title: '채용 시 확인', p: '근로자는 학원의 설립·운영 및 과외교습에 관한 법률, 아동·청소년의 성보호에 관한 법률 제56조, 아동복지법 제29조의3에 따라 회사가 성범죄 경력과 아동학대 관련 범죄 전력을 조회하는 데 동의하며, 강사 등록에 필요한 서류를 제출한다.' },
    cctvArticle('근로자', '회사'),
    { title: '수업자료와 비밀유지', p: '회사가 제공하거나 회사 업무로 제작한 교재·시험지·수업자료의 저작권 처리는 별도 합의에 따르며, 근로자는 학생·학부모의 개인정보를 재직 중과 퇴직 후 모두 외부에 공개하거나 사용하지 않는다.' },
    dismissalArticle('담당 반'),
    { title: '전자계약 및 교부', items: [
      '이 계약은 전자문서와 전자서명으로 체결할 수 있으며, 전자서명은 서면 서명과 같은 효력을 가진다.',
      '회사는 계약 체결 즉시 이 계약서를 근로자에게 전자문서(이메일 또는 웹페이지)로 교부하며, 근로자는 언제든지 이를 내려받을 수 있다.',
    ] },
    { title: '기타', p: '이 계약에 정하지 않은 사항은 근로기준법 등 관계 법령과 회사의 취업규칙에 따른다.' },
  ],
};

// ---------- ③ 시간제 조교 (단시간 근로) ----------
const assistant = {
  id: 'assistant',
  title: '단시간 근로계약서',
  subtitle: '시간제 조교',
  partyLabel: '근로자',
  fields: [
    { key: 'startDate', label: '계약 시작일', type: 'date', required: true },
    { key: 'endDate', label: '계약 종료일', type: 'date', required: true, help: '최대 2년' },
    { key: 'duty', label: '업무내용', type: 'text', default: '채점, 학생 질의응답, 자습실 관리, 출결 확인, 수업 보조 및 회사가 지시하는 관련 업무' },
    { key: 'schedule', label: '요일별 근무시간', type: 'schedule', required: true,
      help: '요일마다 시작·끝·휴게 시각을 넣으면 1일·주 근로시간이 자동 계산됩니다. 주 15시간 미만 권장' },
    { key: 'hourlyWage', label: '시급', type: 'money', required: true },
    { key: 'weeklyHoliday', label: '주휴일 (주 15시간 이상일 때)', type: 'select', options: WEEKDAYS, default: '일요일', showIf: 'weekly15' },
  ],
  articles: [
    { title: '근로계약기간', p: '근로계약기간은 {{startDate}}부터 {{endDate}}까지로 한다. 기간이 끝나기 전에 양측이 합의하면 다시 계약할 수 있다.' },
    { title: '근무장소 및 업무', items: ['근무장소: {{workplace}}', '업무내용: {{duty}}'] },
    { title: '근로일 및 근로시간', blocks: [
      { scheduleTable: true },
      { items: [
        '휴게시간은 4시간 근무에 30분 이상을 근무시간 도중에 부여한다.',
        '회사는 근로자의 동의 없이 위 근로시간을 초과하여 근로시키지 않으며, 초과근로는 1주 12시간 이내로 한다.',
        ...overtimeApproval('위 근로시간을 초과하는 근로와 야간(22시~06시)·휴일근로'),
      ] },
    ] },
    { title: '임금', items: [
      '시급: {{hourlyWage}}',
      '월 임금은 시급에 해당 월의 실제 근로시간을 곱하여 계산한다.',
      { t: '1주 소정근로일을 개근하면 주휴수당(1주 소정근로시간 ÷ 40 × 8시간 × 시급)을 지급한다.', showIf: 'weekly15' },
      { t: '1주 소정근로시간이 15시간 미만이므로 주휴수당은 발생하지 않는다.', showIf: '!weekly15' },
      '임금은 매월 1일부터 말일까지를 산정기간으로 하여 다음 달 10일에 근로자 명의 계좌로 지급하며, 지급일이 휴일이면 그 전날 지급한다.',
    ] },
    { title: '휴일 및 휴가', items: [
      { t: '주휴일은 매주 {{weeklyHoliday}}로 하며, 근로기준법에 따른 연차유급휴가를 근로시간에 비례하여 부여한다.', showIf: 'weekly15' },
      { t: '1주 소정근로시간이 15시간 미만이므로 주휴일과 연차유급휴가는 적용하지 않는다(근로기준법 제18조 제3항).', showIf: '!weekly15' },
    ] },
    { title: '채용 시 확인', p: '근로자는 아동·청소년의 성보호에 관한 법률 제56조와 아동복지법 제29조의3에 따라 회사가 성범죄 경력과 아동학대 관련 범죄 전력을 조회하는 데 동의한다.' },
    cctvArticle('근로자', '회사'),
    { title: '비밀유지', p: '근로자는 업무상 알게 된 학생·학부모 개인정보와 시험지·수업자료를 재직 중과 퇴직 후 모두 외부에 공개하거나 사용하지 않는다.' },
    dismissalArticle('업무'),
    { title: '전자계약 및 교부', items: [
      '이 계약은 전자문서와 전자서명으로 체결할 수 있으며, 전자서명은 서면 서명과 같은 효력을 가진다.',
      '회사는 계약 체결 즉시 이 계약서를 근로자에게 전자문서(이메일 또는 웹페이지)로 교부한다.',
    ] },
    { title: '기타', p: '이 계약에 정하지 않은 사항은 근로기준법과 기간제 및 단시간근로자 보호 등에 관한 법률에 따른다.' },
  ],
};

// ---------- ④ 업무위탁 (3.3% 사업소득) ----------
const consignment = {
  id: 'consignment',
  title: '업무위탁계약서',
  subtitle: '사업소득 3.3% · 독립 사업자',
  partyLabel: '수탁자',
  companyLabel: '위탁자',
  // 작성 전에 관리자가 모두 체크해야 저장할 수 있게 합니다. 하나라도 아니면 ②나 ③을 쓰도록 안내.
  preconditions: [
    '학원이 출퇴근 시각이나 근무 시간을 정하지 않는다',
    '수업 외 업무(자습 감독, 출결, 상담 당번 등)를 지시하지 않는다',
    '강의 방법·교재·진도는 수탁자가 정한다',
    '수탁자가 다른 학원·기관 일을 함께 할 수 있다',
    '보수는 근무시간이 아니라 매출 비율 또는 결과물 건수로 정한다',
  ],
  fields: [
    { key: 'startDate', label: '계약 시작일', type: 'date', required: true },
    { key: 'endDate', label: '계약 종료일', type: 'date', required: true },
    { key: 'autoRenew', label: '1년 단위 자동 갱신', type: 'checkbox', default: true },
    { key: 'feeType', label: '수수료 방식', type: 'select', options: ['ratio', 'perCase'], optionLabels: ['매출 비율', '건당'], default: 'ratio' },
    { key: 'ratePercent', label: '수수료율(%)', type: 'percent', required: true, showIf: 'feeType==ratio' },
    { key: 'revenueExclusions', label: '수납완료 매출에서 빼는 항목', type: 'text', default: '환불액과 교재비', showIf: 'feeType==ratio' },
    { key: 'perCaseFee', label: '1건당 수수료', type: 'money', required: true, showIf: 'feeType==perCase' },
    { key: 'nonSolicitMonths', label: '종료 후 수강생 유인 금지 기간(개월)', type: 'number', default: 12, max: 12 },
  ],
  articles: [
    { title: '목적', p: '위탁자는 수탁자에게 아래 업무를 위탁하고, 수탁자는 독립된 사업자로서 자기 책임으로 이를 수행한다.' },
    { title: '위탁업무', p: `위탁업무: ${TASK_TEXT}` },
    { title: '계약기간 및 갱신', items: [
      '계약기간은 {{startDate}}부터 {{endDate}}까지로 한다.',
      { t: '기간 만료 30일 전까지 어느 한쪽이 서면(전자문서 포함)으로 갱신하지 않겠다는 뜻을 알리지 않으면 같은 조건으로 1년씩 갱신된다.', showIf: 'autoRenew' },
      { t: '계약을 갱신하려면 기간 만료 전에 양 당사자가 새로 합의한다.', showIf: '!autoRenew' },
    ] },
    { title: '수행 방법과 독립성', items: [
      '강의 방법, 교재, 진도, 평가 방식은 수탁자가 정한다.',
      '수업 일정과 강의실 사용은 양 당사자가 협의하여 정하며, 위탁자는 수탁자에게 출퇴근 시각이나 위탁업무 외의 업무를 지시하지 않는다.',
      '수탁자는 다른 학원이나 기관의 업무를 함께 할 수 있다.',
      '반의 개설, 폐강, 통합은 양 당사자가 협의하여 정한다.',
      '수강생이나 학부모의 의견이 접수되면 위탁자는 그 내용을 수탁자에게 알리고, 처리 방법은 양 당사자가 협의한다.',
    ] },
    { title: '수수료', items: [
      { t: '수수료는 수탁자가 담당한 반의 해당 월 수납완료 매출액에 {{ratePercent}}%를 곱한 금액으로 한다. 수납완료 매출액은 해당 월에 실제로 입금된 수강료에서 공제 항목({{revenueExclusions}})을 뺀 금액을 말한다.', showIf: 'feeType==ratio' },
      { t: '수강료가 미납된 경우 그 금액은 실제로 수납된 달의 매출액에 포함하여 정산한다.', showIf: 'feeType==ratio' },
      { t: '수강생이 퇴원하여 이미 수수료를 계산한 수강료를 환불한 경우, 그 환불액에 해당하는 수수료는 다음 달 수수료에서 차감한다.', showIf: 'feeType==ratio' },
      { t: '수수료는 완료되어 검수된 업무 1건당 {{perCaseFee}}으로 한다.', showIf: 'feeType==perCase' },
      '수수료는 매월 말일에 마감하여 다음 달 10일에 수탁자 명의 계좌로 지급하며, 위탁자는 정산 내역을 함께 제공한다.',
      '위탁자는 소득세법에 따라 사업소득세 3%와 지방소득세 0.3%를 원천징수한다. 수탁자는 근로자가 아니므로 4대보험, 연차휴가, 퇴직금은 적용하지 않는다.',
    ] },
    { title: '비용', p: '수탁자가 업무 수행에 쓰는 개인 교재·장비 비용은 수탁자가 부담한다. 수탁자는 위탁자의 강의실과 기본 시설을 위탁업무 수행에 사용할 수 있다.' },
    { title: '비밀유지와 수강생 유인 금지', items: [
      '수탁자는 계약기간 중과 종료 후에 업무로 알게 된 위탁자의 영업비밀과 수강생·학부모 개인정보를 외부에 공개하거나 사용하지 않는다.',
      '수탁자는 계약 종료 후 {{nonSolicitMonths}}개월 동안 위탁자의 수강생에게 먼저 연락하여 다른 학원이나 교습으로 옮기도록 권유하지 않는다.',
    ] },
    { title: '손해배상', p: '어느 한쪽이 이 계약을 위반하여 상대방에게 손해를 입힌 경우 실제로 발생한 손해를 배상한다.' },
    { title: '해지', items: [
      '어느 한쪽은 30일 전에 서면(전자문서 포함)으로 알리고 이 계약을 해지할 수 있다.',
      '어느 한쪽이 이 계약을 중대하게 위반하고 14일 이내에 시정하지 않으면 상대방은 즉시 계약을 해지할 수 있다.',
      // 원장님 2026-12-18: 즉시 해지 사유 항은 없애고, 이 항을 가·나·다로 나눠 읽기 쉽게
      `수탁자에게 다음 사유로 수강생 또는 학부모의 민원이 반복되거나 중대한 민원이 발생한 경우, 위탁자는 그 내용을 서면(전자문서 포함)으로 알려 즉시 시정을 요구한다.\n${COMPLAINT_CAUSES}\n시정되지 않거나 다시 발생하면 위탁자는 즉시 이 계약을 해지할 수 있다.`,
      '위탁자는 제3항에 따라 해지하기 전에 수탁자에게 사실관계를 확인하고 의견을 말할 기회를 준다.',
    ] },
    { title: '채용 시 확인', p: '수탁자가 학원 수강생을 직접 대면하는 경우 수탁자는 아동·청소년의 성보호에 관한 법률 제56조와 아동복지법 제29조의3에 따른 성범죄 경력 및 아동학대 관련 범죄 전력 조회에 동의하며, 강사 등록에 필요한 서류를 제출한다.' },
    cctvArticle('수탁자', '위탁자'),
    { title: '전자계약', p: '이 계약은 전자문서와 전자서명으로 체결할 수 있으며, 전자서명은 서면 서명과 같은 효력을 가진다. 위탁자는 체결 즉시 계약서를 수탁자에게 전자문서로 교부한다.' },
    { title: '기타', p: '이 계약에 정하지 않은 사항은 민법, 상법 등 관계 법령에 따르며, 이 계약에 관한 분쟁은 위탁자 소재지를 관할하는 법원에서 해결한다.' },
  ],
};

// ---------- ⑤ 업무위탁 (3.3%, 월 고정 위탁료) — 원장님 요청 2026-12-18 ----------
// ④를 바탕으로 제4조의 '반 개설·폐강·통합 협의' 항을 빼고, 수수료를 월 고정 위탁료로 정합니다.
// 원장님은 처음에 겸업 항 삭제 + 순수 고정급을 원하셨으나, 근로자성(가짜 3.3) 위험 설명을 듣고 아래 방식을 고르셨습니다(2026-12-18):
// 겸업 허용 항은 남김. 그 뒤 성과 수수료와 미수행 시수 공제는 원장님이 빼셨습니다(2026-12-18): 월 고정 위탁료 + 일할계산.
// 제3조: 고정 위탁료 기간(~fixedUntil)·비율제 기간(switchDate~) 명시. 제5조 ①은 고정 위탁료, ④는 비율제. 합의 시 고정 위탁료 계속은 제3조 ②에만 둠.
const consignmentFixed = {
  ...consignment,
  id: 'consignmentFixed',
  subtitle: '사업소득 3.3% · 독립 사업자 · 월 고정 위탁료',
  preconditions: [
    '학원이 출퇴근 시각을 정하지 않고, 수업·클리닉 일정은 수탁자와 협의하여 정한다',
    '수업 외 업무(자습 감독, 출결, 상담 당번 등)를 지시하지 않는다',
    '강의 방법·교재·진도는 수탁자가 정한다',
    '수탁자가 다른 학원·기관 일을 함께 할 수 있다',
    '위탁료는 근무시간·출근 일수가 아니라 위탁업무 전체에 대한 대가이고, 근태 관리를 하지 않는다',
  ],
  fields: [
    { key: 'startDate', label: '계약 시작일', type: 'date', required: true },
    { key: 'endDate', label: '계약 종료일', type: 'date', required: true },
    { key: 'autoRenew', label: '1년 단위 자동 갱신', type: 'checkbox', default: true },
    { key: 'monthlyFee', label: '월 위탁료', type: 'money', required: true, default: 5000000 },
    { key: 'fixedUntil', label: '고정 위탁료 적용 마지막 날', type: 'date', required: true, default: '2027-06-30', help: '다음 날부터 비율제로 바뀝니다' },
    { key: 'ratePercent', label: '전환 후 수수료율(%)', type: 'percent', required: true, default: 48, help: '담당 반 수납완료 매출액에 곱하는 비율' },
    { key: 'revenueExclusions', label: '수납완료 매출에서 빼는 항목', type: 'text', default: '환불액과 교재비' },
    { key: 'nonSolicitMonths', label: '종료 후 수강생 유인 금지 기간(개월)', type: 'number', default: 12, max: 12 },
  ],
  articles: consignment.articles.map((a) => {
    // 원장님 2026-12-18: 계약기간을 고정 위탁료 기간과 비율제 기간 두 개로 명시
    if (a.title === '계약기간 및 갱신') return { ...a, items: [
      { t: '계약기간은 {{startDate}}부터 {{endDate}}까지로 하며, 다음 두 기간으로 나눈다.\n가. 고정 위탁료 기간: {{startDate}}부터 {{fixedUntil}}까지 (제5조 제1항의 월 고정 위탁료)\n나. 비율제 기간: {{switchDate}}부터 {{endDate}}까지 (제5조 제4항의 비율제 수수료)', showIf: 'hasRatioPeriod' },
      { t: '계약기간은 {{startDate}}부터 {{endDate}}까지로 하며, 이 기간에는 제5조 제1항의 월 고정 위탁료를 적용한다.', showIf: '!hasRatioPeriod' },
      { t: '비율제 기간에도 양 당사자가 합의하면 고정 위탁료를 계속 적용할 수 있으며, 이 경우 그 금액과 기간은 합의로 정한다.', showIf: 'hasRatioPeriod' },
      { t: '기간 만료 30일 전까지 어느 한쪽이 서면(전자문서 포함)으로 갱신하지 않겠다는 뜻을 알리지 않으면 비율제 기간의 조건으로 1년씩 갱신된다.', showIf: 'renewRatio' },
      { t: '기간 만료 30일 전까지 어느 한쪽이 서면(전자문서 포함)으로 갱신하지 않겠다는 뜻을 알리지 않으면 1년씩 갱신되며, 갱신된 기간에도 {{fixedUntil}}까지는 고정 위탁료를, {{switchDate}}부터는 제5조 제4항의 비율제 수수료를 적용한다.', showIf: 'renewSame' },
      { t: '계약을 갱신하려면 기간 만료 전에 양 당사자가 새로 합의한다.', showIf: '!autoRenew' },
    ] };
    if (a.title === '수행 방법과 독립성') return { ...a, items: [
      ...a.items.filter((t) => !String(t).startsWith('반의 개설')),
      // 강의 시수 (원장님 2026-12-18, 위험을 줄인 안): 휴게시간·고정 근무표 대신 '시수 + 협의'로 적음. 1시수 60분, 자유시간 문구는 원장님이 뺌
      '수탁자의 주간 위탁업무량은 수업과 클리닉을 합하여 40시수로 하며, 1시수는 60분으로 한다. 수업은 1일 5시수, 클리닉은 1일 2~3시수를 기준으로 한다.',
      '요일별 수업·클리닉 일정은 양 당사자가 협의하여 정한다. 수탁자는 토요일 시수에 맞추어 평일 클리닉 시수를 스스로 조정하여 주간 업무량을 채우며, 이를 채우기 어려운 사정이 생기면 미리 위탁자와 협의한다.',
    ] };
    if (a.title === '수수료') return { ...a, items: [
      '고정 위탁료 기간의 수수료는 월 {{monthlyFee}}의 고정 위탁료로 하며, 제2조의 위탁업무 전체를 수행한 데 대한 대가이다.',
      '계약기간이 한 달에 못 미치는 달의 수수료는 일할계산한다(월 위탁료 × 그 달의 계약일수 ÷ 그 달의 날짜 수).',
      // 원장님 2026-12-18: 제4조 제6항(주간 업무량)을 채우지 못하면 그 비율만큼 차감. 고정 위탁료 기간에만 적용.
      '수탁자가 제4조 제6항에 따라 주간 위탁업무량을 채우지 못한 경우, 그 달의 고정 위탁료는 채우지 못한 비율만큼 차감한다.',
      '비율제 기간의 수수료는 수탁자가 담당한 반의 해당 월 수납완료 매출액에 {{ratePercent}}%를 곱한 금액(비율제)으로 한다.',
      '수납완료 매출액은 해당 월에 실제로 입금된 수강료에서 공제 항목({{revenueExclusions}})을 뺀 금액을 말하며, 미납된 수강료는 실제로 수납된 달에 포함하고 이미 수수료를 계산한 수강료를 환불한 경우 그에 해당하는 수수료는 다음 달 수수료에서 차감한다.',
      '수수료는 매월 말일에 마감하여 다음 달 10일에 수탁자 명의 계좌로 지급하며, 위탁자는 정산 내역을 함께 제공한다.',
      '위탁자는 소득세법에 따라 사업소득세 3%와 지방소득세 0.3%를 원천징수한다. 수탁자는 근로자가 아니므로 4대보험, 연차휴가, 퇴직금은 적용하지 않는다.',
    ] };
    return a;
  }),
};

// ---------- ⑥ 관리형 학습관 파트타임 (단시간 근로) — 원장님 요청 2026-12-26 ----------
// 근무 07:45~10:30 (주 13시간 45분, 주휴수당 없음)과 주말 근무 협의 항은 원장님 2026-12-26.
// 원장님이 주신 '업무 용역 계약서' 초안의 기간·시간·업무·시급·지급일·준수사항·비밀유지 문구를 근로계약서로 옮긴 것 (원장님: "근로계약서로 해줘").
// 휴일·채용 시 확인·전자계약·기타 조항은 ③과 같은 문구를 그대로 씁니다. 세금은 원장님 문구("관계 법령에 따른다")대로 두고 3.3%는 적지 않습니다.
const fromAssistant = (title) => assistant.articles.find((a) => a.title === title);
const studyHallDismissal = dismissalArticle('업무');
const studyHall = {
  id: 'studyHall',
  title: '근로계약서',
  subtitle: '관리형 학습관 파트타임',
  partyLabel: '근로자',
  company: { name: STUDY_HALL.name, address: STUDY_HALL.address, workplace: `${STUDY_HALL.site}, ${STUDY_HALL.siteAddress}`,
    lines: [`사업장 ${STUDY_HALL.site}`, `사업자등록번호 ${STUDY_HALL.bizNo}`, `법인등록번호 ${STUDY_HALL.corpNo}`] },
  bankLine: true, // 서명란에 급여 계좌 표시
  hoursInMinutes: true, // 근무표에 2.75시간 대신 2시간 45분으로 표시
  fields: [
    { key: 'startDate', label: '계약 시작일', type: 'date', required: true, default: '2026-12-28' },
    { key: 'endDate', label: '계약 종료일', type: 'date', required: true, default: '2027-02-28', help: '최대 2년' },
    { key: 'schedule', label: '요일별 근무시간', type: 'schedule', required: true,
      default: WEEKDAYS.slice(0, 5).map((day) => ({ day, start: '07:45', end: '10:30', breakStart: '', breakEnd: '' })),
      help: '끝나는 시각을 바꾸면 1일·주 근로시간과 주휴수당 조항이 자동으로 바뀝니다 (주 15시간 이상이면 주휴수당 발생)' },
    { key: 'hourlyWage', label: '시급', type: 'money', required: true, default: 11000 },
    { key: 'weeklyHoliday', label: '주휴일 (주 15시간 이상일 때)', type: 'select', options: WEEKDAYS, default: '일요일', showIf: 'weekly15' },
    { key: 'bank', label: '급여 받을 은행', type: 'text', required: true, source: 'self' },
    { key: 'account', label: '계좌번호 (본인 명의)', type: 'text', required: true, source: 'self' },
  ],
  articles: [
    { title: '근로계약기간', p: '근로계약기간은 {{startDate}}부터 {{endDate}}까지로 하며, 기간이 끝나면 계약은 종료된다. 계약 기간의 연장은 상호 협의하여 결정한다.' },
    { title: '근무장소 및 업무', items: [
      '근무장소: {{workplace}}',
      '업무내용은 다음과 같다.\n가. 학생 등원 확인 및 출결 관리\n나. 지각 및 결석 학생 확인\n다. 학생의 학습 태도 및 면학 분위기 관리\n라. 학습 시간 중 학생의 무단이탈 및 소란 행위 관리\n마. 학생 문의 및 특이사항 확인·보고\n바. 기타 학생 관리와 관련하여 상호 협의한 업무',
    ] },
    { title: '근로일 및 근로시간', blocks: [
      { scheduleTable: true },
      { items: [
        // 원장님 2026-12-26: 학습관은 공휴일·명절에도 운영, 그날 따로 수당 없음. 주 15시간 미만은 근로기준법 제18조 제3항으로 제55조(공휴일 유급휴일)가 적용되지 않아 가능.
        // 주 15시간 이상이면 이 약정이 무효가 될 수 있어(제15조) 법 기준 문구로 바뀜. 노동절처럼 다른 법에 따른 수당은 단서로 남김.
        { t: '관리형 학습관은 공휴일과 명절에도 운영한다. 공휴일이나 명절이 위 근무일과 겹치면 통상의 근무일로 보아 실제 근로한 시간에 대한 시급을 지급하고, 휴일수당은 별도로 지급하지 않는다(근로기준법 제18조 제3항). 다만 관계 법령에 따라 지급하여야 하는 수당이 있으면 그에 따른다.', showIf: '!weekly15' },
        { t: '관리형 학습관은 공휴일과 명절에도 운영한다. 관공서 공휴일의 유급휴일 보장과 그날 근무에 대한 수당은 근로기준법에 따른다.', showIf: 'weekly15' },
        '휴원일의 근무 여부는 상호 협의하여 결정한다.',
        '필요한 경우 회사와 근로자가 협의하여 합의한 날에 주말(토요일·일요일) 근무를 할 수 있다.',
        '1일 근로시간이 4시간 이상인 경우 30분 이상의 휴게시간을 근무시간 도중에 부여한다.',
        '회사는 근로자의 동의 없이 위 근로시간을 초과하여 근로시키지 않으며, 초과근로는 1주 12시간 이내로 한다.',
        ...overtimeApproval('위 근로시간을 초과하는 근로와 야간(22시~06시)·휴일근로'),
      ] },
    ] },
    { title: '임금', items: [
      { t: '시급은 {{hourlyWage}}으로 하며, 1일 {{dailyHoursText}} 근무 기준 {{dailyPay}}이다.', showIf: 'dailyPay' },
      { t: '시급은 {{hourlyWage}}으로 한다.', showIf: '!dailyPay' },
      '임금은 매월 1일부터 말일까지 실제 근로한 시간을 기준으로 계산한다.',
      { t: '1주 소정근로일을 개근하면 주휴수당(1주 소정근로시간 ÷ 40 × 8시간 × 시급)을 별도로 지급한다.', showIf: 'weekly15' },
      { t: '1주 소정근로시간이 15시간 미만이므로 주휴수당은 발생하지 않는다.', showIf: '!weekly15' },
      '임금은 다음 달 10일에 근로자가 지정한 본인 명의 계좌로 지급하며, 지급일이 공휴일 또는 금융기관의 휴무일이면 직후 영업일에 지급한다.',
      '세금 및 기타 공제 사항은 관계 법령에 따른다.',
    ] },
    fromAssistant('휴일 및 휴가'),
    { title: '근무 준수사항', items: [
      '근로자는 정해진 업무를 성실하고 책임감 있게 수행한다.',
      '근로자는 학생을 존중하며 학생 관리 과정에서 부적절한 언행을 하지 않는다.',
      '근로자는 근무 중 개인적인 휴대전화 사용 등 학생 관리에 지장을 주는 행위를 자제한다.',
      '근로자는 근무가 어려운 경우 사전에 회사에 알린다.',
      '근로자는 학생 관련 사고 및 특이사항이 발생하면 즉시 회사에 보고한다.',
    ] },
    fromAssistant('채용 시 확인'),
    cctvArticle('근로자', '회사'),
    { title: '비밀유지 및 개인정보 보호', p: '근로자는 업무 수행 중 알게 된 학생 및 학부모의 개인정보, 성적, 상담 내용, 학원 내부 운영 정보 등을 외부에 공개하거나 업무 이외의 목적으로 이용하여서는 아니 된다. 본 의무는 계약 종료 후에도 유효하다.' },
    { ...studyHallDismissal, items: [
      ...studyHallDismissal.items,
      '계약이 종료되면 회사는 그때까지 발생한 임금을 관계 법령이 정한 기한까지 정산하여 지급한다.',
    ] },
    fromAssistant('전자계약 및 교부'),
    fromAssistant('기타'),
  ],
};

export const CONTRACT_TEMPLATES = { regular, ratio, assistant, consignment, consignmentFixed, studyHall };
export const TEMPLATE_ORDER = ['regular', 'ratio', 'assistant', 'consignment', 'consignmentFixed', 'studyHall'];
export const TEMPLATE_LABELS = {
  regular: '① 정규직 근로계약서 (4대보험)',
  ratio: '② 비율제 강사 근로계약서 (4대보험)',
  assistant: '③ 시간제 조교 단시간 근로계약서',
  consignment: '④ 업무위탁계약서 (3.3%)',
  consignmentFixed: '⑤ 업무위탁계약서 (3.3%, 월 고정 위탁료)',
  studyHall: '⑥ 관리형 학습관 파트타임 근로계약서',
};

// 기본값 채우기: 직원 정보·관리자 설정·필드 default 순으로 채웁니다.
export function applyDefaults(typeId, values, { employee = {}, settings = {}, today = new Date().toISOString().slice(0, 10) } = {}) {
  const v = { ...values };
  if (v.empName == null && employee.name) v.empName = employee.name;
  if (v.empBirth == null && employee.birth6) {
    const b = employee.birth6; const yy = Number(b.slice(0, 2));
    v.empBirth = `${yy > 30 ? 1900 + yy : 2000 + yy}. ${Number(b.slice(2, 4))}. ${Number(b.slice(4, 6))}.`;
  }
  if (v.joinDate == null && employee.joinDate) v.joinDate = employee.joinDate;
  for (const f of fieldsFor(typeId)) {
    if (v[f.key] != null || f.default === undefined) continue;
    v[f.key] = f.default === 'today' ? today : f.default;
  }
  return v;
}

// 비어 있는 필수 항목 목록 (보이지 않는 항목은 검사하지 않음). 서버·화면 양쪽에서 쓰세요.
export function missingRequired(typeId, values) {
  const ctx = { ...values, ...derive(typeId, values) };
  return fieldsFor(typeId).filter((f) => f.required && test(f.showIf, ctx))
    .filter((f) => { const v = values[f.key]; return v == null || v === '' || (Array.isArray(v) && !v.length); })
    .map((f) => ({ key: f.key, label: f.label }));
}

export function fieldsFor(typeId) {
  return [...COMMON_FIELDS, ...CONTRACT_TEMPLATES[typeId].fields];
}

// ---------- 계산 값 ----------
// schedule 값 형식: [{ day:'월요일', start:'15:00', end:'19:30', breakStart:'17:00', breakEnd:'17:30' }]
function minutes(t) { if (!t) return 0; const [h, m] = t.split(':').map(Number); return h * 60 + m; }
export function scheduleHours(row) {
  const work = minutes(row.end) - minutes(row.start);
  const brk = row.breakStart && row.breakEnd ? minutes(row.breakEnd) - minutes(row.breakStart) : 0;
  return Math.max(0, (work - brk) / 60);
}

// 2.75 → '2시간 45분'
function hoursLabel(h) {
  const m = Math.round(h * 60);
  return [m >= 60 ? `${Math.floor(m / 60)}시간` : '', m % 60 ? `${m % 60}분` : ''].filter(Boolean).join(' ') || '0시간';
}

// 입사일부터 기준일까지 근속 연수에 따른 연차일수 (1년 미만이면 월 1일 → 12로 환산하지 않고 월 1일분)
export function annualLeaveDays(joinDate, onDate) {
  if (!joinDate) return 15;
  const j = new Date(joinDate), d = new Date(onDate || Date.now());
  const years = (d - j) / (365.25 * 24 * 3600 * 1000);
  if (years < 1) return null; // 1년 미만: 매월 1일
  return Math.min(25, 15 + Math.floor((Math.floor(years) - 1) / 2));
}

export function derive(typeId, v) {
  const out = {};
  if (typeId === 'regular') {
    if (v.baseSalary) out.monthlyTotal = (v.baseSalary || 0) + (v.leaveAllowance || 0) + (v.meal || 0);
    const ordinary = (v.baseSalary || 0) + (v.meal || 0);
    const daily = ordinary / 209 * 8;
    const days = annualLeaveDays(v.joinDate || v.startDate, v.startDate);
    out.legalMinLeaveAllowance = Math.ceil(days === null ? daily : daily * days / 12);
    const year = new Date(v.startDate || Date.now()).getFullYear();
    out.minWageMonthly = (MIN_WAGE[year] || MIN_WAGE[2027]) * 209;
    out.warnings = [];
    if ((v.leaveAllowance || 0) < out.legalMinLeaveAllowance) out.warnings.push(`연차수당이 법정 최소액 ${out.legalMinLeaveAllowance.toLocaleString()}원보다 적습니다.`);
    if (ordinary < out.minWageMonthly) out.warnings.push(`기본급+식대가 최저임금 월액 ${out.minWageMonthly.toLocaleString()}원보다 적습니다.`);
  }
  if (typeId === 'ratio') {
    out.warnings = [];
    if ((v.weeklyHours || 0) < 15) out.warnings.push('주 15시간 미만이면 연차·주휴·퇴직금 조항과 맞지 않습니다. ③ 양식을 검토하세요.');
  }
  if (typeId === 'assistant') {
    const rows = v.schedule || [];
    out.weeklyHours = rows.reduce((s, r) => s + scheduleHours(r), 0);
    out.weekly15 = out.weeklyHours >= 15;
    out.monthly60 = out.weeklyHours * 4.345 >= 60;
    const year = new Date(v.startDate || Date.now()).getFullYear();
    const mw = MIN_WAGE[year] || MIN_WAGE[2027];
    out.warnings = [];
    if ((v.hourlyWage || 0) < mw) out.warnings.push(`시급이 ${year}년 최저임금 ${mw.toLocaleString()}원보다 적습니다.`);
    if (out.weekly15) out.warnings.push('주 15시간 이상이라 주휴수당·연차·퇴직금이 생깁니다.');
  }
  if (typeId === 'studyHall') {
    const rows = v.schedule || [];
    const hours = rows.map(scheduleHours);
    out.weeklyHours = hours.reduce((s, h) => s + h, 0);
    out.weekly15 = out.weeklyHours >= 15;
    // 요일마다 근무시간이 같을 때만 '1일 N시간 기준 금액'을 적음
    if (hours.length && hours[0] > 0 && hours.every((h) => h === hours[0]) && v.hourlyWage) {
      out.dailyHoursText = hoursLabel(hours[0]);
      out.dailyPay = Math.round(hours[0] * v.hourlyWage);
    }
    // 계약기간이 해를 넘기면 두 해 중 높은 최저임금으로 검사
    const y1 = Number(String(v.startDate || '').slice(0, 4)), y2 = Number(String(v.endDate || '').slice(0, 4)) || y1;
    const years = Object.keys(MIN_WAGE).map(Number).filter((y) => y >= y1 && y <= y2);
    const year = years.length ? Math.max(...years) : Math.max(...Object.keys(MIN_WAGE).map(Number));
    out.warnings = [];
    if ((v.hourlyWage || 0) < MIN_WAGE[year]) out.warnings.push(`시급이 ${year}년 최저임금 ${MIN_WAGE[year].toLocaleString()}원보다 적습니다.`);
    if (out.weekly15) out.warnings.push(`주 ${hoursLabel(out.weeklyHours)}이라 개근한 주마다 주휴수당 ${Math.floor(Math.min(out.weeklyHours, 40) / 40 * 8 * (v.hourlyWage || 0)).toLocaleString()}원이 따로 생깁니다. 주 15시간 미만이면 생기지 않습니다.`);
    if (rows.some((r) => scheduleHours(r) >= 4 && !(r.breakStart && r.breakEnd))) out.warnings.push('하루 4시간 이상 일하는 날은 휴게시간 30분 이상을 넣어 주세요.');
  }
  if (typeId === 'consignment' || typeId === 'consignmentFixed') out.warnings = [];
  if (typeId === 'consignmentFixed' && /^\d{4}-\d{2}-\d{2}$/.test(v.fixedUntil || '')) {
    // 비율제 전환일 = 고정 위탁료 마지막 날의 다음 날
    const [y, m, d] = v.fixedUntil.split('-').map(Number);
    out.switchDate = new Date(Date.UTC(y, m - 1, d + 1)).toISOString().slice(0, 10);
    // 계약 종료일이 고정 위탁료 마지막 날 뒤일 때만 비율제 기간이 있음 (종료일이 비어 있으면 있다고 봄)
    out.hasRatioPeriod = !v.endDate || String(v.endDate) > v.fixedUntil;
    out.renewRatio = !!v.autoRenew && out.hasRatioPeriod;
    out.renewSame = !!v.autoRenew && !out.hasRatioPeriod;
  }
  return out;
}

// ---------- 렌더링 ----------
const CIRCLED = '①②③④⑤⑥⑦⑧⑨⑩⑪⑫⑬⑭⑮';

function fmt(field, val) {
  if (val === undefined || val === null || val === '') return null;
  if (field?.type === 'money') return `${Number(val).toLocaleString('ko-KR')}원`;
  if (field?.type === 'date') {
    const d = new Date(val);
    return `${d.getFullYear()}년 ${d.getMonth() + 1}월 ${d.getDate()}일`;
  }
  return String(val);
}

function test(expr, ctx) {
  if (!expr) return true;
  if (expr.startsWith('!')) return !ctx[expr.slice(1)];
  if (expr.includes('==')) { const [k, val] = expr.split('=='); return String(ctx[k]) === val; }
  return !!ctx[expr];
}

const DERIVED_FIELDS = {
  monthlyTotal: { type: 'money', label: '월 임금 합계' },
  switchDate: { type: 'date', label: '비율제 전환일' },
  dailyPay: { type: 'money', label: '1일 임금' },
};

// blank: 값이 없을 때 넣을 글자 (검토 문서용 '[항목명]', 사이트에서는 null 이면 저장 차단)
export function renderContract(typeId, values, { blank } = {}) {
  const tpl = CONTRACT_TEMPLATES[typeId];
  const fields = Object.fromEntries(fieldsFor(typeId).map((f) => [f.key, f]));
  // 학원 주소·근무장소는 입력받지 않고 COMPANY.address 로 고정 (⑥은 tpl.company의 사업장 정보)
  const co = { name: COMPANY.name, address: COMPANY.address, workplace: COMPANY.address, lines: [], ...tpl.company };
  const ctx = { ...values, companyAddress: co.address, workplace: co.workplace, ...derive(typeId, values) };
  const fill = (s) => s.replace(/\{\{(\w+)\}\}/g, (_, k) => {
    const f = fields[k] || DERIVED_FIELDS[k];
    const out = fmt(f, ctx[k]);
    return out ?? (blank ? blank(f?.label || k) : '');
  });
  const hoursOf = (h) => (tpl.hoursInMinutes ? hoursLabel(h) : `${h}시간`);
  const items = (list) => list.filter((it) => typeof it === 'string' || test(it.showIf, ctx))
    .map((it) => fill(typeof it === 'string' ? it : it.t));
  const articles = tpl.articles.filter((a) => test(a.showIf, ctx)).map((a, i) => {
    const blocks = [];
    let n = 0; // 항 번호는 한 조 안에서 표를 사이에 두고도 이어집니다
    const pushItems = (list) => { const its = items(list); blocks.push({ items: its, start: n + 1 }); n += its.length; };
    if (a.p) blocks.push({ p: fill(a.p) });
    if (a.items) pushItems(a.items);
    for (const b of a.blocks || []) {
      if (b.p) blocks.push({ p: fill(b.p) });
      if (b.items) pushItems(b.items);
      if (b.table) blocks.push({ table: { head: b.table.head, rows: b.table.rows.map((r) => r.map(fill)) } });
      if (b.scheduleTable) blocks.push({ table: {
        head: ['요일', '근로시간', '휴게시간', '1일 근로시간'],
        rows: [
          ...(ctx.schedule?.length ? ctx.schedule : [{ day: blank ? blank('요일') : '' }]).map((r) => [
            r.day, r.start ? `${r.start} ~ ${r.end}` : (blank ? blank('시작 ~ 끝') : ''),
            r.breakStart ? `${r.breakStart} ~ ${r.breakEnd}` : (r.start ? '없음' : (blank ? blank('휴게') : '')), r.start ? hoursOf(scheduleHours(r)) : '',
          ]),
          ['합계', '', '', ctx.schedule?.length ? `주 ${hoursOf(ctx.weeklyHours)}` : (blank ? blank('주 근로시간') : '')],
        ] } });
    }
    // confirm: 조항 바로 아래에 '위 내용을 확인하였음' + 근로자 별도 서명 칸 (CCTV 동의 서명)
    return { title: `제${i + 1}조 (${a.title})`, blocks, ...(a.confirm ? { confirm: { lines: ['위 내용을 확인하였음.', `${fill('{{contractDate}}')}    확인자 성명 ${fill('{{empName}}')}`] } } : {}) };
  });
  const companyLabel = tpl.companyLabel || '회사';
  const preamble = `${co.name}(이하 "${companyLabel}")와 ${fill('{{empName}}') || ''}(이하 "${tpl.partyLabel}")는 다음과 같이 ${tpl.title.replace('서', '')}을 체결한다.`;
  return {
    title: tpl.title, subtitle: tpl.subtitle, preamble, intro: tpl.intro ? fill(tpl.intro) : null, articles,
    date: fill('{{contractDate}}'),
    signers: [
      { role: companyLabel, lines: [co.name, `${COMPANY.ceoTitle} ${COMPANY.ceoName}`, ...co.lines, `${tpl.company ? '본점 주소' : '주소'} ${fill('{{companyAddress}}')}`] },
      { role: tpl.partyLabel, lines: [`성명 ${fill('{{empName}}')}`, ctx.empRrn ? `주민등록번호 ${ctx.empRrn}` : `생년월일 ${fill('{{empBirth}}')}`, `주소 ${fill('{{empAddress}}')}`, `연락처 ${fill('{{empPhone}}')}`,
        ...(tpl.bankLine ? [`급여계좌 ${fill('{{bank}}')} ${fill('{{account}}')} (예금주 ${fill('{{empName}}')})`] : [])] },
    ],
    warnings: ctx.warnings || [],
  };
}

export function toMarkdown(doc, { headingLevel = 2 } = {}) {
  const H = '#'.repeat(headingLevel);
  const out = [`${H} ${doc.title} (${doc.subtitle})`, '', doc.preamble];
  if (doc.intro) out.push('', doc.intro);
  for (const a of doc.articles) {
    out.push('', `**${a.title}**`);
    for (const b of a.blocks) {
      if (b.p) out.push('', b.p);
      if (b.items) {
        const total = a.blocks.reduce((s, x) => s + (x.items ? x.items.length : 0), 0);
        if (total === 1) out.push('', b.items[0]);
        else out.push('', ...b.items.map((t, i) => `${CIRCLED[b.start - 1 + i]} ${t}`).join('\n\n').split('\n'));
      }
      if (b.table) out.push('', `| ${b.table.head.join(' | ')} |`, `| ${b.table.head.map(() => '---').join(' | ')} |`, ...b.table.rows.map((r) => `| ${r.join(' | ')} |`));
    }
  }
  out.push('', doc.date, '', '| 구분 | 내용 |', '| --- | --- |',
    ...doc.signers.map((s) => `| ${s.role} | ${s.lines.join(' · ')} (서명) |`));
  return out.join('\n');
}
