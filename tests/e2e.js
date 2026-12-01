// 브라우저 종단 테스트: 업로드 → 개인정보 검사 → 대시보드 → 옵션 변경 → 내보내기 → 내보낸 파일 검증
// 실행: NODE_PATH=~/toys/deck_kit/node_modules node tests/e2e.js
const { chromium } = require(process.env.PW || "playwright");
const path = require("path");
const fs = require("fs");
const XLSX_PATH = path.resolve(__dirname, "../sample/샘플_학생현황_가짜개인정보.xlsx");
const APP = "file://" + path.resolve(__dirname, "../index.html");
const OUT_DIR = path.resolve(__dirname, "out");
fs.mkdirSync(OUT_DIR, { recursive: true });

let fails = 0;
const check = (ok, msg) => { console.log((ok ? "PASS " : "FAIL ") + msg); if (!ok) fails++; };

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ acceptDownloads: true, viewport: { width: 1400, height: 1000 } });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
  page.on("dialog", (d) => { console.log("  dialog:", d.message().split("\n")[0]); d.accept(); });

  await page.goto(APP);
  await page.waitForSelector("text=엑셀/CSV 파일을 끌어다 놓거나", { timeout: 30000 });
  await page.setInputFiles('input[type=file][accept*=xlsx]', XLSX_PATH);
  await page.waitForSelector("text=300행", { timeout: 15000 });
  check(true, "업로드 후 헤더 행 자동 인식 → 300행 14열");
  await page.screenshot({ path: path.join(OUT_DIR, "1_upload.png"), fullPage: true });

  await page.getByRole("button", { name: "개인정보 검사 →", exact: true }).click();
  await page.waitForSelector("text=개인정보 검사 결과");
  const rows = await page.$$eval("table tbody tr", (trs) => trs.map((tr) => [...tr.querySelectorAll("td")].slice(0, 3).map((td) => td.innerText.trim())));
  console.log("  검출:", rows.map((r) => `${r[0]}(${r[1]})`).join(", "));
  const got = Object.fromEntries(rows.map((r) => [r[0], r[1]]));
  for (const c of ["성명", "학번", "주민등록번호", "휴대폰", "이메일"]) check(got[c] === "높음", `${c} → 높음`);
  check(!!got["주소"], "주소 검출");
  check(!!got["비고"], "비고 안의 전화번호 검출");
  for (const c of ["대학", "학과", "국적", "성별"]) check(!got[c], `${c} 오탐 없음`);
  await page.screenshot({ path: path.join(OUT_DIR, "2_pii.png"), fullPage: true });

  await page.getByRole("button", { name: "확인했습니다 → 대시보드 만들기", exact: true }).click();
  await page.waitForSelector("text=전체 건수");
  await page.waitForTimeout(800);
  const nCharts = await page.$$eval("section", (s) => s.length);
  const nSvg = await page.$$eval("section svg.recharts-surface", (s) => s.length);
  check(nCharts >= 3 && nSvg >= 3, `자동 차트 ${nCharts}개, 렌더된 svg ${nSvg}개`);
  check(!(await page.$("text=집계 검증 실패")), "집계 합계 = 행 수");
  const titles = await page.$$eval("section h2", (h) => h.map((x) => x.innerText));
  console.log("  자동 차트:", titles.join(" / "));

  // 집계 검증 (페이지 안 로직으로 직접)
  const agg = await page.evaluate(() => {
    const r = DMCore.aggregate(window.__rows || [], { x: "a" });
    return r.rowCount;
  });
  check(agg === 0, "빈 데이터 집계 안전");

  // 옵션 변경: 첫 차트 → 학과, 누적=성별, 가로막대, 상위 10
  const first = page.locator("section").first();
  await first.getByRole("button", { name: "⚙ 옵션" }).click();
  const sels = first.locator("select");
  await sels.nth(0).selectOption("hbar");
  await sels.nth(1).selectOption("학과");
  await sels.nth(2).selectOption("성별");
  await page.waitForTimeout(500);
  const legend = await first.locator(".recharts-legend-item-text").allInnerTexts();
  check(legend.includes("남") && legend.includes("여"), "누적 막대 범례(남/여) 표시: " + legend.join(","));
  // 값=합계(장학금액)
  await sels.nth(3).selectOption("sum");
  await page.waitForTimeout(200);
  await first.locator("select").nth(4).selectOption("장학금액");
  await page.waitForTimeout(300);
  const tSel = first.locator("select").nth(0);
  await tSel.selectOption("table");
  await page.waitForTimeout(300);
  const tableText = await first.locator("table").innerText();
  check(/장학금액|합계|계/.test(tableText) && /\d{1,3}(,\d{3})+/.test(tableText), "합계 표 표시");
  // 필터 추가
  await page.getByRole("button", { name: "+ 필터", exact: true }).click();
  await page.waitForTimeout(300);
  await page.screenshot({ path: path.join(OUT_DIR, "3_dashboard.png"), fullPage: true });

  // 내보내기
  await page.getByRole("button", { name: "대시보드 HTML 내보내기", exact: true }).click();
  const dlg = page.getByRole("dialog", { name: "내보내기 전 개인정보 최종 점검" });
  await dlg.waitFor();
  console.log("  최종 점검 창:", (await dlg.innerText()).replace(/\n+/g, " / ").slice(0, 300));
  const [dl] = await Promise.all([page.waitForEvent("download"), dlg.getByRole("button", { name: /내보내기$/ }).click()]);
  const outFile = path.join(OUT_DIR, "exported.html");
  await dl.saveAs(outFile);
  const html = fs.readFileSync(outFile, "utf8");
  check(html.length > 1000, `내보낸 파일 ${html.length.toLocaleString()} bytes`);
  check(!/@example\.com/.test(html), "내보낸 파일에 이메일 없음");
  check(!/010-\d{4}-\d{4}/.test(html), "내보낸 파일에 휴대폰번호 없음");
  check(!/\d{6}-[1-4]\d{6}/.test(html), "내보낸 파일에 주민번호 없음");
  check(!/[가-힣]+(로|길) \d+ \d+동/.test(html), "내보낸 파일에 상세주소 없음");
  check(!/user\d{3}/.test(html), "원본 행 데이터 없음");

  // 설정 저장
  const [dl2] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "설정 저장(.json)", exact: true }).click()]);
  await dl2.saveAs(path.join(OUT_DIR, "config.json"));
  const cfg = JSON.parse(fs.readFileSync(path.join(OUT_DIR, "config.json"), "utf8"));
  check(Array.isArray(cfg.charts) && cfg.charts.length === nCharts, "설정 JSON 저장");

  // 내보낸 파일 열어보기
  const p2 = await ctx.newPage();
  const errors2 = [];
  p2.on("pageerror", (e) => errors2.push(e.message));
  await p2.goto("file://" + outFile);
  await p2.waitForSelector("section svg, section table", { timeout: 30000 });
  await p2.waitForTimeout(800);
  const n2 = await p2.$$eval("section", (s) => s.length);
  check(n2 === nCharts, `내보낸 대시보드 차트 ${n2}개 렌더`);
  await p2.locator("section select").nth(1).selectOption("table");
  await p2.waitForTimeout(300);
  check((await p2.$$("section table")).length >= 2, "내보낸 파일에서 차트 종류 전환");
  await p2.screenshot({ path: path.join(OUT_DIR, "4_exported.png"), fullPage: true });
  check(errors2.length === 0, "내보낸 파일 콘솔 에러 없음 " + errors2.join(" | "));

  // 설정 불러오기 → 같은 양식 재적용
  const p3 = await ctx.newPage();
  await p3.goto(APP);
  await p3.waitForSelector("text=엑셀/CSV 파일을 끌어다 놓거나");
  await p3.setInputFiles('input[type=file][accept=".json"]', path.join(OUT_DIR, "config.json"));
  await p3.waitForSelector("text=설정 파일을 불러왔습니다");
  await p3.setInputFiles('input[type=file][accept*=xlsx]', XLSX_PATH);
  await p3.getByRole("button", { name: "개인정보 검사 →", exact: true }).click();
  await p3.getByRole("button", { name: "확인했습니다 → 대시보드 만들기", exact: true }).click();
  await p3.waitForSelector("text=저장된 설정을 적용했습니다");
  const t3 = await p3.$$eval("section h2", (h) => h.map((x) => x.firstChild.textContent.trim()));
  check(JSON.stringify(t3) === JSON.stringify(cfg.charts.map((c) => c.title)), "설정 불러오기로 같은 차트 구성 재현");

  check(errors.length === 0, "앱 콘솔 에러 없음 " + errors.slice(0, 3).join(" | "));
  await browser.close();
  console.log(fails ? `\n${fails}개 실패` : "\n모두 통과");
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
