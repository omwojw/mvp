from datetime import timedelta

from django.contrib import messages
from django.shortcuts import get_object_or_404, redirect, render
from django.utils import timezone

from .forms import InquiryForm
from .models import Inquiry, Post, Work


def home(request):
    return render(request, "studio/home.html", {"works": Work.objects.filter(public=True)[:4], "posts": Post.objects.filter(public=True)[:3]})


def works(request):
    kind = request.GET.get("kind")
    rows = Work.objects.filter(public=True)
    if kind in Work.Kind.values:
        rows = rows.filter(kind=kind)
    return render(request, "studio/works.html", {"works": rows, "kind": kind, "kinds": Work.Kind.choices})


def work(request, pk):
    obj = get_object_or_404(Work, pk=pk, public=True)
    ids = list(Work.objects.filter(public=True).values_list("pk", flat=True))
    return render(request, "studio/work.html", {"work": obj, "next": Work.objects.get(pk=ids[(ids.index(obj.pk) + 1) % len(ids)])})


def journal(request):
    return render(request, "studio/journal.html", {"posts": Post.objects.filter(public=True)})


def post(request, pk):
    return render(request, "studio/post.html", {"post": get_object_or_404(Post, pk=pk, public=True)})


def contact(request):
    form = InquiryForm(request.POST or None)
    if request.method == "POST" and form.is_valid():
        recent = Inquiry.objects.filter(phone=form.cleaned_data["phone"], created__gt=timezone.now() - timedelta(hours=1)).count()
        if recent >= 3:
            form.add_error(None, "같은 연락처로 문의가 여러 번 접수됐습니다. 곧 연락드리겠습니다.")
        else:
            if not form.cleaned_data["website"]:
                form.save()
            messages.success(request, "문의를 접수했습니다. 영업일 2일 안에 연락드리겠습니다.")
            return redirect("contact")
    return render(request, "studio/contact.html", {"form": form})
