from concurrent.futures import ThreadPoolExecutor
from datetime import timedelta

from django.contrib.auth.models import User
from django.db import connection
from django.test import TestCase, TransactionTestCase
from django.utils import timezone

from .models import Product, Rental, RentalItem
from .services import RentalError, cancel_item, pick_up, remaining, reserve, return_rental


class Base:
    def setUp(self):
        self.today = timezone.localdate()
        self.user = User.objects.create_user("a", password="pw")
        self.tent = Product.objects.create(name="텐트", category="캠핑", art="tent", daily=10000, deposit=50000, stock=3)
        self.lamp = Product.objects.create(name="랜턴", category="캠핑", art="lantern", daily=5000, deposit=10000, stock=5)

    def book(self, start, end, cart):
        return reserve(self.user, "가", "010", self.today + timedelta(days=start), self.today + timedelta(days=end), cart)


class ConcurrencyTest(Base, TransactionTestCase):
    def test_재고_3개에_30명이_동시에_예약하면_3명만_성공한다(self):
        def run(_):
            try:
                self.book(5, 7, {self.tent.id: 1})
                return True
            except RentalError:
                return False
            finally:
                connection.close()
        with ThreadPoolExecutor(30) as pool:
            results = list(pool.map(run, range(30)))
        print(f"재고 3개, 동시 예약 30건 → 성공 {results.count(True)}, 거절 {results.count(False)}")
        self.assertEqual((results.count(True), results.count(False)), (3, 27))
        day = self.today + timedelta(days=6)
        self.assertEqual(remaining([self.tent], day, day)[self.tent.id], [0])


class RentalTest(Base, TestCase):
    def test_하루만_겹쳐도_재고를_나눠_쓰고_안_겹치면_따로_센다(self):
        self.book(5, 7, {self.tent.id: 3})
        with self.assertRaises(RentalError):
            self.book(7, 9, {self.tent.id: 1})
        self.book(8, 9, {self.tent.id: 3})

    def test_한_품목이라도_모자라면_전체가_예약되지_않는다(self):
        with self.assertRaises(RentalError):
            self.book(5, 6, {self.lamp.id: 1, self.tent.id: 4})
        self.assertEqual((Rental.objects.count(), RentalItem.objects.count()), (0, 0))

    def test_품목만_취소하면_환불되고_재고가_돌아온다(self):
        r = self.book(2, 3, {self.tent.id: 3, self.lamp.id: 1})
        tent, lamp = r.items.order_by("product_id")
        self.assertEqual(cancel_item(self.user, tent.id), (30000, 150000))  # 6만 원의 50% + 보증금 전액
        with self.assertRaises(RentalError):
            cancel_item(self.user, tent.id)
        self.book(2, 3, {self.tent.id: 3})
        cancel_item(self.user, lamp.id)
        r.refresh_from_db()
        self.assertEqual(r.status, "CANCELLED")

    def test_남의_예약은_취소할_수_없다(self):
        r = self.book(5, 6, {self.tent.id: 1})
        with self.assertRaises(RentalError):
            cancel_item(User.objects.create_user("b"), r.items.get().id)

    def test_연체하면_재고가_묶이고_보증금에서_차감된다(self):
        r = self.book(0, 1, {self.tent.id: 1})
        pick_up(r.id)
        Rental.objects.filter(id=r.id).update(start=self.today - timedelta(days=4), end=self.today - timedelta(days=2))
        self.assertEqual(remaining([self.tent], self.today, self.today + timedelta(days=1))[self.tent.id], [2, 3])
        r = return_rental(r.id, 5000)
        self.assertEqual((r.late_fee, r.deposit_refund, r.extra_charge), (20000, 25000, 0))
        with self.assertRaises(RentalError):
            return_rental(r.id, 0)

    def test_직원만_매장_관리에_들어간다(self):
        self.client.force_login(self.user)
        self.assertEqual(self.client.get("/staff/").status_code, 302)
        self.user.is_staff = True
        self.user.save()
        self.assertEqual(self.client.get("/staff/").status_code, 200)

    def test_화면에서_담고_결제하면_예약된다(self):
        self.client.force_login(self.user)
        self.client.post(f"/cart/add/{self.tent.id}/", {"qty": 2})
        r = self.client.post("/checkout/", {"name": "가", "phone": "010"}, follow=True)
        self.assertContains(r, "예약이 확정되었습니다")
        self.assertEqual(Rental.objects.get().items.get().qty, 2)
