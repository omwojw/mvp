from django.conf import settings
from django.db import models
from django.utils import timezone


class Product(models.Model):
    name = models.CharField(max_length=60)
    category = models.CharField(max_length=20)
    art = models.CharField(max_length=20)
    about = models.CharField(max_length=200)
    daily = models.PositiveIntegerField("하루 대여료")
    deposit = models.PositiveIntegerField("보증금")
    stock = models.PositiveIntegerField("보유 수량")

    def __str__(self):
        return self.name


class Rental(models.Model):
    class Status(models.TextChoices):
        RESERVED = "RESERVED", "예약 확정"
        OUT = "OUT", "대여 중"
        RETURNED = "RETURNED", "반납 완료"
        CANCELLED = "CANCELLED", "취소"

    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT)
    name = models.CharField(max_length=30)
    phone = models.CharField(max_length=20)
    start = models.DateField()
    end = models.DateField()
    status = models.CharField(max_length=10, choices=Status, default=Status.RESERVED)
    created = models.DateTimeField(auto_now_add=True)
    returned_on = models.DateField(null=True)
    late_fee = models.PositiveIntegerField(default=0)
    damage_fee = models.PositiveIntegerField(default=0)
    deposit_refund = models.PositiveIntegerField(default=0)

    class Meta:
        constraints = [models.CheckConstraint(condition=models.Q(end__gte=models.F("start")), name="end_after_start")]

    @property
    def days(self):
        return (self.end - self.start).days + 1

    @property
    def live_items(self):
        return [i for i in self.items.all() if not i.cancelled]

    @property
    def fee(self):
        return sum(i.fee for i in self.items.all())

    @property
    def refunded(self):
        return sum(i.refunded for i in self.items.all())

    @property
    def deposit(self):
        return sum(i.deposit * i.qty for i in self.live_items)

    @property
    def late_days(self):
        return max(0, ((self.returned_on or timezone.localdate()) - self.end).days) if self.status in ("OUT", "RETURNED") else 0

    @property
    def expected_late_fee(self):
        return sum(i.daily * i.qty for i in self.live_items) * self.late_days

    @property
    def extra_charge(self):
        """보증금으로 다 충당하지 못해 추가로 받아야 할 금액."""
        return max(0, self.late_fee + self.damage_fee - self.deposit)

    @property
    def refund_rate(self):
        left = (self.start - timezone.localdate()).days
        return 100 if left >= 3 else 50 if left >= 1 else 0

    @property
    def cancelable(self):
        return self.status == "RESERVED" and self.start > timezone.localdate()


class RentalItem(models.Model):
    rental = models.ForeignKey(Rental, on_delete=models.CASCADE, related_name="items")
    product = models.ForeignKey(Product, on_delete=models.PROTECT)
    qty = models.PositiveIntegerField()
    daily = models.PositiveIntegerField()
    deposit = models.PositiveIntegerField()
    cancelled = models.BooleanField(default=False)
    refunded = models.PositiveIntegerField(default=0)

    @property
    def fee(self):
        return self.daily * self.qty * self.rental.days

    @property
    def expected_refund(self):
        return self.fee * self.rental.refund_rate // 100
