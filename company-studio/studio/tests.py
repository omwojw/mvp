from io import BytesIO

from django.contrib.auth.models import User
from django.core.files.uploadedfile import SimpleUploadedFile
from django.core.management import call_command
from django.test import TestCase
from PIL import Image

from .models import Inquiry, Post, Work

GOOD = {"name": "김고객", "phone": "010-1234-5678", "kind": "house", "place": "경기 양평", "budget": "", "message": "상담 원합니다", "agree": "on", "website": ""}


class SiteTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        call_command("seed", stdout=open("/dev/null", "w"))

    def test_공개_화면이_모두_열린다(self):
        for url in ["/", "/works/", "/works/?kind=house", "/works/?kind=x", "/journal/", "/contact/", f"/works/{Work.objects.first().pk}/", f"/journal/{Post.objects.first().pk}/"]:
            self.assertEqual(self.client.get(url).status_code, 200, url)

    def test_비공개로_바꾸면_목록과_주소_모두에서_사라진다(self):
        w = Work.objects.get(title="비탈집")
        Work.objects.filter(pk=w.pk).update(public=False)
        self.assertNotContains(self.client.get("/works/"), "비탈집")
        self.assertEqual(self.client.get(f"/works/{w.pk}/").status_code, 404)

    def test_문의가_저장되고_잘못된_입력은_거절된다(self):
        n = Inquiry.objects.count()
        self.assertRedirects(self.client.post("/contact/", GOOD), "/contact/")
        self.assertEqual(Inquiry.objects.count(), n + 1)
        for bad in [{"phone": "123"}, {"agree": ""}, {"name": ""}, {"message": "가" * 1001}]:
            self.assertEqual(self.client.post("/contact/", GOOD | bad).status_code, 200)
        self.assertEqual(Inquiry.objects.count(), n + 1)

    def test_자동_등록과_반복_문의를_막는다(self):
        n = Inquiry.objects.count()
        self.client.post("/contact/", GOOD | {"website": "http://spam"})
        self.assertEqual(Inquiry.objects.count(), n)
        for _ in range(5):
            self.client.post("/contact/", GOOD)
        self.assertEqual(Inquiry.objects.count(), n + 3)

    def test_관리자는_로그인해야_하고_사진을_올리면_사이트에_나온다(self):
        self.assertEqual(self.client.get("/admin/studio/inquiry/").status_code, 302)
        self.client.force_login(User.objects.get(username="studio"))
        self.assertContains(self.client.get("/admin/studio/inquiry/"), "백이안")
        w = Work.objects.first()
        data = {"title": "새 이름", "kind": "house", "place": "양평", "year": 2025, "area": "10", "structure": "목구조", "summary": "소개", "body": "설명", "art": "house", "order": 1, "public": "on"}
        buf = BytesIO()
        Image.new("RGB", (8, 8)).save(buf, "PNG")
        with self.settings(MEDIA_ROOT=self.enterContext(__import__("tempfile").TemporaryDirectory())):
            self.assertContains(self.client.post(f"/admin/studio/work/{w.pk}/change/", data | {"image": SimpleUploadedFile("a.png", b"not image")}), "이미지")
            self.assertEqual(self.client.post(f"/admin/studio/work/{w.pk}/change/", data | {"image": SimpleUploadedFile("a.png", buf.getvalue())}).status_code, 302)
            w.refresh_from_db()
            self.assertContains(self.client.get(f"/works/{w.pk}/"), w.image.url)

    def test_본문의_HTML은_그대로_실행되지_않는다(self):
        p = Post.objects.create(title="x", body="<script>alert(1)</script>", date="2026-01-01")
        self.assertNotContains(self.client.get(f"/journal/{p.pk}/"), "<script>")
