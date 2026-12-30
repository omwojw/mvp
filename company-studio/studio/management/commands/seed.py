from datetime import timedelta

from django.contrib.auth.models import User
from django.core.management.base import BaseCommand
from django.db import transaction
from django.utils import timezone

from studio.models import Inquiry, Post, Work


class Command(BaseCommand):
    help = "시연용 가상 데이터를 넣는다. 이미 있으면 아무것도 하지 않는다."

    @transaction.atomic
    def handle(self, *args, **options):
        if Work.objects.exists():
            return self.stdout.write("이미 데이터가 있습니다.")
        today = timezone.localdate()
        rows = [("비탈집", "house", "경기 양평", 1, 148.5, "목구조", "비탈을 깎지 않고 기대어 앉힌 집", "house", "대지는 앞뒤 높이 차이가 3미터 났습니다. 흙을 깎아 평평하게 만드는 대신 지붕을 비탈과 같은 기울기로 눕혔습니다.\n\n거실은 남쪽 마당으로 크게 열고, 침실은 뒤쪽 숲을 향해 낮고 조용하게 두었습니다."),
                ("붉은벽 커피", "shop", "서울 성북", 1, 212.0, "조적조, 철골 보강", "40년 된 벽돌집을 고쳐 만든 카페", "cafe", "원래 벽돌을 최대한 남기고 구조만 보강했습니다. 아치 창은 막혀 있던 대문 자리입니다.\n\n동네 사람들이 기억하는 골목 풍경이 바뀌지 않도록 높이와 처마선을 그대로 지켰습니다."),
                ("숲마루 도서관", "public", "충북 제천", 2, 1240.0, "철근콘크리트, 목구조", "책 읽는 자리가 나무 높이에 있는 도서관", "library", "2층 열람실을 나뭇가지 높이에 맞췄습니다. 나무 루버가 여름 볕을 가리고 겨울 볕은 들입니다."),
                ("마당 세 개 한옥", "house", "전북 전주", 3, 121.8, "한식 목구조", "작은 마당 셋이 방과 방을 나누는 한옥", "hanok", "가족이 함께 쓰는 마당, 손님 마당, 혼자 쓰는 뒷마당을 두었습니다. 단열과 창호는 지금 기준에 맞췄습니다."),
                ("다섯 층 사옥", "shop", "서울 성수", 3, 986.4, "철골조", "층마다 다른 방향으로 열리는 작은 사옥", "office", "좁은 대지에서 층마다 창의 방향을 바꿔 이웃 건물과 마주 보지 않게 했습니다."),
                ("지붕 넷 유치원", "public", "세종", 4, 865.0, "철근콘크리트", "아이들이 자기 교실을 지붕 색으로 찾는 유치원", "school", "큰 건물 하나 대신 집 네 채를 나란히 두었습니다. 아이 눈높이에 맞춰 창턱을 45센티미터로 낮췄습니다.")]
        for i, (title, kind, place, ago, area, structure, summary, art, body) in enumerate(rows):
            Work.objects.create(title=title, kind=kind, place=place, year=today.year - ago, area=area, structure=structure, summary=summary, art=art, body=body, order=i + 1)
        for title, ago, body in [("비탈집, 입주 뒤 첫 겨울", 12, "입주 후 처음 맞는 겨울에 다시 찾았습니다. 난방비와 결로를 함께 확인했고, 북쪽 창 하나의 틈막이를 바꿨습니다."), ("새 동료를 찾습니다", 34, "실시설계 경험이 3년 이상인 분을 기다립니다. 현장을 좋아하는 분이면 더 좋습니다."), ("숲마루 도서관 답사 안내", 61, "매달 첫 토요일에 설계자가 직접 안내합니다. 한 번에 열 분까지 모십니다.")]:
            Post.objects.create(title=title, body=body, date=today - timedelta(days=ago))
        for name, phone, kind, place, budget, message, status in [("홍서준", "010-0000-2001", "house", "경기 가평", "6억원 안팎", "부모님과 함께 살 집을 지으려 합니다. 땅은 작년에 샀습니다.", "done"), ("윤가람", "010-0000-2002", "shop", "서울 연남", "3억원", "2층 주택을 카페로 바꾸고 싶습니다.", "talk"), ("백이안", "010-0000-2003", "house", "강원 홍천", "", "경사가 있는 땅인데 집을 지을 수 있을지 궁금합니다.", "new")]:
            Inquiry.objects.create(name=name, phone=phone, kind=kind, place=place, budget=budget, message=message, status=status)
        User.objects.create_superuser("studio", password="demo1234")
        self.stdout.write("시연 데이터를 넣었습니다. 관리자: studio / demo1234")
