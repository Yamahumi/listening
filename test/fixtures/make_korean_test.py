# テスト用の韓国語単語帳（E_to_J.xlsx と同じ列構成）: python3 test/fixtures/make_korean_test.py
from openpyxl import Workbook
import os
W = [('사과','りんご',10),('학교','学校',10),('먹다','食べる',20),('가다','行く',15),('친구','友達',10),('물','水',5),
     ('감사합니다','ありがとうございます',10),('~고 싶다','〜したい',30),('~ㄹ 수 있다','～できる',12),('책','本',8),
     ('바다','海',10),('비싸다','（値段が）高い',10),('안녕하세요','こんにちは',0),('시간','時間',7)]
wb = Workbook(); ws = wb.active; ws.title = '単語帳'
ws.append(['No.', '単語', '意味', '状態', 'Count', None, '2乗', '出現確率', '出所'])
n = len(W) + 1
for i, (k, j, s) in enumerate(W, start=2):
    ws.append([i - 1, k, j, s, 0, None, f'=D{i}^2', f'=G{i}/SUM(G$2:G${n})', 'テスト'])
ws['N1'] = f'=SUM(G2:G{n})'
p = wb.create_sheet('進捗'); p.append(['日付', '学習度']); p.append(['2026-12-01', f"=単語帳!N1"])
out = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'K_to_J_test.xlsx'); wb.save(out); print(out)
