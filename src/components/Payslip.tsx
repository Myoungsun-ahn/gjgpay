import type { Slip } from '@/lib/types';

const W = (n: number) => n.toLocaleString('ko-KR');
const md = (d: string) => { const [, m, day] = d.split('-'); return `${Number(m)}월 ${Number(day)}일`; };

export default function Payslip({ slip, period, payDate, rrn }: { slip: Slip; period: string; payDate: string; rrn?: string | null }) {
  const [y, m] = period.split('-');
  return (
    <div className="slip">
      <div className="hero">
        <div className="row"><img src="/logo-white.png" alt="규장각" /><span className="pchip">{y}.{m}</span></div>
        <p>{slip.name} 선생님, 이번 달 받으실 금액</p>
        <h2>{W(slip.net)}<small>원</small></h2>
        <p className="d">{md(payDate)} 입금 · {slip.type === '근로' ? '급여' : '사업소득 (3.3%)'}</p>
        {rrn && <p className="d">주민등록번호 {rrn}</p>}
      </div>
      <div className="box">
        <h3>받은 금액 <b>{W(slip.gross)}</b></h3>
        <ul>{slip.pay.map((p, i) => <li key={i}><span>{p.label}{p.note && <em>{p.note}</em>}</span><b>{W(p.amount)}</b></li>)}</ul>
      </div>
      <div className="box">
        <h3>빠진 금액 <b className="m">-{W(slip.dedTotal)}</b></h3>
        <ul>{slip.ded.map((p, i) => <li key={i}><span>{p.label}</span><b>{W(p.amount)}</b></li>)}</ul>
      </div>
      <p className="f">한 달간 고생 많으셨습니다 🙂</p>
    </div>
  );
}
