"""가짜 개인정보가 섞인 테스트용 엑셀 생성 (모든 값은 무작위 가짜 데이터)."""
import random
from pathlib import Path
from openpyxl import Workbook

random.seed(42)
OUT = Path(__file__).resolve().parent.parent / "sample" / "샘플_학생현황_가짜개인정보.xlsx"

SUR = "김이박최정강조윤장임한오서신권"
GIV = ["민준", "서연", "지호", "하은", "도윤", "수아", "예준", "지우", "시우", "서윤", "주원", "하린", "건우", "유진"]
COLLEGES = {
    "공학대학": ["기계공학과", "전자공학과", "건축학부", "산업경영공학과", "로봇공학과"],
    "소프트웨어융합대학": ["컴퓨터학부", "ICT융합학부", "인공지능학과"],
    "경상대학": ["경영학부", "경제학부", "회계세무학과"],
    "디자인대학": ["커뮤니케이션디자인학과", "산업디자인학과"],
    "국제문화대학": ["한국언어문학과", "문화인류학과", "영미언어문화학과", "중국학과"],
}
NATION = ["대한민국"] * 8 + ["중국", "베트남", "몽골", "우즈베키스탄"]
ROADS = ["한양대학로", "왕십리로", "광교중앙로", "테헤란로", "해안로"]
SIDO = [("경기도", "안산시"), ("서울특별시", "성동구"), ("경기도", "수원시"), ("서울특별시", "강남구"), ("인천광역시", "연수구")]


def rrn(gender):
    y = random.randint(98, 99) if random.random() < 0.3 else random.randint(0, 6)
    g = (1 if gender == "남" else 2) if y >= 90 else (3 if gender == "남" else 4)
    front = f"{y:02d}{random.randint(1,12):02d}{random.randint(1,28):02d}"
    body = f"{front}{g}{random.randint(0,99999):05d}"
    w = [2, 3, 4, 5, 6, 7, 8, 9, 2, 3, 4, 5]
    chk = (11 - sum(int(d) * w[i] for i, d in enumerate(body)) % 11) % 10
    return f"{front}-{g}{body[7:]}{chk}"


def main():
    wb = Workbook()
    ws = wb.active
    ws.title = "학생현황"
    ws.append(["2026학년도 2학기 재학생 현황 (테스트용 가짜 데이터)"])
    ws.append([])
    ws.append(["성명", "학번", "주민등록번호", "휴대폰", "이메일", "주소", "대학", "학과", "학년", "성별",
               "국적", "입학년도", "장학금액", "비고"])
    rows = 300
    for i in range(rows):
        col = random.choice(list(COLLEGES))
        sex = random.choice(["남", "여"])
        sido, sgg = random.choice(SIDO)
        note = ""
        r = random.random()
        if r < 0.05:
            note = f"보호자 연락처 010-{random.randint(1000,9999)}-{random.randint(1000,9999)}"
        elif r < 0.08:
            note = "휴학 예정"
        ws.append([
            random.choice(SUR) + random.choice(GIV),
            f"20{random.randint(20,26)}{random.randint(100000,999999)}",
            rrn(sex),
            f"010-{random.randint(1000,9999)}-{random.randint(1000,9999)}",
            f"user{i:03d}@example.com",
            f"{sido} {sgg} {random.choice(ROADS)} {random.randint(1,300)} {random.randint(101,120)}동 {random.randint(101,1504)}호",
            col, random.choice(COLLEGES[col]), random.randint(1, 4), sex,
            random.choice(NATION), random.randint(2020, 2026),
            random.choice([0, 0, 500000, 1000000, 1500000, 2000000, 3500000]),
            note or None,
        ])
    wb.save(OUT)
    print(f"wrote {OUT} ({rows} rows)")


if __name__ == "__main__":
    main()
