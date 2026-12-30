from django.core.exceptions import ValidationError
from django.core.validators import FileExtensionValidator, MinValueValidator
from django.db import models
from django.templatetags.static import static

ART = [("house", "단독주택"), ("cafe", "카페"), ("library", "도서관"), ("office", "사옥"), ("hanok", "한옥"), ("school", "유치원")]


def small(f):
    if f.size > 5 * 1024 * 1024:
        raise ValidationError("이미지는 5MB까지 올릴 수 있습니다.")


class Work(models.Model):
    class Kind(models.TextChoices):
        HOUSE = "house", "주거"
        SHOP = "shop", "상업"
        PUBLIC = "public", "공공"

    title = models.CharField("작품명", max_length=60)
    kind = models.CharField("용도", max_length=10, choices=Kind)
    place = models.CharField("위치", max_length=60)
    year = models.PositiveIntegerField("준공 연도")
    area = models.DecimalField("연면적(㎡)", max_digits=8, decimal_places=1, validators=[MinValueValidator(1)])
    structure = models.CharField("구조", max_length=40)
    summary = models.CharField("한 줄 소개", max_length=100)
    body = models.TextField("설명")
    image = models.ImageField("대표 사진", upload_to="works/", blank=True, validators=[small, FileExtensionValidator(["jpg", "jpeg", "png", "webp"])])
    art = models.CharField("사진이 없을 때 쓸 그림", max_length=10, choices=ART, default="house")
    order = models.PositiveIntegerField("노출 순서", default=0, help_text="작은 숫자가 먼저 나옵니다.")
    public = models.BooleanField("공개", default=True)

    class Meta:
        verbose_name = verbose_name_plural = "작품"
        ordering = ["order", "-year", "id"]

    def __str__(self):
        return self.title

    @property
    def picture(self):
        return self.image.url if self.image else static(f"studio/{self.art}.svg")


class Post(models.Model):
    title = models.CharField("제목", max_length=80)
    body = models.TextField("내용")
    date = models.DateField("날짜")
    public = models.BooleanField("공개", default=True)

    class Meta:
        verbose_name = verbose_name_plural = "소식"
        ordering = ["-date", "-id"]

    def __str__(self):
        return self.title


class Inquiry(models.Model):
    class Status(models.TextChoices):
        NEW = "new", "새 문의"
        TALK = "talk", "상담 중"
        DONE = "done", "완료"

    name = models.CharField("이름", max_length=30)
    phone = models.CharField("연락처", max_length=20)
    kind = models.CharField("용도", max_length=10, choices=Work.Kind)
    place = models.CharField("대지 위치", max_length=80)
    budget = models.CharField("예산", max_length=30, blank=True)
    message = models.TextField("문의 내용", max_length=1000)
    status = models.CharField("상태", max_length=10, choices=Status, default=Status.NEW)
    memo = models.TextField("내부 메모", blank=True)
    created = models.DateTimeField("접수 시각", auto_now_add=True)

    class Meta:
        verbose_name = verbose_name_plural = "상담 문의"
        ordering = ["-id"]

    def __str__(self):
        return f"{self.name} ({self.get_kind_display()})"
