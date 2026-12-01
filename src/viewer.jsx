/* 차트 렌더러 — 앱 화면과 내보낸 대시보드 HTML이 함께 쓰는 코드.
 * 이 블록의 텍스트가 내보내기 파일에 그대로 복사되므로 원본 데이터에 의존하면 안 됨.
 * 디자인: 아이디어보드 '학사(대학원) · 연구' 메뉴(논문실적현황·BK21성과·심화분석) 스타일. */
(function () {
  const { PieChart, Pie, Cell, BarChart, Bar, LineChart, Line, AreaChart, Area, ComposedChart,
          ScatterChart, Scatter, ZAxis, XAxis, YAxis, CartesianGrid, ReferenceLine,
          Treemap, FunnelChart, Funnel, RadarChart, Radar, PolarGrid, PolarAngleAxis, PolarRadiusAxis,
          RadialBarChart, RadialBar,
          Tooltip, Legend, ResponsiveContainer, LabelList } = Recharts;

  // 범주 색: 채도를 한 단계 낮춘 8색(색약 구분 검증 통과 순서) + 9번째부터는 더 옅은 보조색.
  // 색은 순위가 아니라 항목 순서대로 고정 배정.
  const PALETTE = ["#2f5f9e", "#e0853a", "#2a9d8f", "#c99a2e", "#c95d87", "#4f8f3a", "#7262c2", "#d24d4b",
                   "#7a9cc6", "#b98a64", "#79b8ae", "#a39ab8", "#9fb27f", "#c7a0b4"];
  // 한 가지 값만 보여주는 차트(막대·선·영역 등)는 한 색 계열로 — 알록달록하지 않게
  const MAIN = "#2f5f9e";
  // 순서형 농도(진한 남색 → 옅은 하늘색): 깔때기·원형 막대·트리맵
  function seqColor(i, n) {
    const a = [30, 58, 110], b = [168, 192, 226];
    const t = n <= 1 ? 0 : i / (n - 1);
    const c = a.map((x, k) => Math.round(x + (b[k] - x) * t));
    return `rgb(${c[0]},${c[1]},${c[2]})`;
  }
  const NAVY = "#1e3a8a";
  const LINE2 = "#e11d48"; // 복합차트 보조 선
  const OTHER_COLOR = "#b6bfcc";
  const fmt = (v) => (v === null || v === undefined ? "-" : typeof v === "number" ? v.toLocaleString(undefined, { maximumFractionDigits: 2 }) : v);
  // 축 눈금: 큰 수는 만·억 단위로 줄여 잘리지 않게 (툴팁·라벨은 전체 숫자)
  const axisFmt = (v) => {
    if (typeof v !== "number") return v;
    const a = Math.abs(v);
    const trim = (x) => String(Math.round(x * 10) / 10);
    if (a >= 1e8) return trim(v / 1e8) + "억";
    if (a >= 1e4) return trim(v / 1e4) + "만";
    return fmt(v);
  };
  const pct = (v, t) => (t ? ((v / t) * 100).toFixed(1) : "0.0");
  const isOther = (n) => /^기타\(\d+개\)$/.test(n);
  const colorAt = (name, i) => (isOther(name) ? OTHER_COLOR : PALETTE[i % PALETTE.length]);
  const AX = { fontSize: 11, fill: "#64748b" };
  const LBL = { fontSize: 10, fill: "#64748b" };

  const TYPE_LABELS = {
    bar: "세로 막대", hbar: "가로 막대", donut: "도넛", pie: "파이", line: "선", area: "연도 추이(영역)",
    pareto: "파레토(막대+누적%)", treemap: "트리맵", funnel: "깔때기", radial: "원형 막대", radar: "레이더(방사형)",
    combo: "복합(막대+선)", scatter: "산점도",
    grouped: "묶은 막대(나란히)", bar100: "100% 누적 막대", hbar100: "100% 누적 가로 막대", heatmap: "히트맵",
    table: "표",
  };
  // 차트 종류 선택 상자: 비슷한 모양끼리 묶어서 표시
  const TYPE_GROUPS = [
    ["막대형", ["bar", "hbar", "grouped", "bar100", "hbar100", "pareto"]],
    ["원형 · 비율", ["donut", "pie", "radial", "treemap"]],
    ["선 · 추이", ["line", "area", "combo"]],
    ["분포 · 관계", ["scatter", "heatmap", "radar", "funnel"]],
    ["표", ["table"]],
  ];
  // 묶어 보기가 있을 때 '세로 막대'는 누적 막대가 되므로 이름을 바꿔 보여 줌
  function typeLabel(t, stack) {
    if (stack && t === "bar") return "누적 세로 막대";
    if (stack && t === "hbar") return "누적 가로 막대";
    if (stack && t === "area") return "누적 영역";
    return TYPE_LABELS[t];
  }
  function TypeOptions({ types, stack }) {
    return TYPE_GROUPS.map(([g, list]) => {
      const ok = list.filter((t) => types.includes(t));
      if (!ok.length) return null;
      return <optgroup key={g} label={"── " + g + " ──"}>{ok.map((t) => <option key={t} value={t}>{typeLabel(t, stack)}</option>)}</optgroup>;
    });
  }
  // '묶어 보기' 열이 있어야만 그려지는 종류 / 묶어 보기를 쓰지 않는 종류 (앱 편집기에서 사용)
  const GROUP_TYPES = ["grouped", "bar100", "hbar100", "heatmap"];
  const NO_GROUP_TYPES = ["donut", "pie", "pareto", "treemap", "funnel", "radial", "combo", "scatter"];
  const MEASURE_LABELS = { count: "건수", sum: "합계", avg: "평균", median: "중앙값", max: "최대", min: "최소" };
  // 더해서 총계·비율을 낼 수 있는 값인지 (건수·합계만). 평균·중앙값·최대·최소는 쌓거나 %로 나누지 않음
  const additive = (res) => !res || (!res.multi && (res.measure === "count" || res.measure === "sum" || !res.measure));
  const MEASURE2_LABELS = { share: "비율(%)", avg: "평균", sum: "합계" };

  // 결과 모양에 따라 고를 수 있는 차트 종류
  // 여러 값 함께 보기에서 쓸 수 있는 종류 (서로 더할 수 없는 값이라 누적·100%·비율 차트는 제외)
  const MULTI_TYPES = ["bar", "hbar", "line", "radar", "table"];
  function availableTypes(res) {
    if (!res) return Object.keys(TYPE_LABELS);
    if (res.multi) return MULTI_TYPES;
    if (res.kind === "stack") return ["bar", "hbar", "grouped", "bar100", "hbar100", "line", "area", "radar", "heatmap", "table"];
    const t = ["bar", "hbar", "donut", "pie", "line", "area"];
    if (additive(res)) t.push("pareto");
    t.push("treemap", "funnel", "radial", "radar");
    if (res.measure2) t.push("combo");
    if (res.points) t.push("scatter");
    t.push("table");
    return t;
  }

  function measureText(res) {
    if (res && res.multi) return `${res.valueCol} ${res.multi.map((m) => MEASURE_LABELS[m]).join("·")}`;
    if (!res || res.measure === "count") return "건수";
    return `${res.valueCol} ${MEASURE_LABELS[res.measure]}`;
  }
  function measure2Text(res) {
    if (!res || !res.measure2) return "";
    return res.measure2 === "share" ? "비율(%)" : `${res.valueCol2} ${MEASURE2_LABELS[res.measure2]}`;
  }
  const unitOf = (res) => (res && !res.multi && res.measure === "count" ? "건" : "");

  // 카드 부제
  function describe(res, type) {
    if (!res) return "";
    const base = measureText(res) + (additive(res) ? ` · 총 ${fmt(res.measure === "count" ? res.rowCount : sumOf(res))}${unitOf(res)}` : "")
      + (res.hidden ? ` · ${res.hidden}칸은 숫자 값이 3건 미만이라 숨김` : "");
    if (type === "combo" && res.measure2) return `막대=${measureText(res)}(왼쪽 축) · 선=${measure2Text(res)}(오른쪽 축)`;
    if (type === "scatter" && res.points) {
      return `분류별 평균 · 가로=${res.sx} · 세로=${res.sy} · 점 크기=건수` +
        (res.suppressed ? ` · ${res.suppressed}개 항목은 건수가 적어 숨김` : "");
    }
    if (type === "heatmap" && res.kind === "stack") return `${base} · 색이 진할수록 큼`;
    if ((type === "bar100" || type === "hbar100") && res.kind === "stack") return `${measureText(res)} · 항목마다 100% 기준 구성비`;
    if (type === "pareto") return `${base} · 선=누적 비율(오른쪽 축) · 점선=80%`;
    if (type === "treemap") return `${base} · 넓이가 클수록 큼`;
    return base;
  }
  function sumOf(res) {
    if (res.kind === "stack") return res.rows.reduce((s, r) => s + (r.__total || 0), 0);
    return res.items.reduce((s, x) => s + x.value, 0);
  }

  // ── 공통 부품 (ovo Card / H, bk Kpi / SecTitle) ──
  const Card = ({ children, className = "", as = "div" }) => React.createElement(as, {
    className: "bg-white rounded-lg border border-slate-200/80 shadow-[0_1px_2px_rgba(16,24,40,0.04),0_12px_32px_-16px_rgba(16,24,40,0.15)] hover:border-indigo-300 transition-colors duration-150 " + className,
  }, children);

  const H = ({ children, sub, right }) => (
    <div className="mb-4 flex items-start gap-2.5">
      <span className="mt-1 h-4 w-1 shrink-0 rounded-full" style={{ background: NAVY }}></span>
      <div className="text-left flex-1 min-w-0">
        <h2 className="text-base font-bold tracking-tight text-slate-800">{children}</h2>
        {sub && <p className="text-[13px] text-slate-500 mt-0.5">{sub}</p>}
      </div>
      {right && <div className="flex gap-1 shrink-0 items-center">{right}</div>}
    </div>
  );

  const SecTitle = ({ children, sub }) => (
    <div className="flex items-center gap-2 mb-3 text-left">
      <span className="h-5 w-1.5 rounded-full" style={{ background: NAVY }}></span>
      <h3 className="text-lg font-bold text-slate-800">{children}</h3>
      {sub && <span className="text-xs text-slate-400">· {sub}</span>}
    </div>
  );

  const Ico = ({ children, size = 20 }) => (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">{children}</svg>
  );
  const ICONS = [
    <React.Fragment><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" /><path d="M14 2v6h6" /></React.Fragment>,
    <React.Fragment><path d="M3 3v18h18" /><rect x="7" y="10" width="3" height="7" /><rect x="12" y="6" width="3" height="11" /><rect x="17" y="13" width="3" height="4" /></React.Fragment>,
    <React.Fragment><circle cx="12" cy="8" r="6" /><path d="M15.5 13.5 17 22l-5-3-5 3 1.5-8.5" /></React.Fragment>,
    <React.Fragment><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" /><path d="m9 11 3 3L22 4" /></React.Fragment>,
  ];
  const TONES = ["bg-indigo-100 text-indigo-700", "bg-blue-100 text-blue-700", "bg-emerald-100 text-emerald-700", "bg-amber-100 text-amber-700"];

  function KpiStrip({ kpis }) {
    return (
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {kpis.map((k, i) => (
          <Card key={i} className="p-4 ring-1 ring-indigo-100 bg-gradient-to-b from-indigo-50/50 to-white">
            <div className={"inline-flex p-2.5 rounded-xl mb-2.5 " + TONES[i % TONES.length]}><Ico>{ICONS[i % ICONS.length]}</Ico></div>
            <div className="text-2xl font-extrabold tabular-nums text-slate-900">{fmt(k.value)}</div>
            <div className="text-xs text-slate-500 mt-0.5">{k.label}</div>
            {k.sub && <div className="text-[11px] text-slate-400 mt-1">{k.sub}</div>}
          </Card>
        ))}
      </div>
    );
  }

  // ── 툴팁 (bk YearTip: 흰 박스 · "총 N건 · 항목별 n건(%)") ──
  const TIP_STYLE = { background: "#fff", border: "1px solid #e2e8f0", borderRadius: 8, boxShadow: "0 2px 12px rgba(0,0,0,.12)", padding: "9px 12px", fontSize: 12 };

  function makeTip(res, total) {
    const unit = unitOf(res);
    const showPct = additive(res);
    return function Tip({ active, payload, label }) {
      if (!active || !payload || !payload.length) return null;
      if (res.kind === "stack") {
        const tot = payload.reduce((a, p) => a + (Number(p.value) || 0), 0);
        return (
          <div style={TIP_STYLE}>
            <div style={{ fontWeight: 700, marginBottom: 4 }}>{label}{showPct ? ` · 총 ${fmt(tot)}${unit}` : ""}</div>
            {payload.map((p, i) => (
              <div key={i} style={{ color: p.color || p.stroke || p.fill }}>{p.name}: {fmt(p.value)}{unit}{showPct && tot ? ` (${pct(p.value, tot)}%)` : ""}</div>
            ))}
          </div>
        );
      }
      const d = payload[0].payload || {};
      const name = d.name !== undefined ? d.name : label;
      return (
        <div style={TIP_STYLE}>
          <div style={{ fontWeight: 700, marginBottom: 4 }}>{name}</div>
          <div style={{ color: "#334155" }}>{measureText(res)}: {fmt(d.value)}{unit}{showPct && total ? ` (${pct(d.value, total)}%)` : ""}</div>
          {res.measure !== "count" && <div style={{ color: "#94a3b8" }}>건수: {fmt(d.count)}건</div>}
          {res.measure2 && d.value2 !== undefined && <div style={{ color: LINE2 }}>{measure2Text(res)}: {fmt(d.value2)}{res.measure2 === "share" ? "%" : ""}</div>}
        </div>
      );
    };
  }

  function ScatterTip({ active, payload, res }) {
    if (!active || !payload || !payload.length) return null;
    const d = payload[0].payload;
    return (
      <div style={TIP_STYLE}>
        <div style={{ fontWeight: 700, marginBottom: 4 }}>{d.name}</div>
        <div>{res.sx} 평균: {fmt(d.x)}</div>
        <div>{res.sy} 평균: {fmt(d.y)}</div>
        <div style={{ color: "#94a3b8" }}>건수: {fmt(d.count)}건</div>
      </div>
    );
  }

  // ── 표 (ovo Tbl: 구분 / 건수 / 비율, sticky 헤더) ──
  function DataTable({ res }) {
    const th = "p-2 font-semibold text-slate-600";
    if (res.kind === "stack") {
      return (
        <div className="overflow-auto max-h-72 border border-slate-100 rounded-lg">
          <table className="w-full text-xs">
            <thead className="bg-slate-50 sticky top-0"><tr>
              <th className={"text-left " + th}>구분</th>
              {res.cats.map((c) => <th key={c} className={"text-right whitespace-nowrap " + th}>{c}</th>)}
              {!res.multi && <th className={"text-right " + th}>계</th>}
            </tr></thead>
            <tbody>{res.rows.map((r) => (
              <tr key={r.name} className="border-t border-slate-50 hover:bg-indigo-50/40">
                <td className="p-2 text-slate-700">{r.name}</td>
                {res.cats.map((c) => <td key={c} className="text-right p-2 tabular-nums">{fmt(r[c])}</td>)}
                {!res.multi && <td className="text-right p-2 tabular-nums font-semibold text-slate-800">{fmt(r.__total)}</td>}
              </tr>))}
            </tbody>
          </table>
        </div>
      );
    }
    const total = res.items.reduce((s, x) => s + x.value, 0);
    const showPct = additive(res);
    return (
      <div className="overflow-auto max-h-72 border border-slate-100 rounded-lg">
        <table className="w-full text-xs">
          <thead className="bg-slate-50 sticky top-0"><tr>
            <th className={"text-left " + th}>구분</th><th className={"text-right " + th}>{measureText(res)}</th>
            {showPct && <th className={"text-right " + th}>비율</th>}
            {res.measure !== "count" && <th className={"text-right " + th}>건수</th>}
            {res.measure2 && <th className={"text-right " + th}>{measure2Text(res)}</th>}
          </tr></thead>
          <tbody>{res.items.map((r) => (
            <tr key={r.name} className="border-t border-slate-50 hover:bg-indigo-50/40">
              <td className="p-2 text-slate-700">{r.name}</td>
              <td className="text-right p-2 tabular-nums">{fmt(r.value)}</td>
              {showPct && <td className="text-right p-2 tabular-nums text-slate-400">{pct(r.value, total)}%</td>}
              {res.measure !== "count" && <td className="text-right p-2 tabular-nums text-slate-400">{fmt(r.count)}</td>}
              {res.measure2 && <td className="text-right p-2 tabular-nums text-rose-600">{fmt(r.value2)}</td>}
            </tr>))}
          </tbody>
        </table>
      </div>
    );
  }

  // ── 히트맵 (rt 변동률 화면: 셀 색 농도) ──
  function heatColor(t) {
    // #eef2ff → #1e3a8a 선형 보간
    const a = [238, 242, 255], b = [30, 58, 138];
    const c = a.map((x, i) => Math.round(x + (b[i] - x) * Math.max(0, Math.min(1, t))));
    return `rgb(${c[0]},${c[1]},${c[2]})`;
  }
  function Heatmap({ res }) {
    if (res.kind !== "stack") {
      return <div className="text-sm text-slate-500 p-6 text-center bg-slate-50 rounded-lg">히트맵은 '묶어 보기' 열을 고르면 그려집니다. (행 × 열 교차표)</div>;
    }
    let max = 0, min = Infinity;
    res.rows.forEach((r) => res.cats.forEach((c) => { if (r[c] > max) max = r[c]; if (r[c] && r[c] < min) min = r[c]; }));
    if (min === Infinity || min === max) min = 0;
    const unit = unitOf(res);
    return (
      <div className="overflow-auto max-h-[460px]">
        <table className="w-full text-xs border-separate" style={{ borderSpacing: 3 }}>
          <thead className="sticky top-0 bg-white z-10"><tr>
            <th className="p-1.5 text-left font-semibold text-slate-500"></th>
            {res.cats.map((c) => <th key={c} className="p-1.5 font-semibold text-slate-600 whitespace-nowrap min-w-[56px]">{c}</th>)}
            {!res.multi && <th className="p-1.5 font-semibold text-slate-600">계</th>}
          </tr></thead>
          <tbody>{res.rows.map((r) => (
            <tr key={r.name}>
              <td className="p-1.5 pr-3 text-slate-700 whitespace-nowrap text-right font-medium">{r.name}</td>
              {res.cats.map((c) => {
                const t = max > min ? (r[c] - min) / (max - min) : 1;
                return (
                  <td key={c} title={`${r.name} · ${c}: ${fmt(r[c])}${unit}`}
                    className="text-center tabular-nums rounded-md px-2 py-1.5"
                    style={{ background: r[c] ? heatColor(0.08 + t * 0.92) : "#f8fafc", color: t > 0.5 ? "#fff" : "#1e293b", fontWeight: t > 0.75 ? 700 : 500 }}>
                    {r[c] ? fmt(r[c]) : "·"}
                  </td>
                );
              })}
              {!res.multi && <td className="text-center tabular-nums font-semibold text-slate-700 bg-slate-50 rounded-md px-2">{fmt(r.__total)}</td>}
            </tr>))}
          </tbody>
        </table>
        <div className="flex items-center gap-2 mt-2 text-[11px] text-slate-400">
          <span>작음 ({fmt(min)}{unit})</span>
          <span className="inline-block h-2 w-32 rounded" style={{ background: `linear-gradient(90deg, ${heatColor(0.08)}, ${heatColor(1)})` }}></span>
          <span>큼 ({fmt(max)}{unit})</span>
        </div>
      </div>
    );
  }

  let gradSeq = 0;
  const useGradId = () => React.useMemo(() => "dmg" + (++gradSeq), []);
  const Unit = ({ res }) => (unitOf(res) === "건"
    ? <span style={{ position: "absolute", top: 0, right: 4, fontSize: 11, color: "#94a3b8", zIndex: 10 }}>(건)</span> : null);

  const Note = ({ children }) => <div className="text-sm text-slate-500 p-6 text-center bg-slate-50 rounded-lg">{children}</div>;
  const GROUP_NOTE = "이 차트는 옵션에서 '묶어 보기' 열을 고르면 그려집니다.";

  // ── 사용자 지정 색: colors = {항목이름: "#hex"}, pick(name) = 색 고르기 창 열기 (앱에서만) ──
  const PickCtx = React.createContext({ colors: {}, pick: null });
  const nameOf = (d) => (d && d.payload && d.payload.name !== undefined ? d.payload.name : d && d.name);
  const SPECIAL_NAMES = { __main: "기본 계열", __line: "선" };

  // 파이·도넛: 비율은 조각 바깥에 지시선과 함께 표시
  function PieBody({ res, data, total, donut, tipEl, legend }) {
    const { colors, pick } = React.useContext(PickCtx);
    const many = data.length > 8;
    const h = Math.max(340, 300 + Math.ceil(data.length / 4) * 16);
    const outer = 92, inner = donut ? 56 : 0;
    const R = Math.PI / 180;
    const label = ({ cx, cy, midAngle, outerRadius, percent, index }) => {
      if (percent < (many ? 0.025 : 0.01)) return null;
      const cos = Math.cos(-midAngle * R), sin = Math.sin(-midAngle * R);
      const x = cx + (outerRadius + 16) * cos, y = cy + (outerRadius + 16) * sin;
      return <text x={x + (cos >= 0 ? 3 : -3)} y={y} fill="#334155" fontSize={11} fontWeight={700}
        textAnchor={cos >= 0 ? "start" : "end"} dominantBaseline="central">{(percent * 100).toFixed(1) + "%"}</text>;
    };
    const labelLine = (p) => {
      if (p.percent < (many ? 0.025 : 0.01)) return null;
      return <path d={`M${p.points[0].x},${p.points[0].y}L${p.points[1].x},${p.points[1].y}`} stroke="#94a3b8" strokeWidth={1} fill="none" />;
    };
    return (
      <div style={{ position: "relative", height: h }}>
        <Unit res={res} />
        <ResponsiveContainer width="100%" height="100%">
          <PieChart margin={{ top: 10, right: 16, bottom: 6, left: 16 }}>
            <Pie data={data} dataKey="value" nameKey="name" cx="50%" cy="44%" outerRadius={outer} innerRadius={inner} paddingAngle={0}
              stroke="#fff" strokeWidth={2} label={label} labelLine={labelLine} isAnimationActive={false}
              onClick={pick ? (d) => pick(nameOf(d)) : undefined}>
              {data.map((d, i) => <Cell key={d.name} fill={colors[d.name] || colorAt(d.name, i)} />)}
            </Pie>
            {tipEl}{legend}
          </PieChart>
        </ResponsiveContainer>
        {donut && additive(res) && (
          <div style={{ position: "absolute", left: "50%", top: "44%", transform: "translate(-50%,-50%)", textAlign: "center", pointerEvents: "none" }}>
            <div style={{ fontSize: 11, color: "#94a3b8" }}>총계</div>
            <div style={{ fontSize: 18, fontWeight: 800, color: "#0f172a" }} className="tabular-nums">{fmt(total)}</div>
          </div>
        )}
      </div>
    );
  }

  // 트리맵 칸: 칸이 넉넉할 때만 이름·비율 표시
  function TreeCell(props) {
    const { x, y, width, height, index, name, value, depth, total, n, colors = {}, pick } = props;
    if (depth !== 1 || width <= 0 || height <= 0) return null;
    const fill = colors[name] || (isOther(name) ? OTHER_COLOR : seqColor(index, n));
    const light = isOther(name) || (n > 1 && index / (n - 1) > 0.55);
    const ink = light ? "#1e293b" : "#fff", ink2 = light ? "#475569" : "rgba(255,255,255,.85)";
    const big = width > 64 && height > 34;
    return (
      <g>
        <rect x={x} y={y} width={width} height={height} rx={4} fill={fill} stroke="#fff" strokeWidth={2}
          className={pick ? "dv-cell" : undefined} onClick={pick ? () => pick(name) : undefined} />
        {big && <text x={x + 8} y={y + 18} fill={ink} fontSize={12} fontWeight={700}>{String(name).length * 12 > width - 12 ? String(name).slice(0, Math.max(1, Math.floor((width - 16) / 12))) + "…" : name}</text>}
        {big && height > 50 && <text x={x + 8} y={y + 35} fill={ink2} fontSize={11}>{fmt(value)}{total ? ` · ${pct(value, total)}%` : ""}</text>}
      </g>
    );
  }

  function ParetoTip({ active, payload, res }) {
    if (!active || !payload || !payload.length) return null;
    const d = payload[0].payload;
    return (
      <div style={TIP_STYLE}>
        <div style={{ fontWeight: 700, marginBottom: 4 }}>{d.name}</div>
        <div style={{ color: "#334155" }}>{measureText(res)}: {fmt(d.value)}{unitOf(res)} ({d.share.toFixed(1)}%)</div>
        <div style={{ color: LINE2 }}>누적 비율: {d.cum.toFixed(1)}%</div>
      </div>
    );
  }

  function PctTip({ active, payload, label, res }) {
    if (!active || !payload || !payload.length) return null;
    const row = payload[0].payload, unit = unitOf(res);
    return (
      <div style={TIP_STYLE}>
        <div style={{ fontWeight: 700, marginBottom: 4 }}>{label} · 총 {fmt(row.__total)}{unit}</div>
        {payload.map((p, i) => (
          <div key={i} style={{ color: p.color || p.fill }}>{p.name}: {Number(p.value).toFixed(1)}% ({fmt(row.__raw[p.name])}{unit})</div>
        ))}
      </div>
    );
  }

  function ChartInner({ res, type }) {
    const gid = useGradId();
    const { colors, pick } = React.useContext(PickCtx);
    if (!res) return null;
    // 색: 사용자 지정 > 기본(fb 또는 팔레트)
    const col = (name, i, fb) => colors[name] || (fb !== undefined ? fb : colorAt(name, i));
    const onPick = (name) => (pick ? () => pick(name) : undefined);
    const onPickD = pick ? (d) => pick(nameOf(d)) : undefined;
    // 막대 그라데이션: 팔레트 색 + 사용자 지정 색 각각
    const customList = Object.keys(colors);
    const barDefs = (dir) => (
      <defs>{PALETTE.map((c, k) => <BarGrad key={"p" + k} id={gid + dir + k} color={c} dir={dir} />)}
        {customList.map((nm, k) => <BarGrad key={"c" + k} id={gid + dir + "c" + k} color={colors[nm]} dir={dir} />)}</defs>
    );
    const barFill = (name, i, dir) => (colors[name] ? `url(#${gid}${dir}c${customList.indexOf(name)})`
      : isOther(name) ? OTHER_COLOR : `url(#${gid}${dir}${i % PALETTE.length})`);
    if (type === "table") return <DataTable res={res} />;
    if (type === "heatmap") return <Heatmap res={res} />;
    const total = res.kind === "stack" ? 0 : res.items.reduce((s, x) => s + x.value, 0);
    const Tip = makeTip(res, total);
    const tipEl = <Tooltip content={<Tip />} cursor={{ fill: "rgba(99,102,241,0.06)" }} />;
    const legendClick = pick ? (e) => pick(type === "combo" ? (e.dataKey === "value2" ? "__line" : "__main") : e.value) : undefined;
    const legend = <Legend verticalAlign="bottom" iconType="circle" wrapperStyle={{ fontSize: 11 }} onClick={legendClick} formatter={(v) => <span style={{ color: "#475569" }}>{v}</span>} />;
    const rowsOf = res.kind === "stack" ? res.rows : res.items;
    const maxLen = rowsOf.reduce((m, r) => Math.max(m, String(r.name).length), 0);
    const tilt = (n) => n * Math.max(maxLen, 2) > 48; // 라벨이 겹칠 만큼 길고 많을 때만 기울임
    const xCat = (n) => ({ dataKey: "name", interval: 0, tick: { ...AX, fontSize: n > 8 ? 10 : 11 }, angle: tilt(n) ? -30 : 0, textAnchor: tilt(n) ? "end" : "middle", height: tilt(n) ? 70 : 30 });

    // ── 그룹(누적) 결과 ──
    if (res.kind === "stack") {
      const stacked = additive(res) && type !== "grouped";
      const data = res.rows;
      if (type === "bar100" || type === "hbar100") {
        const pdata = data.map((r) => {
          const sum = res.cats.reduce((s, c) => s + (Number(r[c]) || 0), 0);
          const o = { name: r.name, __total: sum, __raw: {} };
          res.cats.forEach((c) => { o.__raw[c] = r[c]; o[c] = sum ? Math.round((r[c] / sum) * 1000) / 10 : 0; });
          return o;
        });
        const horiz = type === "hbar100";
        const pctTip = <Tooltip content={<PctTip res={res} />} cursor={{ fill: "rgba(99,102,241,0.06)" }} />;
        const inLbl = { fontSize: 10, fill: "#fff", fontWeight: 700 };
        const lblFmt = (v) => (v >= 8 ? v.toFixed(0) + "%" : "");
        return (
          <div style={{ height: horiz ? Math.max(300, pdata.length * 34 + 70) : 360 }}><ResponsiveContainer width="100%" height="100%">
            <BarChart data={pdata} layout={horiz ? "vertical" : "horizontal"} margin={horiz ? { left: 10, right: 24, top: 4 } : { top: 12, right: 12, left: -6 }} barCategoryGap="22%">
              <CartesianGrid strokeDasharray="3 3" vertical={horiz} horizontal={!horiz} />
              {horiz
                ? [<XAxis key="x" type="number" domain={[0, 100]} ticks={[0, 25, 50, 75, 100]} allowDataOverflow tick={AX} unit="%" />, <YAxis key="y" type="category" dataKey="name" width={128} tick={AX} interval={0} />]
                : [<XAxis key="x" {...xCat(pdata.length)} />, <YAxis key="y" domain={[0, 100]} ticks={[0, 25, 50, 75, 100]} allowDataOverflow tick={AX} unit="%" />]}
              {pctTip}{legend}
              {res.cats.map((c, i) => (
                <Bar key={c} dataKey={c} stackId="p" fill={col(c, i)} stroke="#fff" strokeWidth={1} onClick={onPick(c)}>
                  <LabelList dataKey={c} position="center" style={inLbl} formatter={lblFmt} />
                </Bar>
              ))}
            </BarChart>
          </ResponsiveContainer></div>
        );
      }
      if (type === "radar") {
        return (
          <div style={{ height: 380 }}><ResponsiveContainer width="100%" height="100%">
            <RadarChart data={data} outerRadius="70%">
              <PolarGrid stroke="#e2e8f0" /><PolarAngleAxis dataKey="name" tick={AX} /><PolarRadiusAxis tick={{ ...AX, fontSize: 9 }} tickFormatter={axisFmt} angle={90} />
              {tipEl}{legend}
              {res.cats.map((c, i) => <Radar key={c} dataKey={c} name={c} stroke={col(c, i)} fill={col(c, i)} fillOpacity={0.12} strokeWidth={2} />)}
            </RadarChart>
          </ResponsiveContainer></div>
        );
      }
      if (type === "line") {
        return (
          <div style={{ position: "relative", height: 340 }}><Unit res={res} /><ResponsiveContainer width="100%" height="100%">
            <LineChart data={data} margin={{ top: 16, right: 16, left: 0 }}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} />
              <XAxis {...xCat(data.length)} /><YAxis tick={AX} tickFormatter={axisFmt} />{tipEl}{legend}
              {res.cats.map((c, i) => <Line key={c} dataKey={c} stroke={col(c, i)} strokeWidth={2.5} dot={{ r: 3 }} activeDot={{ r: 5, onClick: onPick(c) }} />)}
            </LineChart>
          </ResponsiveContainer></div>
        );
      }
      if (type === "area") {
        return (
          <div style={{ position: "relative", height: 340 }}><Unit res={res} /><ResponsiveContainer width="100%" height="100%">
            <AreaChart data={data} margin={{ top: 16, right: 16, left: 0 }}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} />
              <XAxis {...xCat(data.length)} /><YAxis tick={AX} tickFormatter={axisFmt} />{tipEl}{legend}
              {res.cats.map((c, i) => <Area key={c} type="monotone" dataKey={c} stackId={stacked ? "a" : undefined}
                stroke={col(c, i)} fill={col(c, i)} fillOpacity={0.55} strokeWidth={1.5} onClick={onPick(c)} />)}
            </AreaChart>
          </ResponsiveContainer></div>
        );
      }
      if (type === "hbar") {
        return (
          <div style={{ height: Math.max(300, data.length * 32 + 60) }}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data} layout="vertical" margin={{ left: 10, right: 30, top: 4 }}>
                <CartesianGrid strokeDasharray="3 3" horizontal={false} />
                <XAxis type="number" tick={AX} tickFormatter={axisFmt} />
                <YAxis type="category" dataKey="name" width={128} tick={AX} interval={0} />
                {tipEl}{legend}
                {res.cats.map((c, i) => <Bar key={c} dataKey={c} stackId={stacked ? "a" : undefined} fill={col(c, i)} stroke="#fff" strokeWidth={stacked ? 1 : 0} onClick={onPick(c)}
                  radius={stacked ? (i === res.cats.length - 1 ? [0, 4, 4, 0] : 0) : [0, 4, 4, 0]} />)}
              </BarChart>
            </ResponsiveContainer>
          </div>
        );
      }
      return (
        <div style={{ position: "relative", height: 360 }}><Unit res={res} /><ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 20, right: 12, left: -6 }} barCategoryGap="22%">
            <CartesianGrid strokeDasharray="3 3" vertical={false} />
            <XAxis {...xCat(data.length)} /><YAxis tick={AX} tickFormatter={axisFmt} />{tipEl}{legend}
            {res.cats.map((c, i) => <Bar key={c} dataKey={c} stackId={stacked ? "a" : undefined} fill={col(c, i)} stroke="#fff" strokeWidth={stacked ? 1 : 0} onClick={onPick(c)}
              radius={stacked ? (i === res.cats.length - 1 ? [4, 4, 0, 0] : 0) : [4, 4, 0, 0]} />)}
          </BarChart>
        </ResponsiveContainer></div>
      );
    }

    // ── 1차원 결과 ──
    const data = res.items;
    const labelPct = (v) => (!additive(res) || !total ? fmt(v) : `${fmt(v)} (${pct(v, total)}%)`);

    if (GROUP_TYPES.includes(type)) return <Note>{GROUP_NOTE}</Note>;
    if (type === "donut" || type === "pie") {
      return <PieBody res={res} data={data.filter((d) => d.value > 0)} total={total} donut={type === "donut"} tipEl={tipEl} legend={legend} />;
    }
    if (type === "pareto") {
      const sorted = data.filter((d) => d.value > 0).slice().sort((a, b) => (isOther(a.name) ? 1 : isOther(b.name) ? -1 : b.value - a.value));
      const tot = sorted.reduce((s, d) => s + d.value, 0);
      let run = 0;
      const pd = sorted.map((d) => { run += d.value; return { ...d, share: tot ? (d.value / tot) * 100 : 0, cum: tot ? Math.round((run / tot) * 1000) / 10 : 0 }; });
      return (
        <div style={{ height: 340 }}><ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={pd} margin={{ top: 20, right: 6, left: -6 }}>
            <CartesianGrid strokeDasharray="3 3" vertical={false} />
            <XAxis {...xCat(pd.length)} />
            <YAxis yAxisId="l" tick={AX} tickFormatter={axisFmt} />
            <YAxis yAxisId="r" orientation="right" domain={[0, 100]} tick={{ ...AX, fill: LINE2 }} unit="%" />
            <Tooltip content={<ParetoTip res={res} />} cursor={{ fill: "rgba(99,102,241,0.06)" }} />
            <ReferenceLine yAxisId="r" y={80} stroke={LINE2} strokeDasharray="4 4" strokeOpacity={0.6} />
            <Bar yAxisId="l" dataKey="value" name={measureText(res)} radius={[4, 4, 0, 0]} maxBarSize={56} onClick={onPickD}>
              {pd.map((d, i) => <Cell key={d.name} fill={col(d.name, i, isOther(d.name) ? OTHER_COLOR : i < 3 ? MAIN : "#8fa9cf")} />)}
            </Bar>
            <Line yAxisId="r" dataKey="cum" name="누적 비율" stroke={col("__line", 0, LINE2)} strokeWidth={2.5} dot={{ r: 3, fill: col("__line", 0, LINE2) }} activeDot={{ r: 5, onClick: onPick("__line") }}>
              <LabelList dataKey="cum" position="top" style={{ ...LBL, fill: col("__line", 0, LINE2) }} formatter={(v) => v + "%"} />
            </Line>
          </ComposedChart>
        </ResponsiveContainer></div>
      );
    }
    if (type === "treemap") {
      const td = data.filter((d) => d.value > 0);
      const tt = td.reduce((s, d) => s + d.value, 0);
      return (
        <div style={{ height: 360 }}><ResponsiveContainer width="100%" height="100%">
          <Treemap data={td} dataKey="value" nameKey="name" isAnimationActive={false} content={<TreeCell total={additive(res) ? tt : 0} n={td.length} colors={colors} pick={pick} />}>
            {tipEl}
          </Treemap>
        </ResponsiveContainer></div>
      );
    }
    if (type === "funnel") {
      const fd0 = data.filter((d) => d.value > 0);
      const fd = fd0.map((d, i) => ({ ...d, fill: col(d.name, i, isOther(d.name) ? OTHER_COLOR : seqColor(i, fd0.length)) }));
      return (
        <div style={{ height: Math.max(300, fd.length * 38 + 40) }}><ResponsiveContainer width="100%" height="100%">
          <FunnelChart margin={{ top: 8, right: 150, left: 20, bottom: 8 }}>
            {tipEl}
            <Funnel data={fd} dataKey="value" nameKey="name" isAnimationActive={false} stroke="#fff" onClick={onPickD}>
              <LabelList position="right" dataKey="name" fill="#334155" stroke="none" style={{ fontSize: 12, fontWeight: 600 }} />
              <LabelList position="center" dataKey="value" fill="#fff" stroke="none" style={{ fontSize: 11, fontWeight: 700, paintOrder: "stroke", stroke: "rgba(15,23,42,.35)", strokeWidth: 2 }} formatter={labelPct} />
            </Funnel>
          </FunnelChart>
        </ResponsiveContainer></div>
      );
    }
    if (type === "radial") {
      const rd0 = data.filter((d) => d.value > 0);
      const rd = rd0.map((d, i) => ({ ...d, fill: col(d.name, i, isOther(d.name) ? OTHER_COLOR : seqColor(i, rd0.length)) })).reverse();
      return (
        <div style={{ height: 360 }}><ResponsiveContainer width="100%" height="100%">
          <RadialBarChart data={rd} innerRadius="18%" outerRadius="95%" startAngle={90} endAngle={-270} barCategoryGap="12%">
            <RadialBar dataKey="value" background={{ fill: "#f1f5f9" }} cornerRadius={4} isAnimationActive={false} onClick={onPickD}>
              <LabelList dataKey="value" position="insideStart" fill="#fff" style={{ fontSize: 10, fontWeight: 700, paintOrder: "stroke", stroke: "rgba(15,23,42,.35)", strokeWidth: 2 }} formatter={fmt} />
            </RadialBar>
            {tipEl}
            <Legend layout="vertical" verticalAlign="middle" align="right" iconType="circle" wrapperStyle={{ fontSize: 11 }} onClick={legendClick}
              payload={rd.slice().reverse().map((d) => ({ value: d.name, type: "circle", color: d.fill }))} />
          </RadialBarChart>
        </ResponsiveContainer></div>
      );
    }
    if (type === "radar") {
      return (
        <div style={{ height: 360 }}><ResponsiveContainer width="100%" height="100%">
          <RadarChart data={data} outerRadius="70%" onClick={onPick("__main")}>
            <PolarGrid stroke="#e2e8f0" /><PolarAngleAxis dataKey="name" tick={AX} /><PolarRadiusAxis tick={{ ...AX, fontSize: 9 }} tickFormatter={axisFmt} angle={90} />
            {tipEl}
            <Radar dataKey="value" name={measureText(res)} stroke={col("__main", 0, PALETTE[0])} fill={col("__main", 0, PALETTE[0])} fillOpacity={0.2} strokeWidth={2} dot={{ r: 3 }} />
          </RadarChart>
        </ResponsiveContainer></div>
      );
    }
    if (type === "area") {
      return (
        <div style={{ position: "relative", height: 320 }}><Unit res={res} /><ResponsiveContainer width="100%" height="100%">
          <AreaChart data={data} margin={{ left: 0, right: 20, top: 26 }} onClick={onPick("__main")}>
            <defs><linearGradient id={gid} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={col("__main", 0, PALETTE[0])} stopOpacity={0.35} /><stop offset="100%" stopColor={col("__main", 0, PALETTE[0])} stopOpacity={0} />
            </linearGradient></defs>
            <CartesianGrid strokeDasharray="3 3" vertical={false} />
            <XAxis {...xCat(data.length)} padding={{ left: 24, right: 8 }} /><YAxis tick={AX} tickFormatter={axisFmt} />{tipEl}
            <Area type="monotone" dataKey="value" name={measureText(res)} stroke={col("__main", 0, PALETTE[0])} strokeWidth={2.5} fill={`url(#${gid})`}>
              <LabelList dataKey="value" position="top" style={LBL} formatter={fmt} />
            </Area>
          </AreaChart>
        </ResponsiveContainer></div>
      );
    }
    if (type === "line") {
      return (
        <div style={{ position: "relative", height: 320 }}><Unit res={res} /><ResponsiveContainer width="100%" height="100%">
          <LineChart data={data} margin={{ top: 24, right: 20, left: 0 }} onClick={onPick("__main")}>
            <CartesianGrid strokeDasharray="3 3" vertical={false} />
            <XAxis {...xCat(data.length)} /><YAxis tick={AX} tickFormatter={axisFmt} />{tipEl}
            <Line dataKey="value" name={measureText(res)} stroke={col("__main", 0, PALETTE[0])} strokeWidth={2.5} dot={{ r: 3, fill: col("__main", 0, PALETTE[0]) }}>
              <LabelList dataKey="value" position="top" style={LBL} formatter={fmt} />
            </Line>
          </LineChart>
        </ResponsiveContainer></div>
      );
    }
    if (type === "combo") {
      if (!res.measure2) return <div className="text-sm text-slate-500 p-6 text-center bg-slate-50 rounded-lg">옵션에서 '선으로 겹칠 값'을 고르면 복합 차트가 그려집니다.</div>;
      return (
        <div style={{ height: 340 }}><ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={data} margin={{ top: 20, right: 6, left: -6 }}>
            <CartesianGrid strokeDasharray="3 3" vertical={false} />
            <XAxis {...xCat(data.length)} />
            <YAxis yAxisId="l" tick={AX} tickFormatter={axisFmt} />
            <YAxis yAxisId="r" orientation="right" tick={{ ...AX, fill: LINE2 }} tickFormatter={axisFmt} unit={res.measure2 === "share" ? "%" : ""} />
            {tipEl}{legend}
            <Bar yAxisId="l" dataKey="value" name={measureText(res)} fill={col("__main", 0, "#b9cbe6")} radius={[4, 4, 0, 0]} onClick={onPick("__main")}>
              <LabelList dataKey="value" position="top" style={LBL} formatter={fmt} />
            </Bar>
            <Line yAxisId="r" dataKey="value2" name={measure2Text(res)} stroke={col("__line", 0, LINE2)} strokeWidth={2.5} dot={{ r: 3, fill: col("__line", 0, LINE2) }} activeDot={{ r: 5, onClick: onPick("__line") }} connectNulls />
          </ComposedChart>
        </ResponsiveContainer></div>
      );
    }
    if (type === "scatter") {
      if (!res.points) return <div className="text-sm text-slate-500 p-6 text-center bg-slate-50 rounded-lg">옵션에서 가로·세로 숫자 열을 고르면 산점도가 그려집니다.</div>;
      if (!res.points.length) return <div className="text-sm text-slate-500 p-6 text-center bg-slate-50 rounded-lg">그릴 점이 없습니다. (숫자 값이 없거나, 모든 항목이 3건 미만)</div>;
      const showNames = res.points.length <= 15;
      return (
        <div style={{ height: 360 }}><ResponsiveContainer width="100%" height="100%">
          <ScatterChart margin={{ left: 22, right: 24, top: 16, bottom: 18 }}>
            <CartesianGrid strokeDasharray="3 3" />
            <XAxis type="number" dataKey="x" name={res.sx} tick={AX} tickFormatter={axisFmt} domain={["auto", "auto"]}
              label={{ value: res.sx + " 평균", position: "insideBottom", offset: -10, fontSize: 12, fill: "#475569" }} />
            <YAxis type="number" dataKey="y" name={res.sy} tick={AX} tickFormatter={axisFmt} domain={["auto", "auto"]} width={72}
              label={{ value: res.sy + " 평균", angle: -90, position: "left", offset: 6, fontSize: 12, fill: "#475569", style: { textAnchor: "middle" } }} />
            <ZAxis type="number" dataKey="count" range={[80, 900]} />
            <Tooltip cursor={{ strokeDasharray: "3 3" }} content={<ScatterTip res={res} />} />
            <Scatter data={res.points} fillOpacity={0.75} onClick={onPickD}>
              {res.points.map((d, i) => <Cell key={d.name} fill={col(d.name, i)} />)}
              {showNames && <LabelList dataKey="name" position="top" style={{ fontSize: 10, fill: "#334155" }} />}
            </Scatter>
          </ScatterChart>
        </ResponsiveContainer></div>
      );
    }
    if (type === "hbar") {
      return (
        <div style={{ height: Math.max(260, data.length * 30) }}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data} layout="vertical" margin={{ left: 10, right: 78, top: 4, bottom: 4 }}>
              <CartesianGrid strokeDasharray="3 3" horizontal={false} />
              <XAxis type="number" tick={AX} tickFormatter={axisFmt} />
              <YAxis type="category" dataKey="name" width={128} tick={AX} interval={0} />
              {tipEl}
              {barDefs("h")}
              <Bar dataKey="value" radius={[0, 4, 4, 0]} maxBarSize={22} onClick={onPickD}>
                {data.map((d, i) => <Cell key={d.name} fill={barFill(d.name, i, "h")} />)}
                <LabelList dataKey="value" position="right" style={LBL} formatter={labelPct} />
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      );
    }
    return (
      <div style={{ position: "relative", height: 320 }}><Unit res={res} /><ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 22, right: 12, left: -6 }} barCategoryGap="22%">
          <CartesianGrid strokeDasharray="3 3" vertical={false} />
          <XAxis {...xCat(data.length)} /><YAxis tick={AX} tickFormatter={axisFmt} domain={[0, (m) => Math.ceil(m * 1.15)]} />{tipEl}
          {barDefs("v")}
          <Bar dataKey="value" radius={[4, 4, 0, 0]} maxBarSize={48} onClick={onPickD}>
            {data.map((d, i) => <Cell key={d.name} fill={barFill(d.name, i, "v")} />)}
            <LabelList dataKey="value" position="top" style={LBL} formatter={fmt} />
          </Bar>
        </BarChart>
      </ResponsiveContainer></div>
    );
  }

  // 막대 그라데이션 하나 (dir: v=세로 위가 진함, h=가로 끝이 진함)
  const BarGrad = ({ id, color, dir }) => (
    <linearGradient id={id} x1="0" y1="0" x2={dir === "h" ? "1" : "0"} y2={dir === "h" ? "0" : "1"}>
      <stop offset="0%" stopColor={color} stopOpacity={dir === "h" ? 0.72 : 1} /><stop offset="100%" stopColor={color} stopOpacity={dir === "h" ? 1 : 0.72} />
    </linearGradient>
  );

  const PICK_SWATCHES = PALETTE.concat(["#1e3a8a", "#0f766e", "#334155", "#94a3b8"]);
  const PICK_CSS = ".dv-pickable .recharts-bar-rectangle,.dv-pickable .recharts-pie-sector,.dv-pickable .recharts-legend-item,"
    + ".dv-pickable .recharts-funnel-trapezoid,.dv-pickable .recharts-radial-bar-sector,.dv-pickable .recharts-scatter-symbol,"
    + ".dv-pickable .recharts-area-area,.dv-pickable .recharts-active-dot,.dv-pickable .dv-cell{cursor:pointer}"
    + ".dv-pickable .recharts-bar-rectangle:hover,.dv-pickable .recharts-pie-sector:hover,.dv-pickable .dv-cell:hover{filter:brightness(1.08)}";

  // 차트 본문. onPick(name, color|null) 을 넘기면 막대·조각·범례 클릭으로 색을 바꿀 수 있음 (앱 화면)
  function ChartBody({ res, type, colors, onPick }) {
    const box = React.useRef(null), pop = React.useRef(null), pos = React.useRef({ x: 0, y: 0 });
    const [sel, setSel] = React.useState(null);
    const cs = colors || {};
    React.useEffect(() => {
      if (!sel) return;
      const close = (e) => { if (pop.current && !pop.current.contains(e.target)) setSel(null); };
      const esc = (e) => { if (e.key === "Escape") setSel(null); };
      document.addEventListener("mousedown", close); document.addEventListener("keydown", esc);
      return () => { document.removeEventListener("mousedown", close); document.removeEventListener("keydown", esc); };
    }, [sel]);
    if (!onPick) return <PickCtx.Provider value={{ colors: cs, pick: null }}><ChartInner res={res} type={type} /></PickCtx.Provider>;
    const pick = (name) => { if (name !== undefined && name !== null) setSel({ name: String(name), x: pos.current.x, y: pos.current.y }); };
    const set = (c) => { onPick(sel.name, c); };
    const w = box.current ? box.current.clientWidth : 600;
    return (
      <div ref={box} className="relative dv-pickable"
        onMouseDownCapture={(e) => { const r = box.current.getBoundingClientRect(); pos.current = { x: e.clientX - r.left, y: e.clientY - r.top }; }}>
        <style>{PICK_CSS}</style>
        <PickCtx.Provider value={{ colors: cs, pick }}><ChartInner res={res} type={type} /></PickCtx.Provider>
        {sel && (
          <div ref={pop} role="dialog" aria-label="색 바꾸기" className="absolute z-30 bg-white rounded-lg shadow-xl border border-slate-200 p-3 w-[212px] text-xs"
            style={{ left: Math.max(4, Math.min(sel.x - 16, w - 220)), top: sel.y + 12 }}>
            <div className="flex items-center justify-between mb-2">
              <div className="font-bold text-slate-700 truncate" title={sel.name}>'{SPECIAL_NAMES[sel.name] || sel.name}' 색</div>
              <button className="text-slate-400 hover:text-slate-700 px-1" onClick={() => setSel(null)}>✕</button>
            </div>
            <div className="grid grid-cols-6 gap-1.5 mb-2">
              {PICK_SWATCHES.map((c) => (
                <button key={c} title={c} onClick={() => set(c)} className={"h-6 w-6 rounded-md border " + (cs[sel.name] === c ? "ring-2 ring-offset-1 ring-indigo-500 border-white" : "border-black/10")} style={{ background: c }} />
              ))}
            </div>
            <label className="flex items-center gap-2 text-slate-600 mb-2">직접 고르기
              <input type="color" value={/^#[0-9a-f]{6}$/i.test(cs[sel.name] || "") ? cs[sel.name] : "#2f5f9e"} onChange={(e) => set(e.target.value)}
                className="h-7 w-10 cursor-pointer border border-slate-300 rounded" />
            </label>
            <button onClick={() => { set(null); setSel(null); }} disabled={!cs[sel.name]}
              className="w-full px-2 py-1 rounded border border-slate-300 text-slate-600 hover:bg-slate-50 disabled:opacity-40">기본 색으로</button>
          </div>
        )}
      </div>
    );
  }

  const TypeSelect = ({ res, value, onChange }) => (
    <select className="text-xs border border-slate-300 rounded-md px-2 py-1 bg-white text-slate-600" value={value} onChange={(e) => onChange(e.target.value)}>
      <TypeOptions types={availableTypes(res)} stack={res && res.kind === "stack" && additive(res)} />
    </select>
  );

  // 상단 남색 헤더 띠
  const TopBand = ({ title, meta, right }) => (
    <div className="text-white" style={{ background: `linear-gradient(120deg, ${NAVY} 0%, #312e81 60%, #4338ca 100%)` }}>
      <div className="max-w-7xl mx-auto px-6 py-5 flex flex-wrap items-end gap-4">
        <div className="flex-1 min-w-[240px]">
          {window.DM_LOGO && (
            <div className="inline-flex items-center bg-white rounded-md px-3 py-1.5 mb-2.5 shadow-sm">
              <img src={window.DM_LOGO} alt="로고" style={{ height: 22, width: "auto", display: "block" }} />
            </div>
          )}
          {!/DASHBOARD/i.test(title) && <div className="text-[11px] tracking-widest text-indigo-200 font-semibold">DASHBOARD</div>}
          <h1 className="text-2xl font-extrabold tracking-tight mt-0.5">{title}</h1>
          {meta && <p className="text-sm text-indigo-100/90 mt-1">{meta}</p>}
        </div>
        {right}
      </div>
    </div>
  );

  const Tabs = ({ tabs, tab, setTab }) => (
    <div className="inline-flex rounded-lg border border-slate-300 bg-slate-100 p-1 shadow-sm">
      {tabs.map(([k, lb]) => (
        <button key={k} onClick={() => setTab(k)}
          className={"px-3.5 py-1.5 rounded-md text-sm font-bold transition " + (tab === k ? "bg-white text-indigo-600 shadow-sm" : "text-slate-500 hover:text-slate-700")}>{lb}</button>
      ))}
    </div>
  );

  // ── 개인정보 최종 점검 결과 (앱 내보내기 확인 창과 내보낸 파일이 함께 사용) ──
  // check: DMCore.exportCheck() 결과, extra: [{ok, text}] 추가 점검 줄
  function PiiReport({ check, extra = [] }) {
    const rows = [
      { ok: check.hits.length === 0, text: `값 패턴 검사 (${check.checks.slice(0, -1).join(" · ")})`,
        detail: check.hits.length ? `${check.hits.length}건 발견` : "발견 없음" },
      { ok: check.nameLike.length === 0, text: "차트 항목 이름이 사람 이름처럼 보이는지",
        detail: check.nameLike.length ? `의심 차트: ${check.nameLike.join(", ")}` : "의심 없음" },
      ...extra,
    ];
    return (
      <div className="space-y-2 text-sm">
        <ul className="space-y-1.5">
          {rows.map((r, i) => (
            <li key={i} className="flex items-start gap-2">
              <span className={"mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-bold " +
                (r.ok ? "bg-emerald-100 text-emerald-700" : "bg-red-100 text-red-700")}>{r.ok ? "✓" : "!"}</span>
              <div><div className="text-slate-700">{r.text}</div>{r.detail && <div className={"text-xs " + (r.ok ? "text-slate-400" : "text-red-600")}>{r.detail}</div>}</div>
            </li>
          ))}
        </ul>
        {check.hits.length > 0 && (
          <div className="max-h-40 overflow-auto border border-red-100 rounded-md bg-red-50/50">
            <table className="w-full text-xs"><thead className="bg-red-50 sticky top-0"><tr>
              <th className="text-left p-1.5 text-red-800">종류</th><th className="text-left p-1.5 text-red-800">값(가림)</th><th className="text-left p-1.5 text-red-800">위치</th>
            </tr></thead><tbody>
              {check.hits.map((h, i) => <tr key={i} className="border-t border-red-100"><td className="p-1.5">{h.label}</td><td className="p-1.5 font-mono">{h.masked}</td><td className="p-1.5 text-slate-500">{h.where}</td></tr>)}
            </tbody></table>
          </div>
        )}
      </div>
    );
  }

  // 내보낸 파일: 열 때마다 들어 있는 데이터와 화면 글자를 다시 검사해서 상단에 표시
  function PiiBadge({ data }) {
    const run = (withPage) => {
      if (!window.DMCore) return null;
      const pageText = withPage ? (document.getElementById("dv-main") || document.body).innerText : "";
      return Object.assign(window.DMCore.exportCheck(data, pageText), { at: new Date().toLocaleTimeString("ko-KR"), withPage });
    };
    const [check, setCheck] = React.useState(() => run(false));
    const [open, setOpen] = React.useState(false);
    React.useEffect(() => { const t = setTimeout(() => setCheck(run(true)), 1200); return () => clearTimeout(t); }, []);
    if (!check) return null;
    const bad = check.hits.length + check.nameLike.length;
    return (
      <div className="relative">
        <button onClick={() => setOpen(!open)} data-testid="pii-badge"
          className={"flex items-center gap-1.5 px-3 py-1.5 rounded-md text-sm font-semibold border " +
            (bad ? "bg-red-50 text-red-700 border-red-200" : "bg-white/10 text-white border-white/40 hover:bg-white/20")}>
          {bad ? `⚠ 개인정보 의심 ${bad}건` : "✓ 개인정보 점검 통과"}
        </button>
        {open && (
          <div className="absolute right-0 mt-2 w-[min(92vw,440px)] bg-white text-slate-800 rounded-lg shadow-xl border border-slate-200 p-4 z-50 text-left">
            <div className="flex items-center justify-between mb-3">
              <div className="font-bold">개인정보 점검 결과</div>
              <button className="text-slate-400 hover:text-slate-700" onClick={() => setOpen(false)}>✕</button>
            </div>
            <PiiReport check={check} extra={[{ ok: true, text: "원본 행 데이터 없음 (집계 결과만 포함)" }]} />
            <div className="flex items-center justify-between mt-3 text-[11px] text-slate-400">
              <span>{check.at} 검사{check.withPage ? " · 화면 글자 포함" : ""}</span>
              <button className="px-2 py-1 rounded border border-slate-300 text-slate-600 hover:bg-slate-50" onClick={() => setCheck(run(true))}>다시 검사</button>
            </div>
          </div>
        )}
      </div>
    );
  }

  // 내보낸 HTML 전용: 차트 종류만 바꿔볼 수 있는 정적 대시보드
  function ExportApp({ data }) {
    const [types, setTypes] = React.useState(data.charts.map((c) => c.type));
    const [tab, setTab] = React.useState("dash");
    const meta = `대상 ${fmt(data.n)}건 · 생성 ${data.generatedAt}${data.filterText ? ` · 필터: ${data.filterText}` : ""}`;
    return (
      <div className="min-h-screen bg-slate-50">
        <TopBand title={data.title} meta={meta} right={<PiiBadge data={data} />} />
        <div id="dv-main" className="max-w-7xl mx-auto px-6 py-6 space-y-6">
          <div className="flex flex-wrap items-center gap-3">
            <Tabs tabs={[["dash", "개요 · 차트"], ["table", "데이터 표"]]} tab={tab} setTab={setTab} />
            {data.note && <p className="text-sm text-slate-600">{data.note}</p>}
          </div>
          {tab === "dash" && (
            <>
              {data.kpis.length > 0 && <KpiStrip kpis={data.kpis} />}
              <SecTitle sub={`${data.charts.length}개 차트 · 오른쪽 위에서 종류 변경`}>현황 차트</SecTitle>
              <div className="grid lg:grid-cols-2 gap-5">
                {data.charts.map((c, i) => (
                  <Card as="section" key={i} className={"p-5 " + (c.wide ? "lg:col-span-2" : "")}>
                    <H sub={describe(c.res, types[i])}
                      right={<TypeSelect res={c.res} value={types[i]} onChange={(v) => setTypes(types.map((t, j) => (j === i ? v : t)))} />}>{c.title}</H>
                    <ChartBody res={c.res} type={types[i]} colors={c.colors} />
                  </Card>
                ))}
              </div>
            </>
          )}
          {tab === "table" && (
            <div className="grid lg:grid-cols-2 gap-5">
              {data.charts.map((c, i) => (
                <Card key={i} className="p-5"><H sub={measureText(c.res)}>{c.title}</H><DataTable res={c.res} /></Card>
              ))}
            </div>
          )}
          <footer className="text-xs text-slate-400 pt-4 border-t border-slate-200">집계 결과만 포함된 파일입니다 (원본 행 데이터 없음). 산점도는 분류별 평균만 담고, 3건 미만 분류는 제외합니다.</footer>
        </div>
      </div>
    );
  }

  window.DV = { PALETTE, NAVY, fmt, TYPE_LABELS, TYPE_GROUPS, TypeOptions, typeLabel, GROUP_TYPES, NO_GROUP_TYPES, MEASURE_LABELS, MEASURE2_LABELS, availableTypes, measureText, describe,
                ChartBody, DataTable, KpiStrip, Card, H, SecTitle, TopBand, Tabs, TypeSelect, ExportApp, PiiReport, additive, MULTI_TYPES };
})();
