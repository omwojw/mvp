from datetime import timedelta

from django.db import transaction
from django.utils import timezone

from .models import Product, Rental, RentalItem

MAX_DAYS = 14


class RentalError(Exception):
    pass


def date_range(start, end):
    return [start + timedelta(days=i) for i in range((end - start).days + 1)]


def remaining(products, start, end):
    """{상품 id: [날짜별 남은 수량]}. 반납이 늦어진 장비는 오늘까지 계속 나가 있는 것으로 본다."""
    days = date_range(start, end)
    today = timezone.localdate()
    left = {p.id: [p.stock] * len(days) for p in products}
    items = RentalItem.objects.filter(product__in=left, cancelled=False, rental__status__in=["RESERVED", "OUT"]).select_related("rental")
    for item in items:
        last = max(item.rental.end, today) if item.rental.status == "OUT" else item.rental.end
        for i, day in enumerate(days):
            if item.rental.start <= day <= last:
                left[item.product_id][i] -= item.qty
    return left


@transaction.atomic
def reserve(user, name, phone, start, end, cart):
    """기간 중 하루라도 재고가 모자라면 전체 예약을 거절한다."""
    if not cart:
        raise RentalError("담은 장비가 없습니다.")
    if start < timezone.localdate() or end < start or (end - start).days >= MAX_DAYS:
        raise RentalError(f"대여 기간은 오늘 이후 최대 {MAX_DAYS}일까지 선택할 수 있습니다.")
    # SQLite는 IMMEDIATE 트랜잭션이, PostgreSQL·MySQL로 바꾸면 이 행 잠금이 동시 예약을 막는다.
    products = list(Product.objects.select_for_update().filter(id__in=cart).order_by("id"))
    left = remaining(products, start, end)
    for p in products:
        if cart[p.id] < 1 or cart[p.id] > min(left[p.id]):
            raise RentalError(f"{p.name}은(는) 선택한 기간에 {max(0, min(left[p.id]))}개만 남아 있습니다.")
    # 시연용 결제: 실제 PG 승인은 이 지점에 연결한다.
    rental = Rental.objects.create(user=user, name=name, phone=phone, start=start, end=end)
    RentalItem.objects.bulk_create(
        RentalItem(rental=rental, product=p, qty=cart[p.id], daily=p.daily, deposit=p.deposit) for p in products)
    return rental


@transaction.atomic
def cancel_item(user, item_id):
    """품목 하나만 취소한다. 대여료는 남은 날짜에 따라, 보증금은 항상 전액 환불한다."""
    item = RentalItem.objects.select_for_update().select_related("rental").filter(id=item_id, rental__user=user).first()
    if not item or item.cancelled or not item.rental.cancelable:
        raise RentalError("취소할 수 없는 품목입니다.")
    item.cancelled, item.refunded = True, item.expected_refund
    item.save()
    if not item.rental.items.filter(cancelled=False).exists():
        Rental.objects.filter(id=item.rental_id).update(status="CANCELLED")
    return item.refunded, item.deposit * item.qty


@transaction.atomic
def pick_up(rental_id):
    today = timezone.localdate()
    if not Rental.objects.filter(id=rental_id, status="RESERVED", start__lte=today).update(status="OUT"):
        raise RentalError("수령 처리할 수 없는 예약입니다.")


@transaction.atomic
def return_rental(rental_id, damage):
    """연체료와 파손 비용을 보증금에서 빼고 돌려준다."""
    rental = Rental.objects.select_for_update().filter(id=rental_id, status="OUT").first()
    if not rental:
        raise RentalError("반납 처리할 수 없는 예약입니다.")
    if damage < 0:
        raise RentalError("파손 비용을 확인해 주세요.")
    rental.late_fee, rental.damage_fee = rental.expected_late_fee, damage
    rental.deposit_refund = max(0, rental.deposit - rental.late_fee - damage)
    rental.status, rental.returned_on = "RETURNED", timezone.localdate()
    rental.save()
    return rental
