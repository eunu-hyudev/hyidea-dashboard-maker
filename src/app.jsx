/* HY IDEA DASHBOARD MAKER — 앱 화면 (업로드 → 개인정보 검사 → 대시보드 → 내보내기) */
const { useState, useMemo, useRef, useEffect } = React;
const C = window.DMCore;
const { ChartBody, KpiStrip, TYPE_LABELS, MULTI_TYPES, TypeOptions, PiiReport, GROUP_TYPES, NO_GROUP_TYPES, MEASURE_LABELS, fmt, H, SecTitle, TopBand, describe } = window.DV;

const LEVEL_UI = {
  high: { text: "높음", cls: "bg-red-100 text-red-700 border-red-200" },
  caution: { text: "주의", cls: "bg-amber-100 text-amber-700 border-amber-200" },
  none: { text: "없음", cls: "bg-slate-100 text-slate-500 border-slate-200" },
};
const ACTION_LABELS = { exclude: "제외", mask: "마스킹", ignore: "무시(그대로 사용)", keep: "그대로 사용" };

let uid = 0;
const newId = () => "c" + Date.now().toString(36) + (uid++);

function decodeCsv(buf) {
  try { return new TextDecoder("utf-8", { fatal: true }).decode(buf); }
  catch (e) { return new TextDecoder("euc-kr").decode(buf); }
}

function readWorkbook(file) {
  return new Promise((resolve, reject) => {
    const fr = new FileReader();
    fr.onerror = () => reject(fr.error);
    fr.onload = () => {
      try {
        const buf = fr.result;
        const wb = /\.csv$/i.test(file.name)
          ? XLSX.read(decodeCsv(buf).replace(/^﻿/, ""), { type: "string", cellDates: true, raw: false })
          : XLSX.read(buf, { type: "array", cellDates: true });
        resolve(wb);
      } catch (e) { reject(e); }
    };
    fr.readAsArrayBuffer(file);
  });
}

function sheetAoa(wb, name) {
  return XLSX.utils.sheet_to_json(wb.Sheets[name], { header: 1, raw: true, defval: null, blankrows: false });
}

function download(name, text, type) {
  const blob = new Blob([text], { type });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

// 아이디어보드 연구 메뉴 카드 스타일 (viewer.jsx 의 Card 재사용, 기본 여백 p-5)
const Card = ({ children, className = "" }) => <window.DV.Card className={"p-5 " + className}>{children}</window.DV.Card>;
const Btn = ({ children, kind = "primary", ...p }) => {
  const cls = {
    primary: "bg-[#1e3a8a] text-white hover:bg-indigo-800 disabled:bg-slate-300",
    ghost: "bg-white border border-slate-300 text-slate-700 hover:bg-slate-50 disabled:opacity-50",
    danger: "bg-white border border-red-300 text-red-600 hover:bg-red-50",
  }[kind];
  return <button {...p} className={"px-3 py-1.5 rounded-md text-sm font-semibold transition " + cls + " " + (p.className || "")}>{children}</button>;
};
const Sel = ({ value, onChange, children, className = "" }) => (
  <select value={value} onChange={(e) => onChange(e.target.value)}
    className={"border border-slate-300 rounded-md px-2 py-1 text-sm bg-white " + className}>{children}</select>
);

// ───────────── 1단계: 업로드 ─────────────
function UploadStep({ onLoaded, busy, setBusy }) {
  const [drag, setDrag] = useState(false);
  const [err, setErr] = useState("");
  const inputRef = useRef();
  const handle = async (file) => {
    if (!file) return;
    if (!/\.(xlsx|xlsm|xls|csv)$/i.test(file.name)) { setErr("xlsx, xls, csv 파일만 가능합니다."); return; }
    setErr(""); setBusy("파일 읽는 중…");
    try { onLoaded(file.name, await readWorkbook(file)); }
    catch (e) { setErr("파일을 읽지 못했습니다: " + e.message); }
    finally { setBusy(""); }
  };
  return (
    <Card>
      <div onDragOver={(e) => { e.preventDefault(); setDrag(true); }} onDragLeave={() => setDrag(false)}
        onDrop={(e) => { e.preventDefault(); setDrag(false); handle(e.dataTransfer.files[0]); }}
        onClick={() => inputRef.current.click()}
        className={"border-2 border-dashed rounded-2xl p-12 text-center cursor-pointer transition " +
          (drag ? "border-indigo-500 bg-indigo-50" : "border-slate-300 hover:bg-indigo-50/40 hover:border-indigo-300")}>
        <div className="text-4xl mb-3">📂</div>
        <div className="font-semibold text-slate-700">엑셀/CSV 파일을 끌어다 놓거나 클릭해서 선택</div>
        <div className="text-sm text-slate-500 mt-2">.xlsx · .xls · .csv — 파일은 이 PC의 브라우저 안에서만 처리되고 어디로도 전송되지 않습니다.</div>
        <input ref={inputRef} type="file" accept=".xlsx,.xlsm,.xls,.csv" className="hidden"
          onChange={(e) => { handle(e.target.files[0]); e.target.value = ""; }} />
      </div>
      {busy && <div className="mt-3 text-sm text-indigo-600">{busy}</div>}
      {err && <div className="mt-3 text-sm text-red-600">{err}</div>}
    </Card>
  );
}

function SheetPicker({ fileName, wb, sheet, setSheet, headerRow, setHeaderRow, data }) {
  const aoa = useMemo(() => sheetAoa(wb, sheet), [wb, sheet]);
  return (
    <Card className="space-y-3">
      <div className="flex flex-wrap items-center gap-3 text-sm">
        <span className="font-semibold text-slate-700">📄 {fileName}</span>
        <label className="flex items-center gap-1">시트
          <Sel value={sheet} onChange={setSheet}>{wb.SheetNames.map((s) => <option key={s}>{s}</option>)}</Sel>
        </label>
        <label className="flex items-center gap-1">제목(헤더) 행
          <Sel value={headerRow} onChange={(v) => setHeaderRow(Number(v))}>
            {aoa.slice(0, 15).map((_, i) => <option key={i} value={i}>{i + 1}행</option>)}
          </Sel>
        </label>
        <span className="text-slate-500">{fmt(data.rows.length)}행 · {data.columns.length}열</span>
      </div>
      <div className="overflow-auto max-h-80 border rounded-lg">
        <table className="text-xs w-full">
          <thead className="bg-slate-50 sticky top-0"><tr>{data.columns.map((c) => <th key={c} className="p-2 text-left whitespace-nowrap">{c}</th>)}</tr></thead>
          <tbody>{data.rows.slice(0, 20).map((r, i) => (
            <tr key={i} className="border-t">{data.columns.map((c) => <td key={c} className="p-2 whitespace-nowrap max-w-xs truncate">{r[c] === null ? "" : String(r[c])}</td>)}</tr>
          ))}</tbody>
        </table>
      </div>
      <div className="text-xs text-slate-400">미리보기 20행 · 개인정보 검사 전이므로 화면 공유에 주의하세요.</div>
    </Card>
  );
}

// ───────────── 2단계: 개인정보 검사 ─────────────
function PiiStep({ scan, actions, setActions, onNext }) {
  const flagged = scan.filter((s) => s.level !== "none");
  const counts = { high: 0, caution: 0 };
  flagged.forEach((s) => counts[s.level]++);
  const setAll = (lvl, act) => setActions((a) => {
    const n = { ...a }; scan.filter((s) => s.level === lvl).forEach((s) => (n[s.col] = act)); return n;
  });
  return (
    <div className="space-y-4">
      <Card>
        <div className="flex flex-wrap items-center gap-4">
          <div className="text-lg font-semibold">개인정보 검사 결과</div>
          <span className={"px-2 py-0.5 rounded border text-sm " + LEVEL_UI.high.cls}>높음 {counts.high}개 열</span>
          <span className={"px-2 py-0.5 rounded border text-sm " + LEVEL_UI.caution.cls}>주의 {counts.caution}개 열</span>
          <span className="text-sm text-slate-500">전체 {scan.length}개 열 검사</span>
          <div className="ml-auto flex gap-2">
            <Btn kind="ghost" onClick={() => setAll("high", "exclude")}>높음 → 모두 제외</Btn>
            <Btn kind="ghost" onClick={() => setAll("caution", "mask")}>주의 → 모두 마스킹</Btn>
          </div>
        </div>
        {flagged.length === 0 && <div className="mt-3 text-green-700 text-sm">검출된 개인정보 패턴이 없습니다. (이름처럼 정해진 형식이 없는 정보는 직접 한 번 더 확인해 주세요.)</div>}
      </Card>

      {flagged.length > 0 && (
        <Card className="overflow-auto">
          <table className="w-full text-sm">
            <thead className="text-left text-slate-500"><tr>
              <th className="p-2">열</th><th className="p-2">위험도</th><th className="p-2">근거</th>
              <th className="p-2">예시(마스킹됨)</th><th className="p-2">조치</th>
            </tr></thead>
            <tbody>{flagged.map((s) => (
              <tr key={s.col} className="border-t align-top">
                <td className="p-2 font-medium whitespace-nowrap">{s.col}</td>
                <td className="p-2 whitespace-nowrap"><span className={"px-2 py-0.5 rounded border text-xs whitespace-nowrap " + LEVEL_UI[s.level].cls}>{LEVEL_UI[s.level].text}</span></td>
                <td className="p-2 text-slate-600">{s.reasons.join(" · ")}<div className="text-xs text-slate-400">값 있는 행 {fmt(s.nonEmpty)}</div></td>
                <td className="p-2 text-xs font-mono text-slate-500">{s.samples.join(", ")}</td>
                <td className="p-2">
                  <Sel value={actions[s.col]} onChange={(v) => setActions((a) => ({ ...a, [s.col]: v }))}
                    className={actions[s.col] === "ignore" ? "border-red-400 text-red-600" : ""}>
                    <option value="exclude">제외</option><option value="mask">마스킹</option><option value="ignore">무시(그대로 사용)</option>
                  </Sel>
                </td>
              </tr>))}
            </tbody>
          </table>
          <div className="text-xs text-slate-400 mt-3">
            마스킹: 이름 → 홍*동, 학번 → 20*******, 주소 → 시·구까지만, 생년월일 → 연도만, 전화/이메일/주민번호 → 일부 가림.
            '제외'한 열은 대시보드에서 아예 쓸 수 없습니다.
          </div>
        </Card>
      )}
      <div className="flex justify-end"><Btn onClick={onNext}>확인했습니다 → 대시보드 만들기</Btn></div>
    </div>
  );
}

// ───────────── 3단계: 대시보드 ─────────────
// 값 계산 방식 (건수 외)
const MEASURE_CHOICES = [["sum", "합계"], ["avg", "평균"], ["median", "중앙값 (가운데 값)"], ["max", "최대"], ["min", "최소"]];

// 차트 모양에 맞춘 옵션 이름: x=분류 열, group=묶어 보기 열(null이면 숨김), value=값(null이면 숨김), help=한 줄 설명
function fieldNames(t) {
  const B = { x: "가로축(X) 항목", group: "막대 안 색으로 나눌 항목(누적)", value: "세로축(Y) 높이", sort: "가로축 순서", help: "" };
  const M = {
    bar: { help: "항목마다 막대 1개. '색으로 나눌 항목'을 고르면 막대 안이 색으로 쌓입니다(누적)." },
    hbar: { x: "세로축(Y) 항목", value: "가로축(X) 길이", sort: "위→아래 순서", help: "항목 이름이 길 때 좋습니다. '색으로 나눌 항목'을 고르면 누적 막대가 됩니다." },
    grouped: { group: "나란히 세울 막대(색)", groupRequired: true, help: "가로축 항목마다 색깔 막대를 옆으로 나란히 세웁니다." },
    bar100: { group: "100%를 나눌 항목(색)", groupRequired: true, value: "구성비 기준 값", help: "막대 높이를 모두 100%로 맞추고 색 구간으로 구성비를 봅니다." },
    hbar100: { x: "세로축(Y) 항목", group: "100%를 나눌 항목(색)", groupRequired: true, value: "구성비 기준 값", sort: "위→아래 순서", help: "가로 막대를 100%로 맞추고 색 구간으로 구성비를 봅니다." },
    pareto: { x: "막대 항목", group: null, value: "막대 높이", sort: "(큰 순 고정)", help: "큰 항목부터 막대 + 누적 비율 선. 상위 몇 개가 80%를 차지하는지 봅니다." },
    donut: { x: "조각(항목)", group: null, value: "조각 크기", sort: "조각 순서(12시부터 시계 방향)", help: "가운데에 총계, 바깥에 비율(%)이 표시됩니다. 항목은 7개 이하가 보기 좋습니다." },
    pie: { x: "조각(항목)", group: null, value: "조각 크기", sort: "조각 순서(12시부터 시계 방향)", help: "바깥에 비율(%)이 표시됩니다. 항목은 7개 이하가 보기 좋습니다." },
    radial: { x: "고리(항목)", group: null, value: "고리 길이", sort: "바깥→안쪽 순서", help: "항목마다 둥근 고리 하나. 바깥 고리부터 순서대로 그립니다." },
    treemap: { x: "칸(항목)", group: null, value: "칸 넓이", sort: "칸 배치 순서", help: "값이 클수록 칸이 넓습니다. 항목이 많을 때 한눈에 비중을 봅니다." },
    line: { x: "가로축(X) 시점·항목", group: "선 여러 개로 나눌 항목", value: "세로축(Y) 값", sort: "가로축 순서", help: "연도·학기처럼 순서가 있는 항목에 적합합니다. 정렬은 '이름순'을 권장합니다." },
    area: { x: "가로축(X) 시점·항목", group: "색 영역으로 쌓을 항목", value: "세로축(Y) 값", sort: "가로축 순서", help: "시간 흐름에 따른 변화. 나눌 항목을 고르면 영역이 위로 쌓입니다." },
    combo: { x: "가로축(X) 항목", group: null, value: "막대 높이(왼쪽 축)", help: "막대=왼쪽 축, 빨간 선=오른쪽 축. 단위가 다른 두 값을 함께 봅니다." },
    scatter: { x: "점 하나 = 이 항목", group: null, value: null, sort: "점 순서", help: "항목마다 점 하나. 가로·세로 위치는 아래에서 고른 숫자 열의 평균입니다." },
    heatmap: { x: "행(세로로 나열할 항목)", group: "열(가로로 나열할 항목)", groupRequired: true, value: "칸 색 진하기", sort: "행 순서", help: "두 항목을 교차한 표에 값이 클수록 진한 색을 칠합니다." },
    radar: { x: "꼭짓점(항목)", group: "겹쳐 그릴 도형(색)", value: "중심에서 거리", sort: "꼭짓점 순서(12시부터)", help: "항목 3~10개일 때 적합. 나눌 항목을 고르면 여러 도형을 겹쳐 비교합니다." },
    funnel: { x: "단계(항목)", group: null, value: "단계 폭", sort: "위→아래 단계 순서", help: "지원→합격→등록처럼 단계가 줄어드는 흐름. 정렬은 '이름순'이나 직접 순서를 권장합니다." },
    table: { x: "행 항목", group: "열로 나눌 항목", value: "칸 값", sort: "행 순서", help: "" },
  };
  return Object.assign({}, B, { groupRequired: false }, M[t] || {});
}

function ChartEditor({ chart, setChart, columns, profiles }) {
  const numCols = profiles.filter((p) => p.numeric).map((p) => p.col);
  const upd = (k) => (v) => setChart({ ...chart, [k]: v });
  // 차트 종류를 바꾸면 그 종류에 필요한 옵션을 같이 맞춰 줌
  const setType = (t) => {
    const n = { ...chart, type: t };
    if (NO_GROUP_TYPES.includes(t)) n.group = "";
    if (GROUP_TYPES.includes(t) && !n.group) {
      const g = profiles.filter((p) => p.col !== chart.x && (!p.numeric || p.cardinality <= 12) && p.cardinality >= 2 && p.cardinality <= 15)
        .sort((a, b) => a.cardinality - b.cardinality)[0];
      n.group = g ? g.col : "";
    }
    if (t === "combo" && !n.measure2) { n.measure2 = "share"; n.valueCol2 = ""; }
    if (t === "scatter" && !(numCols.includes(n.sx) && numCols.includes(n.sy))) { n.sx = numCols[0] || ""; n.sy = numCols[1] || numCols[0] || ""; }
    if (t === "area") n.sort = "label";
    setChart(n);
  };
  const multiOn = Array.isArray(chart.measures);
  const F = Object.assign(fieldNames(chart.type), multiOn ? { group: null, value: "함께 볼 값",
    help: "항목마다 고른 값들(합계·평균·중앙값…)을 색으로 구분해 나란히 그립니다. '값 큰 순' 정렬은 맨 앞 값 기준입니다." } : {});
  const ALL_M = [["count", "건수"]].concat(MEASURE_CHOICES.map(([m]) => [m, MEASURE_LABELS[m]]));
  // 여러 값 함께 보기 켜기/끄기
  const toggleMulti = (on) => {
    if (on) {
      const first = chart.measure && chart.measure !== "count" ? chart.measure : "avg";
      const ms = [first, first === "median" ? "avg" : "median"];
      setChart({ ...chart, measures: ms, measure: ms[0], valueCol: chart.valueCol || numCols[0] || "", group: "",
        type: MULTI_TYPES.includes(chart.type) ? chart.type : "bar" });
    } else {
      const { measures, ...rest } = chart;
      setChart({ ...rest, measure: (measures && measures[0]) || chart.measure });
    }
  };
  const toggleM = (m) => {
    const cur = chart.measures || [];
    const ms = cur.includes(m) ? cur.filter((x) => x !== m) : ALL_M.map(([k]) => k).filter((k) => k === m || cur.includes(k));
    setChart({ ...chart, measures: ms, measure: ms[0] || chart.measure });
  };
  const usedMeasures = multiOn ? chart.measures : [chart.measure];
  const stackMode = !!chart.group && !NO_GROUP_TYPES.includes(chart.type) && (chart.measure === "count" || chart.measure === "sum" || !chart.measure);
  const row = "grid grid-cols-2 gap-x-3 gap-y-2 " + (chart.wide ? "md:grid-cols-4" : "");
  const rowTitle = (t) => <div className="col-span-full text-[11px] font-bold text-indigo-900/70 tracking-wide mt-1">{t}</div>;
  const lbl = (main, hint) => <span className="font-semibold text-slate-700 truncate" title={main}>{main}{hint && <span className="font-normal text-slate-400"> · {hint}</span>}</span>;
  return (
    <div className="text-xs bg-indigo-50/40 border border-indigo-100 rounded-lg p-3 mb-4 space-y-2">
      {/* 1줄: 차트 종류 · 제목 */}
      <div className={row}>
        <label className="flex flex-col gap-1">{lbl("차트 종류")}
          <Sel value={chart.type} onChange={setType}>
            <TypeOptions types={multiOn ? MULTI_TYPES : Object.keys(TYPE_LABELS).filter((t) => !(t === "scatter" && !numCols.length))} stack={stackMode && !multiOn} />
          </Sel>
        </label>
        <label className={"flex flex-col gap-1 " + (chart.wide ? "md:col-span-3" : "")}>{lbl("제목")}
          <input value={chart.title} onChange={(e) => upd("title")(e.target.value)} className="border border-slate-300 rounded-md px-2 py-1 text-sm" />
        </label>
      </div>
      {F.help && <div className="text-[11px] text-slate-500 bg-white/70 border border-indigo-100 rounded px-2 py-1">{F.help}</div>}

      {/* 2줄: 무엇을 그릴지 (분류 · 묶어 보기 · 값) */}
      <div className={row}>
        {rowTitle("무엇을 그릴까")}
        <label className="flex flex-col gap-1">{lbl(F.x)}
          <Sel value={chart.x} onChange={upd("x")}>{columns.map((c) => <option key={c}>{c}</option>)}</Sel>
        </label>
        {F.group !== null && (
          <label className="flex flex-col gap-1">{lbl(F.group, F.groupRequired ? "필수" : "선택")}
            <Sel value={chart.group} onChange={(v) => setChart({ ...chart, group: v,
              type: !v && GROUP_TYPES.includes(chart.type) ? "bar" : chart.type })}>
              {(!F.groupRequired || !chart.group) && <option value="">{F.groupRequired ? "— 고르세요 —" : "없음"}</option>}
              {columns.filter((c) => c !== chart.x).map((c) => <option key={c}>{c}</option>)}
            </Sel>
          </label>
        )}
        {F.value !== null && multiOn && (
          <div className="col-span-full flex flex-col gap-1">
            <span className="flex items-center gap-3">{lbl(F.value, "2개 이상 선택")}
              <label className="flex items-center gap-1 text-slate-600"><input type="checkbox" checked onChange={() => toggleMulti(false)} /> 여러 값 함께 보기</label>
            </span>
            <div className="flex flex-wrap gap-1.5">
              {ALL_M.map(([m, t]) => (
                <label key={m} className={"flex items-center gap-1 px-2 py-1 rounded-md border cursor-pointer " +
                  (chart.measures.includes(m) ? "bg-white border-indigo-400 text-indigo-800 font-semibold" : "bg-white/60 border-slate-300 text-slate-500")}>
                  <input type="checkbox" checked={chart.measures.includes(m)} onChange={() => toggleM(m)} />{t}
                </label>
              ))}
            </div>
            {chart.measures.length < 2 && <div className="text-[11px] text-red-600">2개 이상 골라야 함께 그려집니다. (지금은 한 가지 값으로 그림)</div>}
            {chart.measures.length >= 2 && (chart.measures.includes("sum") || chart.measures.includes("count")) && chart.measures.some((m) => !["sum", "count"].includes(m)) && (
              <div className="text-[11px] text-amber-700">합계·건수는 평균 등과 크기 차이가 커서 다른 막대가 아주 작게 보일 수 있습니다. 필요하면 차트를 나눠 보세요.</div>
            )}
          </div>
        )}
        {F.value !== null && !multiOn && (
          <div className="flex flex-col gap-1">
            <span className="flex items-center justify-between gap-2">{lbl(F.value)}
              {numCols.length > 0 && <label className="flex items-center gap-1 text-[11px] text-slate-500 font-normal shrink-0" title="합계·평균·중앙값 등을 한 차트에 나란히">
                <input type="checkbox" checked={false} onChange={() => toggleMulti(true)} /> 여러 값</label>}
            </span>
            <Sel value={chart.measure} onChange={(v) => setChart({ ...chart, measure: v, valueCol: v === "count" ? "" : chart.valueCol || numCols[0] || "" })}>
              <option value="count">건수 (몇 건인지)</option>
              <optgroup label={numCols.length ? "── 숫자 열로 계산 ──" : "── 숫자 열이 없어 쓸 수 없음 ──"}>
                {MEASURE_CHOICES.map(([m, t]) => <option key={m} value={m} disabled={!numCols.length}>{t}</option>)}
              </optgroup>
            </Sel>
          </div>
        )}
        {F.value !== null && (multiOn || chart.measure !== "count") && (
          <label className="flex flex-col gap-1">{lbl("계산할 숫자 열")}
            <Sel value={chart.valueCol} onChange={upd("valueCol")}>{numCols.map((c) => <option key={c}>{c}</option>)}</Sel>
          </label>
        )}
        {F.value !== null && usedMeasures.some((m) => C.PICK_MEASURES.includes(m)) && (
          <div className="col-span-full text-[11px] text-amber-700 bg-amber-50 border border-amber-100 rounded px-2 py-1">
            {usedMeasures.filter((m) => C.PICK_MEASURES.includes(m)).map((m) => MEASURE_LABELS[m]).join("·")}은(는) 실제 한 사람의 값이 그대로 나올 수 있어, 숫자 값이 {C.STAT_MIN_N}건 미만인 항목은 숨깁니다.
            {(chart.group || "") && !multiOn && " 이 값은 더할 수 없어 묶어 보기는 누적 대신 나란히 그려집니다."}
          </div>
        )}
      {chart.type === "combo" && (
        <>
          <label className="flex flex-col gap-1 text-rose-700">빨간 선 값(오른쪽 축)
            <Sel value={chart.measure2 || "share"} onChange={(v) => setChart({ ...chart, measure2: v, valueCol2: v === "share" ? "" : chart.valueCol2 || numCols[0] || "" })}>
              <option value="share">비율(%)</option>
              <option value="avg" disabled={!numCols.length}>평균</option>
              <option value="sum" disabled={!numCols.length}>합계</option>
            </Sel>
          </label>
          {chart.measure2 && chart.measure2 !== "share" && (
            <label className="flex flex-col gap-1 text-rose-700">선에 쓸 숫자 열
              <Sel value={chart.valueCol2} onChange={upd("valueCol2")}>{numCols.map((c) => <option key={c}>{c}</option>)}</Sel>
            </label>
          )}
        </>
      )}
      {chart.type === "scatter" && (
        <>
          <label className="flex flex-col gap-1 text-indigo-700">가로축(X) 위치 = 이 숫자 열의 평균
            <Sel value={chart.sx} onChange={upd("sx")}>{numCols.map((c) => <option key={c}>{c}</option>)}</Sel>
          </label>
          <label className="flex flex-col gap-1 text-indigo-700">세로축(Y) 위치 = 이 숫자 열의 평균
            <Sel value={chart.sy} onChange={upd("sy")}>{numCols.map((c) => <option key={c}>{c}</option>)}</Sel>
          </label>
          <div className="col-span-2 text-[11px] text-slate-500 self-end">점 크기 = 건수. 3건 미만 항목은 개인 값이 드러날 수 있어 그리지 않습니다.</div>
        </>
      )}
      </div>

      {/* 3줄: 보기 방식 (상위 N · 정렬 · 넓게) */}
      <div className={row}>
        {rowTitle("어떻게 보여줄까")}
        <label className="flex flex-col gap-1">{lbl("상위 N개만 표시")}
          <Sel value={String(chart.topN)} onChange={(v) => upd("topN")(Number(v))}>
            {[0, 5, 7, 10, 15, 20, 30].map((n) => <option key={n} value={n}>{n === 0 ? "전체" : `상위 ${n} (나머지는 기타)`}</option>)}
          </Sel>
        </label>
        <label className="flex flex-col gap-1">{lbl(F.sort)}
          <Sel value={chart.sort} onChange={upd("sort")}>
            <option value="desc">값 큰 순</option><option value="asc">값 작은 순</option><option value="label">이름순(연도·학년은 이 순서)</option>
          </Sel>
        </label>
        <label className="flex items-center gap-2 col-span-full">
          <input type="checkbox" checked={!!chart.wide} onChange={(e) => upd("wide")(e.target.checked)} /> 넓게(한 줄 전체 차지)
        </label>
      </div>
    </div>
  );
}

function ChartCard({ chart, res, setChart, remove, move, columns, profiles, riskyCols }) {
  const [edit, setEdit] = useState(false);
  const usesRisky = [chart.x, chart.group].filter((c) => riskyCols.includes(c));
  const bigCard = res && (res.kind === "1d" ? res.items.length : res.rows.length) > 60 && chart.type !== "table";
  return (
    <window.DV.Card as="section" className={"p-5 " + (chart.wide ? "lg:col-span-2" : "")}>
      <H sub={describe(res, chart.type)} right={<>
        <Btn kind="ghost" onClick={() => move(-1)} title="앞으로">↑</Btn>
        <Btn kind="ghost" onClick={() => move(1)} title="뒤로">↓</Btn>
        <Btn kind={edit ? "primary" : "ghost"} onClick={() => setEdit(!edit)}>⚙ 옵션</Btn>
        <Btn kind="danger" onClick={remove}>삭제</Btn>
      </>}>{chart.title}</H>
      {edit && <ChartEditor chart={chart} setChart={setChart} columns={columns} profiles={profiles} />}
      {usesRisky.length > 0 && <div className="text-xs text-red-600 mb-2">⚠ 개인정보 '무시' 처리한 열({usesRisky.join(", ")})을 쓰고 있습니다. 내보낸 파일에 그 값이 그대로 들어갑니다.</div>}
      {bigCard && <div className="text-xs text-amber-600 mb-2">항목이 {res.kind === "1d" ? res.items.length : res.rows.length}개로 많습니다. 옵션에서 '상위 N개'를 고르면 보기 좋아집니다.</div>}
      {res && res.countSum !== res.rowCount && <div className="text-xs text-red-600">집계 검증 실패: 항목 합 {res.countSum} ≠ 행 수 {res.rowCount}</div>}
      <div className="flex items-center gap-2 text-[11px] text-slate-400 mb-1">
        <span>막대·조각·범례를 클릭하면 색을 바꿀 수 있습니다</span>
        {chart.colors && Object.keys(chart.colors).length > 0 && (
          <button className="underline hover:text-slate-600" onClick={() => setChart({ ...chart, colors: {} })}>색 모두 기본으로</button>
        )}
      </div>
      <ChartBody res={res} type={chart.type} colors={chart.colors}
        onPick={(name, c) => { const n = { ...(chart.colors || {}) }; if (c) n[name] = c; else delete n[name]; setChart({ ...chart, colors: n }); }} />
    </window.DV.Card>
  );
}

function Dashboard({ fileName, clean, profiles, scan, actions, config, setConfig }) {
  const { charts, filters, kpis, title } = config;
  const set = (k, v) => setConfig((c) => ({ ...c, [k]: v }));
  const columns = clean.columns;
  const numCols = profiles.filter((p) => p.numeric).map((p) => p.col);
  const riskyCols = scan.filter((s) => s.level !== "none" && actions[s.col] === "ignore").map((s) => s.col);

  const filtered = useMemo(() => C.applyFilters(clean.rows, filters), [clean, filters]);
  const filterText = filters.filter((f) => f.col && f.value).map((f) => `${f.col}=${f.value}`).join(", ");
  const results = useMemo(() => charts.map((ch) => (columns.includes(ch.x) ? C.aggregate(filtered, ch) : null)), [filtered, charts, columns]);
  const kpiVals = useMemo(() => [
    { label: "전체 건수", value: filtered.length, sub: filterText ? "필터 적용 기준" : "개인정보 처리 후 기준" },
    ...kpis.filter((k) => columns.includes(k.col)).map((k) => ({ label: `${k.col} ${MEASURE_LABELS[k.measure]}`, value: C.kpiValue(filtered, k) })),
  ], [filtered, kpis, columns, filterText]);

  const filterOptions = useMemo(() => {
    const o = {};
    filters.forEach((f) => {
      if (!f.col) return;
      const s = new Set(); clean.rows.forEach((r) => s.add(C.toKey(r[f.col])));
      o[f.col] = Array.from(s).sort((a, b) => a.localeCompare(b, "ko", { numeric: true })).slice(0, 500);
    });
    return o;
  }, [filters, clean]);

  const catCols = profiles.filter((p) => !p.numeric || p.cardinality <= 30).map((p) => p.col);
  const addChart = () => {
    const x = catCols[0] || columns[0];
    const p = profiles.find((q) => q.col === x);
    set("charts", [...charts, { id: newId(), title: x + "별 현황", type: p ? C.recommendType(p) : "bar", x, group: "", measure: "count", valueCol: "", topN: 15, sort: "desc" }]);
  };

  const doExport = () => {
    const payload = {
      title: title || "대시보드",
      generatedAt: new Date().toLocaleString("ko-KR"),
      n: filtered.length, filterText, note: config.note || "",
      kpis: kpiVals,
      charts: charts.map((ch, i) => ({ title: ch.title, type: ch.type, wide: !!ch.wide, res: results[i], colors: ch.colors || {} })).filter((c) => c.res),
    };
    // 내보내기 전에 최종 점검 창을 먼저 띄움 → '내보내기'를 눌러야 파일 생성
    const usedRisky = riskyCols.filter((c) => charts.some((ch) => ch.x === c || ch.group === c));
    setPreflight({ payload, check: C.exportCheck(payload), usedRisky });
  };

  const reallyExport = (payload) => {
    setPreflight(null);
    const viewerSrc = document.getElementById("viewer-src").textContent;
    const json = JSON.stringify(payload).replace(/</g, "\\u003c");
    const html = window.EXPORT_TEMPLATE
      .replace("__TITLE__", () => payload.title.replace(/[<>&"]/g, (ch) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;" }[ch])))
      .replace("/*__VIEWER__*/", () => viewerSrc)
      .replace("/*__DATA__*/", () => json);
    const safe = payload.title.replace(/[\\/:*?"<>|\s]+/g, "_");
    download(`${safe}_${new Date().toISOString().slice(0, 10)}.html`, html, "text/html;charset=utf-8");
  };

  const [preflight, setPreflight] = useState(null);

  const saveConfig = () => {
    download("대시보드설정.json", JSON.stringify({ version: 1, title, note: config.note || "", charts, filters, kpis, actions }, null, 2), "application/json");
  };

  const swap = (i, d) => {
    const j = i + d; if (j < 0 || j >= charts.length) return;
    const n = charts.slice(); [n[i], n[j]] = [n[j], n[i]]; set("charts", n);
  };

  const pf = preflight;
  const pfBad = pf ? pf.check.hits.length + pf.check.nameLike.length + pf.usedRisky.length : 0;
  return (
    <div className="space-y-4">
      {pf && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4" onClick={() => setPreflight(null)}>
          <div className="bg-white rounded-xl shadow-2xl w-full max-w-lg p-5" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="내보내기 전 개인정보 최종 점검">
            <div className="flex items-center gap-2 mb-1">
              <span className="h-5 w-1.5 rounded-full bg-[#1e3a8a]"></span>
              <h3 className="text-lg font-bold text-slate-800">내보내기 전 개인정보 최종 점검</h3>
            </div>
            <p className="text-xs text-slate-500 mb-4">내보낼 HTML에 들어갈 내용(제목·설명·KPI·차트 집계값·항목 이름)을 한 번 더 검사했습니다. 내보낸 파일도 열 때마다 같은 검사를 다시 합니다.</p>
            <PiiReport check={pf.check} extra={[
              { ok: pf.usedRisky.length === 0, text: "개인정보 '무시' 처리한 열을 차트에 쓰는지",
                detail: pf.usedRisky.length ? `사용 중: ${pf.usedRisky.join(", ")}` : "사용 안 함" },
              { ok: true, text: "원본 행 데이터 없음 (집계 결과만 포함)" },
              { ok: true, text: `산점도는 분류별 평균만, ${C.SCATTER_MIN_N}건 미만 항목은 제외` },
            ]} />
            <div className={"mt-4 text-sm rounded-md px-3 py-2 " + (pfBad ? "bg-red-50 text-red-700" : "bg-emerald-50 text-emerald-700")}>
              {pfBad ? "의심 항목이 있습니다. 취소하고 해당 열을 마스킹·제외하는 것을 권장합니다." : "의심 항목이 없습니다."}
            </div>
            <div className="flex justify-end gap-2 mt-4">
              <Btn kind="ghost" onClick={() => setPreflight(null)}>취소</Btn>
              <Btn kind={pfBad ? "danger" : "primary"} onClick={() => reallyExport(pf.payload)}>{pfBad ? "그래도 내보내기" : "확인하고 내보내기"}</Btn>
            </div>
          </div>
        </div>
      )}
      <Card className="space-y-3">
        <div className="flex flex-wrap gap-3 items-center">
          <input value={title} onChange={(e) => set("title", e.target.value)} placeholder="대시보드 제목"
            className="text-xl font-extrabold tracking-tight text-slate-800 border-b border-slate-300 focus:outline-none focus:border-indigo-500 px-1 flex-1 min-w-[240px]" />
          <Btn kind="ghost" onClick={saveConfig}>설정 저장(.json)</Btn>
          <Btn onClick={doExport}>대시보드 HTML 내보내기</Btn>
        </div>
        <input value={config.note || ""} onChange={(e) => set("note", e.target.value)} placeholder="설명(선택) — 내보낸 파일 상단에 표시"
          className="w-full text-sm border border-slate-200 rounded px-2 py-1" />
        <div className="text-xs text-slate-500">원본: {fileName} · 사용 가능한 열 {columns.length}개 (제외된 열 {Object.values(actions).filter((a) => a === "exclude").length}개)</div>

        <div className="flex flex-wrap items-center gap-2 text-sm">
          <span className="font-medium text-slate-600">필터</span>
          {filters.map((f, i) => (
            <span key={i} className="flex items-center gap-1 bg-slate-50 border rounded-lg px-2 py-1">
              <Sel value={f.col} onChange={(v) => set("filters", filters.map((g, j) => (j === i ? { col: v, value: "" } : g)))}>
                {catCols.map((c) => <option key={c}>{c}</option>)}
              </Sel>
              <Sel value={f.value} onChange={(v) => set("filters", filters.map((g, j) => (j === i ? { ...g, value: v } : g)))}>
                <option value="">전체</option>{(filterOptions[f.col] || []).map((v) => <option key={v}>{v}</option>)}
              </Sel>
              <button className="text-slate-400 hover:text-red-500 px-1" onClick={() => set("filters", filters.filter((_, j) => j !== i))}>✕</button>
            </span>
          ))}
          {catCols.length > 0 && <Btn kind="ghost" onClick={() => set("filters", [...filters, { col: catCols[0], value: "" }])}>+ 필터</Btn>}
        </div>

        <div className="flex flex-wrap items-center gap-2 text-sm">
          <span className="font-medium text-slate-600">KPI 카드</span>
          {kpis.map((k, i) => (
            <span key={i} className="flex items-center gap-1 bg-slate-50 border rounded-lg px-2 py-1">
              <Sel value={k.col} onChange={(v) => set("kpis", kpis.map((g, j) => (j === i ? { ...g, col: v } : g)))}>{numCols.map((c) => <option key={c}>{c}</option>)}</Sel>
              <Sel value={k.measure} onChange={(v) => set("kpis", kpis.map((g, j) => (j === i ? { ...g, measure: v } : g)))}>
                {MEASURE_CHOICES.map(([m, t]) => <option key={m} value={m}>{MEASURE_LABELS[m]}</option>)}
              </Sel>
              <button className="text-slate-400 hover:text-red-500 px-1" onClick={() => set("kpis", kpis.filter((_, j) => j !== i))}>✕</button>
            </span>
          ))}
          {numCols.length > 0 && kpis.length < 3 && <Btn kind="ghost" onClick={() => set("kpis", [...kpis, { col: numCols[0], measure: "sum" }])}>+ 숫자 KPI</Btn>}
          {numCols.length === 0 && <span className="text-xs text-slate-400">숫자 열이 없어 '전체 건수'만 표시됩니다.</span>}
        </div>
      </Card>

      <KpiStrip kpis={kpiVals} />

      <SecTitle sub={`${charts.length}개 차트 · ⚙ 옵션에서 종류·기준 열 변경`}>현황 차트</SecTitle>
      <div className="grid lg:grid-cols-2 gap-5">
        {charts.map((ch, i) => (
          <ChartCard key={ch.id} chart={ch} res={results[i]} columns={columns} profiles={profiles} riskyCols={riskyCols}
            setChart={(n) => set("charts", charts.map((c) => (c.id === ch.id ? n : c)))}
            remove={() => set("charts", charts.filter((c) => c.id !== ch.id))}
            move={(d) => swap(i, d)} />
        ))}
        <button onClick={addChart} className="border-2 border-dashed border-slate-300 rounded-lg p-10 text-slate-500 hover:bg-white hover:border-indigo-300 hover:text-indigo-600">+ 차트 추가</button>
      </div>
    </div>
  );
}

// ───────────── 앱 ─────────────
function App() {
  const [step, setStep] = useState(1);
  const [busy, setBusy] = useState("");
  const [file, setFile] = useState(null); // {name, wb}
  const [sheet, setSheet] = useState("");
  const [headerRow, setHeaderRow] = useState(0);
  const [scan, setScan] = useState(null);
  const [actions, setActions] = useState({});
  const [config, setConfig] = useState({ title: "", note: "", charts: [], filters: [], kpis: [] });
  const [pendingConfig, setPendingConfig] = useState(null);
  const [msg, setMsg] = useState("");
  const cfgInput = useRef();

  const data = useMemo(() => {
    if (!file || !sheet) return null;
    return C.aoaToRows(sheetAoa(file.wb, sheet), headerRow);
  }, [file, sheet, headerRow]);

  const onLoaded = (name, wb) => {
    const first = wb.SheetNames[0];
    setFile({ name, wb }); setSheet(first);
    setHeaderRow(C.guessHeaderRow(sheetAoa(wb, first)));
    setScan(null); setStep(1);
  };
  const changeSheet = (s) => { setSheet(s); setHeaderRow(C.guessHeaderRow(sheetAoa(file.wb, s))); setScan(null); };

  const runScan = () => {
    setBusy("개인정보 검사 중…");
    setTimeout(() => {
      const sc = C.scanPII(data.columns, data.rows);
      const act = {};
      sc.forEach((s) => (act[s.col] = C.defaultAction(s.level)));
      if (pendingConfig && pendingConfig.actions) {
        Object.keys(pendingConfig.actions).forEach((c) => { if (c in act && act[c] !== "keep") act[c] = pendingConfig.actions[c]; });
      }
      setScan(sc); setActions(act); setBusy(""); setStep(2);
    }, 30);
  };

  const clean = useMemo(() => (data && scan ? C.applyActions(data.columns, data.rows, scan, actions) : null), [data, scan, actions]);
  const profiles = useMemo(() => (clean ? C.profileColumns(clean.columns, clean.rows) : []), [clean]);

  const goDashboard = () => {
    const cols = clean.columns;
    if (pendingConfig) {
      const ok = (pendingConfig.charts || []).filter((c) => cols.includes(c.x) && (!c.group || cols.includes(c.group)) && (c.measure === "count" || cols.includes(c.valueCol)));
      const dropped = (pendingConfig.charts || []).length - ok.length;
      setConfig({
        title: pendingConfig.title || "", note: pendingConfig.note || "",
        charts: ok.map((c) => ({ ...c, id: newId() })),
        filters: (pendingConfig.filters || []).filter((f) => cols.includes(f.col)),
        kpis: (pendingConfig.kpis || []).filter((k) => cols.includes(k.col)),
      });
      setMsg(`저장된 설정을 적용했습니다.${dropped ? ` (이 파일에 없는 열을 쓰는 차트 ${dropped}개는 제외)` : ""}`);
      setPendingConfig(null);
    } else if (!config.charts.length) {
      setConfig((c) => ({ ...c, title: c.title || file.name.replace(/\.[^.]+$/, "") + " 대시보드", charts: C.autoCharts(profiles, clean.rows.length) }));
    }
    setStep(3);
  };

  const loadConfig = (f) => {
    if (!f) return;
    f.text().then((t) => {
      try {
        const cfg = JSON.parse(t);
        if (!Array.isArray(cfg.charts)) throw new Error("charts 항목이 없습니다");
        setPendingConfig(cfg);
        setMsg("설정 파일을 불러왔습니다. 개인정보 검사 후 대시보드 단계에서 적용됩니다.");
      } catch (e) { setMsg("설정 파일 오류: " + e.message); }
    });
  };

  const steps = [[1, "업로드"], [2, "개인정보 검사"], [3, "대시보드"]];
  const canGo = (n) => n === 1 || (n === 2 && scan) || (n === 3 && scan && config.charts.length + (pendingConfig ? 1 : 0) > 0);

  return (
    <div className="min-h-screen bg-slate-50">
      <TopBand title="HY IDEA DASHBOARD MAKER" meta="엑셀 → 개인정보 검사 → 차트 구성 → 대시보드 HTML · 파일은 이 PC 밖으로 나가지 않습니다"
        right={<div className="flex flex-wrap items-center gap-2">
          <nav className="inline-flex rounded-lg bg-white/10 p-1 gap-1">
            {steps.map(([n, t]) => (
              <button key={n} disabled={!canGo(n)} onClick={() => setStep(n)}
                className={"px-3 py-1.5 rounded-md text-sm font-bold transition " + (step === n ? "bg-white text-indigo-700 shadow-sm" : canGo(n) ? "text-indigo-100 hover:bg-white/10" : "text-indigo-300/50")}>
                {n}. {t}
              </button>
            ))}
          </nav>
          <button onClick={() => cfgInput.current.click()} className="px-3 py-1.5 rounded-md text-sm font-semibold border border-white/40 text-white hover:bg-white/10">설정 불러오기</button>
          <input ref={cfgInput} type="file" accept=".json" className="hidden" onChange={(e) => { loadConfig(e.target.files[0]); e.target.value = ""; }} />
        </div>} />
    <div className="max-w-7xl mx-auto px-6 py-6 space-y-5">
      {msg && <div className="text-sm bg-indigo-50 border border-indigo-200 text-indigo-800 rounded-lg px-3 py-2 flex justify-between">{msg}<button onClick={() => setMsg("")}>✕</button></div>}

      {step === 1 && (
        <>
          <UploadStep onLoaded={onLoaded} busy={busy} setBusy={setBusy} />
          {file && data && (
            <>
              <SheetPicker fileName={file.name} wb={file.wb} sheet={sheet} setSheet={changeSheet} headerRow={headerRow}
                setHeaderRow={(r) => { setHeaderRow(r); setScan(null); }} data={data} />
              <div className="flex justify-end">
                <Btn onClick={runScan} disabled={!data.rows.length || !!busy}>{busy || "개인정보 검사 →"}</Btn>
              </div>
            </>
          )}
        </>
      )}
      {step === 2 && scan && <PiiStep scan={scan} actions={actions} setActions={setActions} onNext={goDashboard} />}
      {step === 3 && clean && (
        <Dashboard fileName={file.name} clean={clean} profiles={profiles} scan={scan} actions={actions} config={config} setConfig={setConfig} />
      )}
    </div>
    </div>
  );
}

ReactDOM.createRoot(document.getElementById("root")).render(<App />);
