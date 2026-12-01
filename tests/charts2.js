// 추가 차트 10종(파이·파레토·트리맵·깔때기·원형막대·레이더·묶은막대·100%누적·100%가로·레이더(묶음)) + 로고 + 파이 바깥 비율
// 실행: PW=~/toys/survey-gamified-next/node_modules/playwright node tests/charts2.js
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
  { title: "대학별 구성(도넛)", type: "donut", x: "대학" },
  { title: "대학별 구성(파이)", type: "pie", x: "대학" },
  { title: "학과 파레토", type: "pareto", x: "학과", topN: 10, wide: true },
  { title: "학과 트리맵", type: "treemap", x: "학과", topN: 15 },
  { title: "학년 깔때기", type: "funnel", x: "학년", sort: "label" },
  { title: "대학 원형 막대", type: "radial", x: "대학" },
  { title: "대학 레이더", type: "radar", x: "대학" },
  { title: "대학×학년 묶은 막대", type: "grouped", x: "대학", group: "학년" },
  { title: "대학×학년 100%", type: "bar100", x: "대학", group: "학년" },
  { title: "대학×학년 100% 가로", type: "hbar100", x: "대학", group: "학년" },
  { title: "대학×학년 레이더", type: "radar", x: "대학", group: "학년" },
  { title: "대학별 장학금 중앙값", type: "bar", x: "대학", measure: "median", valueCol: "장학금액" },
  { title: "대학별 장학금 여러 값", type: "bar", x: "대학", measure: "avg", measures: ["avg", "median", "max"], valueCol: "장학금액", wide: true },
  { title: "학과×학년 장학금 최대", type: "bar", x: "학과", group: "학년", measure: "max", valueCol: "장학금액", topN: 5, wide: true },
].map((c, i) => Object.assign({ id: "t" + i, group: "", measure: "count", valueCol: "", topN: 0, sort: "desc" }, c));

(async () => {
  const cfgPath = path.join(OUT, "more_config.json");
  fs.writeFileSync(cfgPath, JSON.stringify({ version: 1, title: "차트 종류 확장 테스트", charts: CHARTS, filters: [], kpis: [{ col: "장학금액", measure: "median" }, { col: "장학금액", measure: "max" }] }));
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ acceptDownloads: true, viewport: { width: 1440, height: 1000 } });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
  page.on("dialog", (d) => d.accept());
  await page.goto(APP);
  await page.waitForSelector("text=엑셀/CSV 파일을 끌어다 놓거나", { timeout: 30000 });
  check(await page.locator('img[alt="로고"]').count() === 1, "앱 상단 로고");
  await page.setInputFiles('input[type=file][accept=".json"]', cfgPath);
  await page.setInputFiles('input[type=file][accept*=xlsx]', XLSX_PATH);
  await page.getByRole("button", { name: "개인정보 검사 →", exact: true }).click();
  await page.getByRole("button", { name: "확인했습니다 → 대시보드 만들기", exact: true }).click();
  await page.waitForSelector("text=저장된 설정을 적용했습니다");
  await page.waitForTimeout(1500);
  const secs = page.locator("section");
  const sec = (i) => secs.nth(i);
  check((await secs.count()) === CHARTS.length, `차트 ${await secs.count()}개`);
  for (const i of [0, 1]) {
    const lbl = await sec(i).locator(".recharts-pie-labels text").allTextContents();
    check(lbl.length >= 2 && lbl.every((t) => /^\d+\.\d%$/.test(t)) && await sec(i).locator(".recharts-pie-labels path").count() >= 2, `${CHARTS[i].type}: 바깥 비율 라벨 ${lbl.join(",")}`);
  }
  check(await sec(2).locator(".recharts-line-curve").count() === 1 && await sec(2).locator(".recharts-reference-line").count() === 1, "파레토: 누적선 + 80% 기준선");
  check(await sec(3).locator(".recharts-treemap-depth-1").count() >= 5 || await sec(3).locator("svg rect[rx='4']").count() >= 5, "트리맵 칸");
  check(await sec(4).locator(".recharts-funnel-trapezoid").count() >= 3, "깔때기");
  check(await sec(5).locator(".recharts-radial-bar-sector").count() >= 3, "원형 막대");
  check(await sec(6).locator(".recharts-radar-polygon").count() === 1, "레이더(1개)");
  check(await sec(7).locator(".recharts-bar-rectangle").count() >= 6, "묶은 막대");
  for (const i of [8, 9]) {
    const t = await sec(i).locator(".recharts-label-list").allTextContents();
    check(await sec(i).locator(".recharts-bar-rectangle").count() >= 6 && t.join(" ").includes("%"), `${CHARTS[i].type}: 100% 누적 + 칸 안 %`);
  }
  check(await sec(10).locator(".recharts-radar-polygon").count() >= 2, "레이더(묶음)");
  const sub11 = await sec(11).innerText();
  check(/장학금액 중앙값/.test(sub11) && await sec(11).locator(".recharts-bar-rectangle").count() >= 3 && !/총 /.test(sub11.split("\n")[1] || ""), "중앙값 막대(총계 표시 없음)");
  const sub12 = await sec(13).innerText();
  check(/장학금액 최대/.test(sub12) && /숨김/.test(sub12), "최대 + 3건 미만 칸 숨김 안내: " + (sub12.match(/\d+칸[^\n]*/) || [""])[0]);
  // 여러 값 함께 보기
  const leg12 = await sec(12).locator(".recharts-legend-item-text").allTextContents();
  check(leg12.join() === "평균,중앙값,최대" && await sec(12).locator(".recharts-bar-rectangle").count() >= 12 && /장학금액 평균·중앙값·최대/.test(await sec(12).innerText()),
    "여러 값 함께: 범례 " + leg12.join(","));
  await sec(12).getByRole("button", { name: "⚙ 옵션" }).click();
  check(await sec(12).locator("select").nth(0).locator("option").count() === 5, "여러 값 모드: 종류 5개만(막대·가로·선·레이더·표)");
  await sec(12).locator("label", { hasText: "최소" }).click();
  await page.waitForTimeout(300);
  check((await sec(12).locator(".recharts-legend-item-text").allTextContents()).join() === "평균,중앙값,최대,최소", "체크로 '최소' 추가");
  await sec(12).locator("label", { hasText: "여러 값 함께 보기" }).click();
  await page.waitForTimeout(300);
  check(await sec(12).locator(".recharts-legend-item-text").count() === 0 && /장학금액 평균/.test(await sec(12).innerText()), "여러 값 끄기 → 평균 하나로");
  await sec(12).locator("label", { hasText: "여러 값" }).first().click();
  await page.waitForTimeout(300);
  check(await sec(12).locator(".recharts-legend-item-text").count() === 2, "다시 켜기 → 기본 2개(평균·중앙값)");
  await sec(12).getByRole("button", { name: "⚙ 옵션" }).click();
  await sec(11).getByRole("button", { name: "⚙ 옵션" }).click();
  check(await sec(11).locator("text=3건 미만인 항목은 숨깁니다").count() === 1 && await sec(11).locator("option[value=min]").count() === 1, "편집기: 중앙값/최소 선택지 + 숨김 안내");
  await sec(11).getByRole("button", { name: "⚙ 옵션" }).click();
  // 편집기: 도넛 → 100% 누적(묶어보기 자동)
  await sec(0).getByRole("button", { name: "⚙ 옵션" }).click();
  await sec(0).locator("select").nth(0).selectOption("bar100");
  await page.waitForTimeout(300);
  check(await sec(0).locator(".recharts-bar-rectangle").count() >= 4, "편집기: → 100% 누적(묶어보기 자동 선택)");
  check(await sec(0).locator("text=100%를 나눌 항목(색)").count() === 1, "편집기: 100% 누적 → '100%를 나눌 항목(색)' 이름");
  await sec(0).locator("select").nth(0).selectOption("donut");
  check(await sec(0).locator("text=조각(항목)").count() === 1 && await sec(0).locator("text=100%를 나눌").count() === 0, "편집기: 도넛 → '조각(항목)', 묶어보기 숨김");
  await page.screenshot({ path: path.join(OUT, "m0_editor.png"), clip: await sec(0).boundingBox() });
  await sec(0).getByRole("button", { name: "⚙ 옵션" }).click();
  await page.waitForTimeout(300);
  // 색 직접 바꾸기: 파이 조각 / 막대 / 범례
  const pop = page.getByRole("dialog", { name: "색 바꾸기" });
  await sec(1).locator(".recharts-pie-sector").first().click();
  await pop.waitFor();
  check(/색/.test(await pop.innerText()), "파이 조각 클릭 → 색 창: " + (await pop.innerText()).split("\n")[0]);
  await pop.locator('button[title="#0f766e"]').click();
  await page.waitForTimeout(200);
  const pieFill = await sec(1).locator(".recharts-pie-sector path").first().getAttribute("fill");
  check(pieFill === "#0f766e", "파이 조각 색 변경 " + pieFill);
  await page.keyboard.press("Escape");
  await sec(11).locator(".recharts-bar-rectangle").nth(1).click();
  await pop.waitFor();
  await pop.locator('button[title="#334155"]').click();
  await page.waitForTimeout(200);
  const barFill = await sec(11).locator(".recharts-bar-rectangle path").nth(1).getAttribute("fill");
  const gradOk = await sec(11).locator(`linearGradient${barFill.replace(/^url\((#.*)\)$/, "$1")} stop`).first().getAttribute("stop-color");
  check(gradOk === "#334155", "막대 하나 색 변경(그라데이션 유지) " + barFill + " → " + gradOk);
  await page.keyboard.press("Escape");
  await sec(8).locator(".recharts-legend-item").first().click();
  await pop.waitFor();
  await pop.locator('input[type=color]').evaluate((el) => { const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set; set.call(el, "#ff00aa"); el.dispatchEvent(new Event("input", { bubbles: true })); });
  await page.waitForTimeout(200);
  const segFill = await sec(8).locator(".recharts-bar-rectangle path").first().getAttribute("fill");
  check(segFill === "#ff00aa", "범례 클릭 → 직접 고르기로 계열 색 변경 " + segFill);
  await pop.getByRole("button", { name: "기본 색으로" }).click();
  await page.waitForTimeout(200);
  check((await sec(8).locator(".recharts-bar-rectangle path").first().getAttribute("fill")) !== "#ff00aa", "기본 색으로 되돌리기");
  await page.screenshot({ path: path.join(OUT, "m1_app_more.png"), fullPage: true });

  await page.getByRole("button", { name: "대시보드 HTML 내보내기", exact: true }).click();
  const dlg = page.getByRole("dialog", { name: "내보내기 전 개인정보 최종 점검" });
  await dlg.waitFor();
  console.log("  최종 점검 창:", (await dlg.innerText()).replace(/\n+/g, " / ").slice(0, 300));
  const [dl] = await Promise.all([page.waitForEvent("download"), dlg.getByRole("button", { name: /내보내기$/ }).click()]);
  const outFile = path.join(OUT, "more_exported.html");
  await dl.saveAs(outFile);
  const p2 = await ctx.newPage();
  const err2 = [];
  p2.on("pageerror", (e) => err2.push(e.message));
  p2.on("console", (m) => { if (m.type() === "error") err2.push(m.text()); });
  await p2.goto("file://" + outFile);
  await p2.waitForSelector("section svg", { timeout: 30000 });
  await p2.waitForTimeout(1500);
  check(await p2.locator('img[alt="로고"]').count() === 1, "내보낸 파일 로고");
  check((await p2.locator("section").nth(1).locator(".recharts-pie-sector path").first().getAttribute("fill")) === "#0f766e", "내보낸 파일에 바꾼 색 유지");
  await p2.locator("section").nth(1).locator(".recharts-pie-sector").first().click();
  check(await p2.getByRole("dialog", { name: "색 바꾸기" }).count() === 0, "내보낸 파일은 색 변경 창 없음(보기 전용)");
  check(await p2.locator("section").count() === CHARTS.length, "내보낸 파일 차트 수");
  await p2.waitForTimeout(1000);
  const badge = await p2.getByTestId("pii-badge").innerText();
  check(/점검 통과/.test(badge), "내보낸 파일 개인정보 점검 배지: " + badge);
  await p2.getByTestId("pii-badge").click();
  await p2.getByRole("button", { name: "다시 검사" }).click();
  check(await p2.locator("text=화면 글자 포함").count() === 1, "내보낸 파일 '다시 검사'(화면 글자 포함)");
  await p2.getByTestId("pii-badge").click();
  check(await p2.locator("section select").nth(0).locator("optgroup").count() >= 3, "종류 선택 상자 그룹(optgroup)");
  const opts = await p2.locator("section select").nth(0).locator("option").count();
  check(opts >= 12, `내보낸 파일 종류 선택지 ${opts}개`);
  await p2.screenshot({ path: path.join(OUT, "m2_exported_more.png"), fullPage: true });
  check(err2.length === 0, "내보낸 파일 콘솔 에러 없음 " + err2.slice(0, 2).join(" | "));
  check(errors.length === 0, "앱 콘솔 에러 없음 " + errors.slice(0, 3).join(" | "));
  await browser.close();
  console.log(fails ? `\n${fails}개 실패` : "\n모두 통과");
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
