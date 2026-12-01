#!/usr/bin/env python3
"""src/ 의 core.js · viewer.jsx · app.jsx 를 합쳐 단일 파일 index.html 을 만든다.
사용: python3 build.py   (수정은 src/ 에서 하고 다시 빌드)
"""
import base64
import json
from pathlib import Path

ROOT = Path(__file__).parent
SRC = ROOT / "src"

# 상단 띠 로고: resource/LOGO.svg 를 data URI 로 박아 넣음 (앱·내보낸 파일 모두 오프라인 표시)
_logo = ROOT / "resource" / "LOGO.svg"
LOGO_URI = ("data:image/svg+xml;base64," + base64.b64encode(_logo.read_bytes()).decode()) if _logo.exists() else ""
LOGO_SCRIPT = f"<script>window.DM_LOGO = {json.dumps(LOGO_URI)};</script>"

CDN = """<script src="https://cdnjs.cloudflare.com/ajax/libs/react/18.2.0/umd/react.production.min.js"></script>
<script src="https://cdnjs.cloudflare.com/ajax/libs/react-dom/18.2.0/umd/react-dom.production.min.js"></script>
<script src="https://cdnjs.cloudflare.com/ajax/libs/prop-types/15.8.1/prop-types.min.js"></script>
<script src="https://cdnjs.cloudflare.com/ajax/libs/recharts/2.12.7/Recharts.min.js"></script>
<script src="https://cdnjs.cloudflare.com/ajax/libs/babel-standalone/7.24.7/babel.min.js"></script>
<script src="https://cdn.tailwindcss.com"></script>"""

FONT = "font-family: 'Pretendard','Apple SD Gothic Neo','Malgun Gothic','Noto Sans KR',system-ui,sans-serif;"

# 내보낸 대시보드 파일 템플릿 (SheetJS 불필요, 집계 데이터만 포함)
EXPORT_TEMPLATE = f"""<!DOCTYPE html>
<html lang="ko"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>__TITLE__</title>
{CDN}
<style>body{{{FONT} background:#f8fafc;}}</style>
{LOGO_SCRIPT}
</head><body><div id="root"></div>
<script>
/*__CORE__*/
</script>
<script type="text/babel" data-presets="react">
/*__VIEWER__*/
</script>
<script type="text/babel" data-presets="react">
const DATA = /*__DATA__*/;
ReactDOM.createRoot(document.getElementById("root")).render(<window.DV.ExportApp data={{DATA}} />);
</script>
</body></html>
"""


def js_string(s: str) -> str:
    # </script> 등이 HTML 파서를 끊지 않도록 '</' 이스케이프
    return json.dumps(s, ensure_ascii=False).replace("</", "<\\/")


def main():
    core = (SRC / "core.js").read_text(encoding="utf-8")
    viewer = (SRC / "viewer.jsx").read_text(encoding="utf-8")
    app = (SRC / "app.jsx").read_text(encoding="utf-8")
    for name, text in (("core.js", core), ("viewer.jsx", viewer), ("app.jsx", app)):
        assert "</script" not in text.lower(), f"{name} 에 </script 문자열이 있으면 안 됩니다"

    html = f"""<!DOCTYPE html>
<html lang="ko"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>HY IDEA DASHBOARD MAKER</title>
{CDN}
<script src="https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js"></script>
<style>body{{{FONT} background:#f1f5f9;}}</style>
{LOGO_SCRIPT}
</head><body>
<div id="root"><div style="padding:40px;color:#64748b">불러오는 중… (인터넷 연결이 필요합니다)</div></div>
<script id="core-src">
{core}
</script>
<script>window.EXPORT_TEMPLATE = {js_string(EXPORT_TEMPLATE.replace("/*__CORE__*/", core))};</script>
<script type="text/babel" data-presets="react" id="viewer-src">
{viewer}
</script>
<script type="text/babel" data-presets="react" id="app-src">
{app}
</script>
</body></html>
"""
    out = ROOT / "index.html"
    out.write_text(html, encoding="utf-8")
    print(f"wrote {out} ({len(html):,} bytes)")


if __name__ == "__main__":
    main()
