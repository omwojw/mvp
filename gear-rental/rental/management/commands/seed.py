import random
from datetime import timedelta

from django.contrib.auth.models import User
from django.core.management.base import BaseCommand
from django.db import transaction
from django.utils import timezone

from rental.models import Product, Rental, RentalItem
from rental.services import remaining

PRODUCTS = [
    ("4인용 돔 텐트", "캠핑", "tent", "혼자서도 10분이면 설치하는 자립식 텐트. 그라운드시트와 팩이 포함됩니다.", 25000, 80000, 6),
    ("릴렉스 체어 2개 세트", "캠핑", "chair", "등받이가 높은 접이식 의자. 한 개 무게 1.8kg.", 8000, 20000, 10),
    ("충전식 LED 랜턴", "캠핑", "lantern", "최대 밝기로 9시간. 색온도를 세 단계로 바꿀 수 있습니다.", 5000, 15000, 12),
    ("2구 가스 버너", "캠핑", "stove", "바람막이 일체형 버너. 가스는 포함되지 않습니다.", 9000, 25000, 5),
    ("풀프레임 미러리스 카메라", "촬영", "camera", "배터리 2개, 128GB 메모리 카드, 충전기가 포함됩니다.", 55000, 300000, 4),
    ("70-200mm 망원 렌즈", "촬영", "lens", "공연과 스포츠 촬영에 적합한 F2.8 고정 조리개 렌즈.", 38000, 250000, 3),
    ("카본 삼각대", "촬영", "tripod", "최대 높이 165cm, 지지 하중 12kg. 볼헤드 포함.", 10000, 50000, 7),
    ("4K 촬영 드론", "촬영", "drone", "비행 시간 34분. 조종자 준수 사항 안내서를 함께 드립니다.", 60000, 300000, 2),
]
NAMES = ["이서준", "박지호", "최유진", "정하윤", "강도윤", "조은서", "윤재민", "한지우"]


class Command(BaseCommand):
    help = "시연용 계정과 데이터를 넣는다. 이미 있으면 건너뛴다."

    @transaction.atomic
    def handle(self, *args, **options):
        if Product.objects.exists():
            return
        rnd, today = random.Random(5), timezone.localdate()
        demo = User.objects.create_user("demo", password="demo1234", first_name="김민수")
        User.objects.create_user("staff", password="demo1234", first_name="매장 직원", is_staff=True)
        guest = User.objects.create_user("guest")
        p = [Product.objects.create(**dict(zip(("name", "category", "art", "about", "daily", "deposit", "stock"), x))) for x in PRODUCTS]

        def add(user, name, start, length, items, status="RESERVED"):
            r = Rental.objects.create(user=user, name=name, phone="010-1234-5678" if user == demo else f"010-2000-{rnd.randint(1000, 9999)}",
                                      start=today + timedelta(days=start), end=today + timedelta(days=start + length - 1), status=status)
            RentalItem.objects.bulk_create(RentalItem(rental=r, product=p[i], qty=q, daily=p[i].daily, deposit=p[i].deposit) for i, q in items)
            return r

        add(guest, "박지호", -4, 3, [(0, 1), (2, 2)], "OUT")
        add(guest, "최유진", -2, 3, [(4, 1), (5, 1)], "OUT")
        add(guest, "정하윤", -1, 4, [(1, 3), (3, 1)], "OUT")
        add(guest, "강도윤", 0, 3, [(0, 2), (1, 2), (2, 2)])
        add(guest, "조은서", 0, 2, [(7, 1), (6, 1)])
        add(demo, "김민수", 6, 3, [(0, 1), (1, 2), (3, 1)])
        add(demo, "김민수", 1, 2, [(4, 1), (6, 1)])
        old = add(demo, "김민수", -20, 3, [(5, 1)], "RETURNED")
        old.returned_on, old.late_fee, old.deposit_refund = old.end + timedelta(days=1), 38000, 212000
        old.save()
        for _ in range(26):
            start, length = rnd.randint(1, 13), rnd.randint(2, 4)
            i = rnd.randrange(len(p))
            q = rnd.randint(1, max(1, p[i].stock // 3))
            if min(remaining([p[i]], today + timedelta(days=start), today + timedelta(days=start + length - 1))[p[i].id]) >= q:
                add(guest, rnd.choice(NAMES), start, length, [(i, q)])
        self.stdout.write("시연 데이터를 넣었습니다.")
