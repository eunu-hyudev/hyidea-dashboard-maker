// 새 차트 6종(도넛·가로막대·연도추이·복합·산점도·히트맵) 렌더 + 내보내기 개인정보 검사
// 실행: PW=~/toys/survey-gamified-next/node_modules/playwright node tests/charts.js
const { chromium } = require(process.env.PW || "playwright");
const path = require("path");
const fs = require("fs");
const XLSX_PATH = path.resolve(__dirname, "../sample/샘플_학생현황_가짜개인정보.xlsx");
const APP = "file://" + path.resolve(__dirname, "../index.html");
const OUT = path.resolve(__dirname, "out");
fs.mkdirSync(OUT, { recursive: true });
let fails = 0;
const check = (ok, msg) => { console.log((ok ? "PASS " : "FAIL ") + msg); if (!ok) fails++; };

const CHARTS = [
  { title: "대학별 학생 구성", type: "donut", x: "대학" },
  { title: "학과별 학생 수 (상위 10)", type: "hbar", x: "학과", topN: 10 },
  { title: "입학년도별 추이", type: "area", x: "입학년도", sort: "label", wide: true },
  { title: "입학년도 × 대학 누적 추이", type: "area", x: "입학년도", group: "대학", sort: "label" },
  { title: "대학별 인원과 평균 장학금", type: "combo", x: "대학", measure2: "avg", valueCol2: "장학금액" },
  { title: "학과별 학년 vs 장학금 (평균)", type: "scatter", x: "학과", sx: "학년", sy: "장학금액" },
  { title: "대학 × 학년 교차 현황", type: "heatmap", x: "대학", group: "학년", wide: true },
].map((c, i) => Object.assign({ id: "t" + i, group: "", measure: "count", valueCol: "", topN: 0, sort: "desc" }, c));

(async () => {
  const cfgPath = path.join(OUT, "showcase_config.json");
  fs.writeFileSync(cfgPath, JSON.stringify({ version: 1, title: "학생현황 대시보드 (연구 메뉴 스타일)", charts: CHARTS, filters: [], kpis: [{ col: "장학금액", measure: "sum" }, { col: "장학금액", measure: "avg" }] }));
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ acceptDownloads: true, viewport: { width: 1440, height: 1000 } });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
  page.on("dialog", (d) => d.accept());

  await page.goto(APP);
  await page.waitForSelector("text=엑셀/CSV 파일을 끌어다 놓거나", { timeout: 30000 });
  await page.screenshot({ path: path.join(OUT, "n0_upload.png") });
  await page.setInputFiles('input[type=file][accept=".json"]', cfgPath);
  await page.setInputFiles('input[type=file][accept*=xlsx]', XLSX_PATH);
  await page.getByRole("button", { name: "개인정보 검사 →", exact: true }).click();
  await page.getByRole("button", { name: "확인했습니다 → 대시보드 만들기", exact: true }).click();
  await page.waitForSelector("text=저장된 설정을 적용했습니다");
  await page.waitForTimeout(1500);
  const secs = page.locator("section");
  check((await secs.count()) === CHARTS.length, `차트 ${await secs.count()}개 적용`);

  const sec = (i) => secs.nth(i);
  check(await sec(0).locator("text=총계").count() > 0 && await sec(0).locator(".recharts-pie-sector").count() >= 2, "도넛: 조각 + 가운데 총계");
  check(/\(\d+\.\d%\)/.test(await sec(1).locator(".recharts-label-list").first().innerHTML()) || /%\)/.test(await sec(1).innerText()), "가로 막대: 값+비율 라벨");
  check(await sec(1).locator("text=기타(").count() > 0, "가로 막대: 상위 10 + 기타");
  check(await sec(2).locator(".recharts-area-area").count() === 1 && await sec(2).locator("linearGradient").count() === 1, "연도 추이: 그라데이션 영역");
  check(await sec(3).locator(".recharts-area-area").count() >= 3, "연도×대학 누적 영역 " + await sec(3).locator(".recharts-area-area").count() + "겹");
  check(await sec(4).locator(".recharts-bar-rectangle").count() >= 3 && await sec(4).locator(".recharts-line-curve").count() === 1
        && await sec(4).locator(".recharts-yAxis").count() === 2, "복합: 막대 + 선 + 보조축");
  const pts = await sec(5).locator(".recharts-scatter-symbol").count();
  check(pts >= 5, `산점도: 점 ${pts}개`);
  const cells = await sec(6).locator("td[title]").count();
  check(cells >= 12, `히트맵: 셀 ${cells}개`);
  // 툴팁 형식
  await sec(4).locator(".recharts-bar-rectangle").first().hover();
  await page.waitForTimeout(300);
  const tip = await page.locator(".recharts-tooltip-wrapper").nth(4).innerText().catch(() => "");
  check(/건수: \d+건 \(\d+\.\d%\)/.test(tip) && /장학금액 평균/.test(tip), "툴팁 '건수: n건 (p%)' + 보조값: " + tip.replace(/\n/g, " / "));
  check(!(await page.$("text=집계 검증 실패")), "집계 합계 = 행 수 (7개 차트)");
  await page.screenshot({ path: path.join(OUT, "n1_app_dashboard.png"), fullPage: true });

  // 편집기에서 종류 전환: 첫 차트 → 복합/산점도/히트맵
  const first = sec(0);
  await first.getByRole("button", { name: "⚙ 옵션" }).click();
  await first.locator("select").nth(0).selectOption("heatmap");
  await page.waitForTimeout(300);
  check(await first.locator("td[title]").count() > 0, "편집기: 도넛 → 히트맵(묶어보기 자동 선택)");
  await first.locator("select").nth(0).selectOption("scatter");
  await page.waitForTimeout(300);
  check(await first.locator(".recharts-scatter-symbol").count() >= 1, "편집기: → 산점도(숫자 열 자동 선택)");
  await first.locator("select").nth(0).selectOption("combo");
  await page.waitForTimeout(300);
  check(await first.locator(".recharts-line-curve").count() === 1, "편집기: → 복합(비율 % 기본)");
  await first.locator("select").nth(0).selectOption("donut");
  await first.getByRole("button", { name: "⚙ 옵션" }).click();
  await page.waitForTimeout(300);

  // 내보내기
  await page.getByRole("button", { name: "대시보드 HTML 내보내기", exact: true }).click();
  const dlg = page.getByRole("dialog", { name: "내보내기 전 개인정보 최종 점검" });
  await dlg.waitFor();
  console.log("  최종 점검 창:", (await dlg.innerText()).replace(/\n+/g, " / ").slice(0, 300));
  const [dl] = await Promise.all([page.waitForEvent("download"), dlg.getByRole("button", { name: /내보내기$/ }).click()]);
  const outFile = path.join(OUT, "showcase_exported.html");
  await dl.saveAs(outFile);
  const html = fs.readFileSync(outFile, "utf8");
  check(!/@example\.com/.test(html) && !/010-\d{4}-\d{4}/.test(html) && !/\d{6}-[1-4]\d{6}/.test(html) && !/user\d{3}/.test(html), "내보낸 파일: 이메일·전화·주민번호·원본행 없음");
  const data = JSON.parse(html.match(/const DATA = (\{.*?\});\n/s)[1]);
  const sc = data.charts.find((c) => c.res.points);
  check(sc && sc.res.points.every((p) => p.count >= 3 && Object.keys(p).join() === "name,x,y,count"), `산점도는 분류별 평균만 (${sc.res.points.length}점, 숨김 ${sc.res.suppressed})`);

  const p2 = await ctx.newPage();
  const err2 = [];
  p2.on("pageerror", (e) => err2.push(e.message));
  p2.on("console", (m) => { if (m.type() === "error") err2.push(m.text()); });
  await p2.goto("file://" + outFile);
  await p2.waitForSelector("section svg", { timeout: 30000 });
  await p2.waitForTimeout(1500);
  check(await p2.locator("section").count() === CHARTS.length, "내보낸 파일: 차트 7개");
  await p2.screenshot({ path: path.join(OUT, "n2_exported.png"), fullPage: true });
  await p2.getByRole("button", { name: "데이터 표" }).click();
  await p2.waitForTimeout(300);
  check(await p2.locator("table").count() === CHARTS.length, "내보낸 파일: '데이터 표' 탭");
  await p2.getByRole("button", { name: "개요 · 차트" }).click();
  await p2.locator("section select").nth(2).selectOption("bar");
  await p2.waitForTimeout(300);
  check(await p2.locator("section").nth(2).locator(".recharts-bar-rectangle").count() >= 5, "내보낸 파일: 영역 → 막대 전환");
  check(err2.length === 0, "내보낸 파일 콘솔 에러 없음 " + err2.slice(0, 2).join(" | "));
  check(errors.length === 0, "앱 콘솔 에러 없음 " + errors.slice(0, 3).join(" | "));
  await browser.close();
  console.log(fails ? `\n${fails}개 실패` : "\n모두 통과");
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
