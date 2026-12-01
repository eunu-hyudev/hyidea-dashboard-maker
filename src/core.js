/* HY IDEA DASHBOARD MAKER — 순수 로직 (개인정보 검사 · 마스킹 · 집계)
 * index.html 빌드 시 이 파일 내용이 그대로 인라인됩니다 (build.py).
 * 브라우저에서는 window.DMCore, node 테스트에서는 module.exports 로 사용.
 * 규칙을 고치려면 아래 VALUE_PATTERNS / NAME_KEYWORDS 만 수정하면 됩니다.
 */
(function (root) {
  "use strict";

  // ───────────── 1. 값 패턴 규칙 (위에서부터 순서대로 검사, 먼저 걸린 부분은 다음 규칙에서 제외) ─────────────
  function validRrnDate(yy, mm, dd, g) {
    var century = { "1": 1900, "2": 1900, "5": 1900, "6": 1900, "3": 2000, "4": 2000, "7": 2000, "8": 2000 }[g];
    if (!century) return false;
    var y = century + Number(yy), m = Number(mm), d = Number(dd);
    if (m < 1 || m > 12 || d < 1) return false;
    var dim = new Date(y, m, 0).getDate();
    return d <= dim;
  }
  function rrnChecksumOk(d13) {
    // 2020.10 이전 발급분만 검증번호 규칙을 따름 (이후 발급분은 임의번호라 불일치 가능)
    var w = [2, 3, 4, 5, 6, 7, 8, 9, 2, 3, 4, 5], s = 0;
    for (var i = 0; i < 12; i++) s += Number(d13[i]) * w[i];
    return (11 - (s % 11)) % 10 === Number(d13[12]);
  }
  function luhn(num) {
    var s = 0, alt = false;
    for (var i = num.length - 1; i >= 0; i--) {
      var n = Number(num[i]);
      if (alt) { n *= 2; if (n > 9) n -= 9; }
      s += n; alt = !alt;
    }
    return s % 10 === 0;
  }
  function stars(n) { return new Array(n + 1).join("*"); }

  var VALUE_PATTERNS = [
    {
      id: "rrn", label: "주민/외국인등록번호", level: "high",
      re: /(?<!\d)(\d{2})(\d{2})(\d{2})\s?-?\s?([1-8])(\d{6})(?!\d)/g,
      validate: function (m) { return validRrnDate(m[1], m[2], m[3], m[4]); },
      mask: function (m) { return m[1] + m[2] + m[3] + "-" + m[4] + "******"; }
    },
    {
      id: "card", label: "카드번호", level: "high",
      re: /(?<!\d)(\d{4})[- ]?(\d{4})[- ]?(\d{4})[- ]?(\d{4})(?!\d)/g,
      validate: function (m) { return luhn(m[1] + m[2] + m[3] + m[4]); },
      mask: function (m) { return m[1] + "-****-****-" + m[4]; }
    },
    {
      id: "mobile", label: "휴대전화", level: "high",
      re: /(?<!\d)(01[016789])[-. ]?(\d{3,4})[-. ]?(\d{4})(?!\d)/g,
      mask: function (m) { return m[1] + "-" + stars(m[2].length) + "-" + m[3]; }
    },
    {
      id: "tel", label: "유선전화", level: "caution",
      re: /(?<!\d)(02|0[3-6][1-5]|070)[-.)]\s?(\d{3,4})[-.](\d{4})(?!\d)/g,
      mask: function (m) { return m[1] + "-" + stars(m[2].length) + "-" + m[3]; }
    },
    {
      id: "email", label: "이메일", level: "high",
      re: /([A-Za-z0-9._%+-]+)@([A-Za-z0-9.-]+\.[A-Za-z]{2,})/g,
      mask: function (m) { return m[1].slice(0, 2) + stars(Math.max(1, m[1].length - 2)) + "@" + m[2]; }
    },
    {
      id: "account", label: "계좌번호(추정)", level: "caution",
      re: /(?<!\d)\d{2,6}-\d{2,6}-\d{1,7}(?:-\d{1,3})?(?!\d)/g,
      validate: function (m) { var n = m[0].replace(/\D/g, "").length; return n >= 10 && n <= 14; },
      mask: function (m) { var p = m[0].split("-"); return p.map(function (x, i) { return i === 0 ? x : stars(x.length); }).join("-"); }
    },
    {
      id: "passport", label: "여권번호", level: "caution",
      re: /(?<![A-Za-z0-9])([MSRODG])(\d{8}|\d{3}[A-Z]\d{4})(?![A-Za-z0-9])/g,
      mask: function (m) { return m[1] + stars(m[2].length); }
    },
    {
      id: "address", label: "상세주소", level: "caution",
      re: /[가-힣0-9]{1,12}(?:로|길)\s?\d{1,4}(?:-\d{1,4})?(?:\s*,?\s*\d{1,4}동)?(?:\s*\d{1,5}호)?|[가-힣]{1,10}[동리]\s?\d{1,5}(?:-\d{1,5})?\s?번지/g,
      mask: function (m) { return m[0].replace(/\d/g, "*"); }
    }
  ];

  // ───────────── 2. 컬럼명 키워드 규칙 ─────────────
  // nameOnly: 컬럼명만 걸렸을 때 등급. kind: 마스킹 방식
  var NAME_KEYWORDS = [
    { re: /주민|외국인\s?등록|resident/i, label: "주민번호 컬럼명", nameOnly: "high", kind: "generic" },
    { re: /여권|passport/i, label: "여권 컬럼명", nameOnly: "high", kind: "generic" },
    { re: /계좌|account_?no|bank_?acc/i, label: "계좌 컬럼명", nameOnly: "high", kind: "generic" },
    { re: /카드\s?번호|card_?no/i, label: "카드 컬럼명", nameOnly: "high", kind: "generic" },
    { re: /성명|이름|성함|^(full_?|student_?|emp_?|kor_?)?name$/i, label: "이름 컬럼명", nameOnly: "high", kind: "name" },
    { re: /학번|사번|교번|교직원\s?번호|수험\s?번호|student_?(id|no)|emp(loyee)?_?(id|no)/i, label: "식별번호 컬럼명", nameOnly: "high", kind: "identifier" },
    { re: /휴대|핸드폰|전화|연락처|phone|mobile|^tel/i, label: "연락처 컬럼명", nameOnly: "caution", kind: "generic" },
    { re: /이메일|e-?mail|메일\s?주소/i, label: "이메일 컬럼명", nameOnly: "caution", kind: "generic" },
    { re: /주소|address|거주지/i, label: "주소 컬럼명", nameOnly: "caution", kind: "address" },
    { re: /생년월일|생일|birth|dob/i, label: "생년월일 컬럼명", nameOnly: "caution", kind: "birth" }
  ];

  var SURNAMES = "김이박최정강조윤장임한오서신권황안송류유전홍고문양손배백허남심노하곽성차주우구민진지엄채원천방공현함변염여추도소석선설마길연위표명기반라왕금옥육인맹제모탁국어은편용예경봉사부가복태목형피두감음빈동온호범좌팽승간상갈시";

  var BLANK = "미상";

  function isBlank(v) { return v === null || v === undefined || String(v).trim() === ""; }
  function cellText(v) {
    if (v instanceof Date) return isNaN(v) ? "" : v.toISOString().slice(0, 10);
    return v === null || v === undefined ? "" : String(v);
  }

  // 문자열 하나에서 패턴 검출 (겹침 방지: 걸린 부분은 공백으로 치환 후 다음 규칙)
  function detectInText(text) {
    var hits = [], rest = text;
    for (var i = 0; i < VALUE_PATTERNS.length; i++) {
      var p = VALUE_PATTERNS[i];
      rest = rest.replace(p.re, function () {
        var m = Array.prototype.slice.call(arguments, 0, -2);
        if (p.validate && !p.validate(m)) return m[0];
        var extra = null;
        if (p.id === "rrn") extra = rrnChecksumOk(m[1] + m[2] + m[3] + m[4] + m[5]);
        hits.push({ id: p.id, match: m[0], masked: p.mask(m), checksum: extra });
        return stars(m[0].length).replace(/\*/g, " ");
      });
    }
    return hits;
  }

  function maskText(text) {
    var out = text;
    for (var i = 0; i < VALUE_PATTERNS.length; i++) {
      var p = VALUE_PATTERNS[i];
      out = out.replace(p.re, function () {
        var m = Array.prototype.slice.call(arguments, 0, -2);
        if (p.validate && !p.validate(m)) return m[0];
        return p.mask(m);
      });
    }
    return out;
  }

  function maskName(s) {
    s = s.trim();
    if (s.length <= 1) return "*";
    if (s.length === 2) return s[0] + "*";
    return s[0] + stars(s.length - 2) + s[s.length - 1];
  }

  // 컬럼 kind 별 마스킹
  function maskValue(v, kind) {
    if (isBlank(v)) return v;
    var s = cellText(v);
    if (kind === "name") return maskName(s);
    if (kind === "identifier") return s.length <= 2 ? "**" : s.slice(0, 2) + stars(s.length - 2);
    if (kind === "birth") {
      var y = s.match(/(19|20)\d{2}/);
      return y ? y[0] + "-**-**" : stars(s.length);
    }
    if (kind === "address") {
      var parts = s.trim().split(/\s+/);
      return parts.length <= 2 ? parts[0] + " ***" : parts.slice(0, 2).join(" ") + " ***";
    }
    var masked = maskText(s);
    return masked;
  }

  function looksLikeNameColumn(values) {
    var n = 0, hit = 0, uniq = new Set();
    for (var i = 0; i < values.length; i++) {
      if (isBlank(values[i])) continue;
      var s = cellText(values[i]).trim();
      n++; uniq.add(s);
      if (/^[가-힣]{2,4}$/.test(s) && SURNAMES.indexOf(s[0]) >= 0) hit++;
    }
    if (n < 5) return null;
    var ratio = hit / n, distinct = uniq.size / n;
    if (ratio >= 0.7 && distinct >= 0.5) return { ratio: ratio, distinct: distinct };
    return null;
  }

  /**
   * 개인정보 검사
   * @param {string[]} columns
   * @param {object[]} rows  {컬럼: 값}
   * @returns {object[]} 컬럼별 결과 {col, level:'high'|'caution'|'none', kind, reasons[], counts{}, samples[], nonEmpty}
   */
  function scanPII(columns, rows) {
    return columns.map(function (col) {
      var counts = {}, samples = [], nonEmpty = 0, values = [], checksumOk = 0;
      for (var r = 0; r < rows.length; r++) {
        var v = rows[r][col];
        if (isBlank(v)) continue;
        nonEmpty++;
        values.push(v);
        var hits = detectInText(cellText(v));
        for (var h = 0; h < hits.length; h++) {
          counts[hits[h].id] = (counts[hits[h].id] || 0) + 1;
          if (hits[h].checksum) checksumOk++;
          if (samples.length < 3) samples.push(hits[h].masked);
        }
      }
      var level = "none", kind = "generic", reasons = [];
      function raise(l) { if (l === "high" || (l === "caution" && level === "none")) level = l; }

      VALUE_PATTERNS.forEach(function (p) {
        if (!counts[p.id]) return;
        var c = counts[p.id];
        var txt = p.label + " " + c.toLocaleString() + "건";
        if (p.id === "rrn" && checksumOk) txt += " (검증번호 일치 " + checksumOk.toLocaleString() + ")";
        reasons.push(txt);
        // 주의 등급 패턴도 값의 30% 이상에서 나오면 높음으로 올림
        raise(p.level === "high" || c / nonEmpty >= 0.3 ? "high" : "caution");
      });

      var nameHit = null;
      for (var k = 0; k < NAME_KEYWORDS.length; k++) {
        if (NAME_KEYWORDS[k].re.test(col)) { nameHit = NAME_KEYWORDS[k]; break; }
      }
      if (nameHit) {
        reasons.unshift(nameHit.label);
        kind = nameHit.kind;
        raise(level !== "none" ? "high" : nameHit.nameOnly);
      }

      var nl = looksLikeNameColumn(values);
      if (nl) {
        reasons.push("이름 형태 값 " + Math.round(nl.ratio * 100) + "%");
        if (kind === "generic" && !Object.keys(counts).length) kind = "name";
        raise(nameHit && nameHit.kind === "name" ? "high" : "caution");
        if (samples.length === 0) {
          values.slice(0, 3).forEach(function (v) { samples.push(maskName(cellText(v))); });
        }
      }
      if (samples.length === 0 && level !== "none" && kind !== "generic") {
        values.slice(0, 3).forEach(function (v) { samples.push(maskValue(v, kind)); });
      }
      return { col: col, level: level, kind: kind, reasons: reasons, counts: counts, samples: samples, nonEmpty: nonEmpty };
    });
  }

  function defaultAction(level) { return level === "high" ? "exclude" : level === "caution" ? "mask" : "keep"; }

  // 조치 적용: actions {col: 'exclude'|'mask'|'ignore'|'keep'}
  function applyActions(columns, rows, scan, actions) {
    var kinds = {};
    scan.forEach(function (s) { kinds[s.col] = s.kind; });
    var keepCols = columns.filter(function (c) { return actions[c] !== "exclude"; });
    var maskCols = keepCols.filter(function (c) { return actions[c] === "mask"; });
    var out = rows.map(function (r) {
      var o = {};
      for (var i = 0; i < keepCols.length; i++) o[keepCols[i]] = r[keepCols[i]];
      for (var j = 0; j < maskCols.length; j++) o[maskCols[j]] = maskValue(r[maskCols[j]], kinds[maskCols[j]]);
      return o;
    });
    return { columns: keepCols, rows: out };
  }

  // ───────────── 3. 컬럼 프로파일 ─────────────
  var YEAR_NAME_RE = /(연도|년도|학년도|year)/i;
  function toNum(v) {
    if (typeof v === "number") return isFinite(v) ? v : null;
    if (isBlank(v) || v instanceof Date) return null;
    var s = String(v).replace(/,/g, "").trim();
    if (!/^[-+]?\d*\.?\d+(e[-+]?\d+)?$/i.test(s)) return null;
    var n = Number(s);
    return isFinite(n) ? n : null;
  }
  function toKey(v) { return isBlank(v) ? BLANK : cellText(v).trim(); }

  function profileColumns(columns, rows) {
    return columns.map(function (col) {
      var n = 0, num = 0, uniq = new Set(), maxLen = 0, yearLike = 0;
      for (var i = 0; i < rows.length; i++) {
        var v = rows[i][col];
        if (isBlank(v)) continue;
        n++;
        var nv = toNum(v);
        if (nv !== null) { num++; if (nv === Math.round(nv) && nv >= 1950 && nv <= 2100) yearLike++; }
        var k = toKey(v);
        if (uniq.size <= 5000) uniq.add(k);
        if (k.length > maxLen) maxLen = k.length;
      }
      var numeric = n > 0 && num / n >= 0.9;
      // 연도형: 이름에 연도/년도/year 가 있거나, 값 90% 이상이 1950~2100 정수 (범주 2~40개)
      var isYear = uniq.size >= 2 && uniq.size <= 40 &&
        (YEAR_NAME_RE.test(col) ? (n > 0 && (num / n >= 0.9 || yearLike / n >= 0.5)) : (n > 0 && yearLike / n >= 0.9));
      return { col: col, nonEmpty: n, numeric: numeric, cardinality: uniq.size, maxLen: maxLen, isYear: isYear };
    });
  }

  // 대시보드냥 규칙: 범주 ≤7 → 도넛, 많거나 라벨 길면 → 가로 막대
  function recommendType(p) {
    if (p.cardinality <= 7 && p.maxLen <= 12) return "donut";
    if (p.cardinality <= 10 && p.maxLen <= 6) return "bar";
    return "hbar";
  }

  // 연구 메뉴 구성: 분류별 도넛/가로막대 + (연도 컬럼이 있으면) 연도 추이 영역 + (분류 2개 이상이면) 교차 히트맵
  function autoCharts(profiles, rowCount) {
    var stamp = Date.now().toString(36);
    var mk = function (i, o) {
      return Object.assign({ id: "c" + stamp + i, group: "", measure: "count", valueCol: "", topN: 0, sort: "desc" }, o);
    };
    var cands = profiles.filter(function (p) {
      return !p.numeric && !p.isYear && p.cardinality >= 2 && p.cardinality <= 60 && p.cardinality < Math.max(3, rowCount * 0.5);
    });
    cands.sort(function (a, b) { return a.cardinality - b.cardinality; });
    var years = profiles.filter(function (p) { return p.isYear; });
    var out = cands.slice(0, years.length ? 3 : 4).map(function (p, i) {
      var type = recommendType(p);
      return mk(i, { title: p.col + "별 현황", type: type, x: p.col, topN: type === "hbar" ? 15 : 0 });
    });
    if (years.length) {
      var y = years[0];
      out.push(mk(10, { title: y.col + " 추이", type: "area", x: y.col, sort: "label", wide: true }));
    }
    var small = cands.filter(function (p) { return p.cardinality <= 15; });
    if (small.length >= 2) {
      var g = small[0], x = small[small.length - 1];
      out.push(mk(11, { title: x.col + " × " + g.col + " 교차 현황", type: "heatmap", x: x.col, group: g.col, wide: true }));
    }
    return out;
  }

  // ───────────── 4. 필터 · 집계 ─────────────
  function applyFilters(rows, filters) {
    var act = (filters || []).filter(function (f) { return f.col && f.value !== "" && f.value !== undefined; });
    if (!act.length) return rows;
    return rows.filter(function (r) {
      for (var i = 0; i < act.length; i++) if (toKey(r[act[i].col]) !== act[i].value) return false;
      return true;
    });
  }

  function cmpLabel(a, b) { return String(a).localeCompare(String(b), "ko", { numeric: true }); }

  // 값 계산 방식: count 건수 · sum 합계 · avg 평균 · median 중앙값 · max 최대 · min 최소
  // 중앙값·최대·최소는 실제 한 사람의 값이 그대로 나오므로, 숫자 값이 STAT_MIN_N건 미만인 칸은 숨김(null)
  var STAT_MIN_N = 3;
  var MEASURE_NAMES = { count: "건수", sum: "합계", avg: "평균", median: "중앙값", max: "최대", min: "최소" };
  var PICK_MEASURES = ["median", "max", "min"];
  function entryValue(e, measure) {
    if (measure === "sum") return e.sum;
    if (measure === "avg") return e.n ? e.sum / e.n : 0;
    if (PICK_MEASURES.indexOf(measure) >= 0) {
      if (e.n < STAT_MIN_N) return null;
      if (measure === "max") return e.mx;
      if (measure === "min") return e.mn;
      var v = e.vals.slice().sort(function (a, b) { return a - b; }), h = v.length >> 1;
      return v.length % 2 ? v[h] : (v[h - 1] + v[h]) / 2;
    }
    return e.count;
  }
  // 정렬용: 숨김(null) 칸은 맨 뒤로
  function sortValue(e, measure) { var v = entryValue(e, measure); return v === null ? -Infinity : v; }
  function cmpDesc(a, b) { var x = b, y = a; return x === y ? 0 : x === -Infinity ? -1 : y === -Infinity ? 1 : x - y; }
  function newEntry() { return { count: 0, sum: 0, n: 0, mn: Infinity, mx: -Infinity, vals: [], ex: {} }; }
  function addTo(e, num) {
    e.count++;
    if (num !== null) { e.sum += num; e.n++; e.vals.push(num); if (num < e.mn) e.mn = num; if (num > e.mx) e.mx = num; }
  }
  function merge(into, e) {
    into.count += e.count; into.sum += e.sum; into.n += e.n;
    for (var vi = 0; vi < e.vals.length; vi++) into.vals.push(e.vals[vi]);
    if (e.mn < into.mn) into.mn = e.mn; if (e.mx > into.mx) into.mx = e.mx;
    Object.keys(e.ex || {}).forEach(function (c) {
      var t = into.ex[c] || (into.ex[c] = { sum: 0, n: 0 });
      t.sum += e.ex[c].sum; t.n += e.ex[c].n;
    });
  }
  // 복합차트(두번째 값)·산점도(x,y)용 추가 숫자 컬럼 누적
  function addEx(e, col, v) {
    if (v === null) return;
    var t = e.ex[col] || (e.ex[col] = { sum: 0, n: 0 });
    t.sum += v; t.n++;
  }
  function exAvg(e, col) { var t = e.ex[col]; return t && t.n ? t.sum / t.n : null; }
  function exSum(e, col) { var t = e.ex[col]; return t ? t.sum : 0; }
  var SCATTER_MIN_N = 3; // 산점도: 3건 미만 분류는 개인 값 노출 방지를 위해 점을 그리지 않음
  function round(v) { return v === null || v === undefined ? null : Math.round(v * 100) / 100; }

  /**
   * cfg: {x, group, measure:'count'|'sum'|'avg', valueCol, topN, sort:'desc'|'asc'|'label'}
   * 반환: {kind:'1d', items:[{name,value,count}]} 또는 {kind:'stack', rows:[{name, [cat]:v}], cats:[]}
   *       + rowCount(집계 대상 행 수), countSum(검증용: 각 항목 count 합)
   */
  function aggregate(rows, cfg) {
    var measure = cfg.measure || "count";
    var needNum = measure !== "count" || ((cfg.measures || []).length > 1 && !!cfg.valueCol);
    var map = new Map();
    var groupTotals = new Map();
    var exCols = [];
    var useCombo = cfg.type === "combo" && cfg.measure2 && (cfg.measure2 === "share" || cfg.valueCol2);
    var useScatter = cfg.type === "scatter" && cfg.sx && cfg.sy;
    if (useCombo && cfg.measure2 !== "share") exCols.push(cfg.valueCol2);
    if (useScatter) { exCols.push(cfg.sx); if (cfg.sy !== cfg.sx) exCols.push(cfg.sy); }
    for (var i = 0; i < rows.length; i++) {
      var r = rows[i];
      var k = toKey(r[cfg.x]);
      var num = needNum ? toNum(r[cfg.valueCol]) : null;
      var e = map.get(k);
      if (!e) { e = newEntry(); e.groups = new Map(); map.set(k, e); }
      addTo(e, num);
      for (var xc = 0; xc < exCols.length; xc++) addEx(e, exCols[xc], toNum(r[exCols[xc]]));
      if (cfg.group) {
        var g = toKey(r[cfg.group]);
        var ge = e.groups.get(g);
        if (!ge) { ge = newEntry(); e.groups.set(g, ge); }
        addTo(ge, num);
        var gt = groupTotals.get(g) || newEntry();
        addTo(gt, num); groupTotals.set(g, gt);
      }
    }

    var keys = Array.from(map.keys());
    // 상위 N 선정은 항상 값 기준 내림차순
    keys.sort(function (a, b) { return cmpDesc(sortValue(map.get(a), measure), sortValue(map.get(b), measure)) || cmpLabel(a, b); });
    var topN = Number(cfg.topN) || 0;
    var entries = keys.map(function (k) { return { name: k, e: map.get(k) }; });
    if (topN > 0 && entries.length > topN) {
      var rest = entries.slice(topN), other = newEntry(); other.groups = new Map();
      rest.forEach(function (x) {
        merge(other, x.e);
        x.e.groups.forEach(function (ge, g) {
          var o = other.groups.get(g) || newEntry(); merge(o, ge); other.groups.set(g, o);
        });
      });
      entries = entries.slice(0, topN);
      entries.push({ name: "기타(" + rest.length + "개)", e: other, isOther: true });
    }

    var sort = cfg.sort || "desc";
    var head = entries.filter(function (x) { return !x.isOther; });
    var tail = entries.filter(function (x) { return x.isOther; });
    if (sort === "asc") head.sort(function (a, b) { return -cmpDesc(sortValue(a.e, measure), sortValue(b.e, measure)) || cmpLabel(a.name, b.name); });
    else if (sort === "label") head.sort(function (a, b) { return cmpLabel(a.name, b.name); });
    entries = head.concat(tail);

    var countSum = entries.reduce(function (s, x) { return s + x.e.count; }, 0);
    var base = { rowCount: rows.length, countSum: countSum, measure: measure, valueCol: cfg.valueCol || "", hidden: 0 };
    var hv = function (v) { if (v === null) base.hidden++; return v; };

    // 여러 값 함께 보기: 한 숫자 열의 합계·평균·중앙값… 을 계열(색)로 나란히. 묶어 보기 대신 쓰임
    var multi = (cfg.measures || []).filter(function (m, i, a) { return MEASURE_NAMES[m] && a.indexOf(m) === i; });
    if (multi.length >= 2 && !cfg.group && cfg.valueCol) {
      var mcats = multi.map(function (m) { return MEASURE_NAMES[m]; });
      var mrows = entries.map(function (x) {
        var o = { name: x.name };
        multi.forEach(function (m, j) { o[mcats[j]] = round(hv(entryValue(x.e, m))); });
        return o;
      });
      return Object.assign(base, { kind: "stack", multi: multi, rows: mrows, cats: mcats });
    }

    if (!cfg.group) {
      var res1 = Object.assign(base, {
        kind: "1d",
        items: entries.map(function (x) { return { name: x.name, value: round(hv(entryValue(x.e, measure))), count: x.e.count }; })
      });
      if (useCombo) {
        res1.measure2 = cfg.measure2; res1.valueCol2 = cfg.measure2 === "share" ? "" : cfg.valueCol2;
        entries.forEach(function (x, j) {
          var v2 = cfg.measure2 === "share" ? (rows.length ? x.e.count / rows.length * 100 : 0)
            : cfg.measure2 === "sum" ? exSum(x.e, cfg.valueCol2) : exAvg(x.e, cfg.valueCol2);
          res1.items[j].value2 = v2 === null ? null : round(v2);
        });
      }
      if (useScatter) {
        res1.sx = cfg.sx; res1.sy = cfg.sy; res1.suppressed = 0;
        res1.points = [];
        entries.forEach(function (x) {
          var px = exAvg(x.e, cfg.sx), py = exAvg(x.e, cfg.sy);
          if (px === null || py === null) return;
          if (x.e.count < SCATTER_MIN_N) { res1.suppressed++; return; }
          res1.points.push({ name: x.name, x: round(px), y: round(py), count: x.e.count });
        });
      }
      return res1;
    }

    // 그룹(누적) — 그룹 범주는 상위 6개 + 기타
    var gkeys = Array.from(groupTotals.keys());
    gkeys.sort(function (a, b) { return cmpDesc(sortValue(groupTotals.get(a), measure), sortValue(groupTotals.get(b), measure)) || cmpLabel(a, b); });
    if (cfg.type === "heatmap") gkeys.sort(cmpLabel); // 히트맵 열은 이름(숫자)순
    var MAXG = cfg.type === "heatmap" ? 12 : 6, cats = gkeys.slice(0, MAXG), restG = gkeys.slice(MAXG);
    var otherName = restG.length ? "기타(" + restG.length + "개)" : null;
    if (otherName) cats.push(otherName);
    var srows = entries.map(function (x) {
      var o = { name: x.name };
      cats.forEach(function (c) { o[c] = PICK_MEASURES.indexOf(measure) >= 0 || measure === "avg" ? null : 0; });
      var otherE = newEntry();
      x.e.groups.forEach(function (ge, g) {
        if (restG.indexOf(g) >= 0) merge(otherE, ge);
        else o[g] = round(hv(entryValue(ge, measure)));
      });
      if (otherName) o[otherName] = round(hv(entryValue(otherE, measure)));
      o.__total = round(entryValue(x.e, measure));
      return o;
    });
    return Object.assign(base, { kind: "stack", rows: srows, cats: cats });
  }

  function kpiValue(rows, kpi) {
    if (!kpi || kpi.measure === "count" || !kpi.col) return rows.length;
    var e = newEntry();
    for (var i = 0; i < rows.length; i++) addTo(e, toNum(rows[i][kpi.col]));
    var v = entryValue(e, kpi.measure);
    return v === null ? null : round(v);
  }

  // 내보내기 직전 최종 점검: 내보낼 JSON 안 문자열에 개인정보 패턴이 남았는지
  function scanExportPayload(obj) {
    var found = [];
    (function walk(v) {
      if (v === null || v === undefined) return;
      if (typeof v === "string") {
        detectInText(v).forEach(function (h) { if (found.length < 20) found.push(h.masked); });
      } else if (Array.isArray(v)) v.forEach(walk);
      else if (typeof v === "object") Object.keys(v).forEach(function (k) { walk(k); walk(v[k]); });
    })(obj);
    return found;
  }

  /**
   * 내보내기 최종 점검 (앱의 내보내기 확인 창 + 내보낸 HTML이 열릴 때 같이 사용)
   * payload: 내보낼 데이터 {title, note, kpis, charts:[{title,res}]}
   * pageText: (선택) 화면에 그려진 글자 전체 — 내보낸 페이지에서 '다시 검사' 할 때
   * 반환: {hits:[{label, masked, where}], nameLike:[차트 제목], checks:[검사 항목 이름]}
   */
  function exportCheck(payload, pageText) {
    var hits = [], labelOf = {};
    VALUE_PATTERNS.forEach(function (p) { labelOf[p.id] = p.label; });
    function scanStr(str, where) {
      detectInText(String(str)).forEach(function (h) {
        if (hits.length < 50) hits.push({ label: labelOf[h.id], masked: h.masked, where: where });
      });
    }
    function walk(v, where) {
      if (v === null || v === undefined) return;
      if (typeof v === "string") scanStr(v, where);
      else if (Array.isArray(v)) v.forEach(function (x) { walk(x, where); });
      else if (typeof v === "object") Object.keys(v).forEach(function (k) { scanStr(k, where); walk(v[k], where); });
    }
    walk({ title: payload.title, note: payload.note, filterText: payload.filterText }, "제목·설명");
    walk(payload.kpis || [], "KPI 카드");
    var nameLike = [];
    (payload.charts || []).forEach(function (c) {
      walk(c.title, "차트 '" + c.title + "'");
      walk(c.res, "차트 '" + c.title + "'");
      var r = c.res || {};
      var labels = r.kind === "stack" ? r.rows.map(function (x) { return x.name; }).concat(r.cats)
        : (r.items || []).map(function (x) { return x.name; }).concat((r.points || []).map(function (x) { return x.name; }));
      if (looksLikeNameColumn(labels)) nameLike.push(c.title);
    });
    if (pageText) scanStr(pageText, "화면에 보이는 글자");
    var checks = VALUE_PATTERNS.map(function (p) { return p.label; }).concat(["이름 형태(성+2~3자)"]);
    return { hits: hits, nameLike: nameLike, checks: checks };
  }

  // ───────────── 5. 시트 → 행 ─────────────
  // aoa: 2차원 배열. 헤더 행 자동 인식 = 앞 10행 중 비어있지 않은 문자열 셀이 가장 많은 행
  function guessHeaderRow(aoa) {
    var best = 0, bestScore = -1;
    for (var i = 0; i < Math.min(10, aoa.length); i++) {
      var row = aoa[i] || [], score = 0;
      for (var j = 0; j < row.length; j++) if (typeof row[j] === "string" && row[j].trim() !== "" && toNum(row[j]) === null) score++;
      if (score > bestScore) { best = i; bestScore = score; }
    }
    return best;
  }

  function aoaToRows(aoa, headerRow) {
    var header = aoa[headerRow] || [];
    var width = 0;
    for (var i = headerRow; i < aoa.length; i++) width = Math.max(width, (aoa[i] || []).length);
    var seen = {}, columns = [];
    for (var c = 0; c < width; c++) {
      var name = isBlank(header[c]) ? "열" + (c + 1) : cellText(header[c]).trim().replace(/\s+/g, " ");
      if (seen[name]) { seen[name]++; name = name + "_" + seen[name]; } else seen[name] = 1;
      columns.push(name);
    }
    var rows = [];
    for (var r = headerRow + 1; r < aoa.length; r++) {
      var src = aoa[r] || [], empty = true, o = {};
      for (var k = 0; k < width; k++) {
        var v = src[k];
        if (v instanceof Date) v = cellText(v);
        if (!isBlank(v)) empty = false;
        o[columns[k]] = v === undefined ? null : v;
      }
      if (!empty) rows.push(o);
    }
    // 완전히 빈 컬럼(헤더도 없음)은 제거
    columns = columns.filter(function (col) {
      if (!/^열\d+$/.test(col)) return true;
      return rows.some(function (r) { return !isBlank(r[col]); });
    });
    return { columns: columns, rows: rows };
  }

  var api = {
    VALUE_PATTERNS: VALUE_PATTERNS, NAME_KEYWORDS: NAME_KEYWORDS, BLANK: BLANK,
    detectInText: detectInText, maskText: maskText, maskValue: maskValue, maskName: maskName,
    scanPII: scanPII, defaultAction: defaultAction, applyActions: applyActions,
    profileColumns: profileColumns, SCATTER_MIN_N: SCATTER_MIN_N, STAT_MIN_N: STAT_MIN_N, MEASURE_NAMES: MEASURE_NAMES, PICK_MEASURES: PICK_MEASURES, recommendType: recommendType, autoCharts: autoCharts,
    applyFilters: applyFilters, aggregate: aggregate, kpiValue: kpiValue, toNum: toNum, toKey: toKey,
    scanExportPayload: scanExportPayload, exportCheck: exportCheck, guessHeaderRow: guessHeaderRow, aoaToRows: aoaToRows,
    rrnChecksumOk: rrnChecksumOk, luhn: luhn
  };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.DMCore = api;
})(typeof window !== "undefined" ? window : this);
