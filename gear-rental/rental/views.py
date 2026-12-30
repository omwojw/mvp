from datetime import date, timedelta

from django.contrib import messages
from django.contrib.auth.decorators import login_required, user_passes_test
from django.shortcuts import get_object_or_404, redirect, render
from django.utils import timezone
from django.views.decorators.http import require_POST

from . import services
from .models import Product, Rental


def period(request):
    """화면 전체에서 같은 대여 기간을 쓰도록 세션에 보관한다."""
    today = timezone.localdate()
    try:
        start = date.fromisoformat(request.GET.get("start") or request.session.get("start", ""))
        end = date.fromisoformat(request.GET.get("end") or request.session.get("end", ""))
        if start < today or end < start or (end - start).days >= services.MAX_DAYS:
            raise ValueError
    except ValueError:
        if "start" in request.GET:
            messages.error(request, f"대여 기간은 오늘 이후 최대 {services.MAX_DAYS}일까지 선택할 수 있습니다.")
        start, end = today + timedelta(days=3), today + timedelta(days=5)
    request.session["start"], request.session["end"] = start.isoformat(), end.isoformat()
    return {"start": start, "end": end, "days": (end - start).days + 1, "today": today}


def cart_count(request):
    return {"cart_count": sum(request.session.get("cart", {}).values())}


def products(request):
    p = period(request)
    items = list(Product.objects.order_by("id"))
    left = services.remaining(items, p["start"], p["end"])
    category = request.GET.get("category", "")
    categories = list(dict.fromkeys(i.category for i in items))
    items = [i for i in items if not category or i.category == category]
    for i in items:
        i.left = max(0, min(left[i.id]))
        i.total = i.daily * p["days"]
    return render(request, "products.html", p | {"products": items, "categories": categories, "category": category})


def product(request, pk):
    item = get_object_or_404(Product, pk=pk)
    p = period(request)
    first = p["today"] - timedelta(days=(p["today"].weekday() + 1) % 7)
    last = first + timedelta(days=34)
    left = services.remaining([item], first, last)[item.id]
    calendar = [{"day": d, "left": max(0, n), "past": d < p["today"], "on": p["start"] <= d <= p["end"]}
                for d, n in zip(services.date_range(first, last), left)]
    item.left = max(0, min(services.remaining([item], p["start"], p["end"])[item.id]))
    return render(request, "product.html", p | {"item": item, "calendar": calendar, "total": item.daily * p["days"], "options": range(1, item.left + 1)})


def number(value):
    try:
        return max(0, int(value))
    except (TypeError, ValueError):
        return 0


@require_POST
def cart_set(request, pk):
    item = get_object_or_404(Product, pk=pk)
    bag = request.session.get("cart", {})
    bag[str(pk)] = min(number(request.POST.get("qty")), item.stock)
    request.session["cart"] = {k: v for k, v in bag.items() if v}
    return redirect("cart")


def cart(request):
    p = period(request)
    bag = request.session.get("cart", {})
    items = list(Product.objects.filter(id__in=bag).order_by("id"))
    left = services.remaining(items, p["start"], p["end"])
    for i in items:
        i.qty, i.left = bag[str(i.id)], max(0, min(left[i.id]))
        i.fee, i.short = i.daily * i.qty * p["days"], bag[str(i.id)] > i.left
        i.options = range(0, max(i.left, i.qty) + 1)
    fee, deposit = sum(i.fee for i in items), sum(i.deposit * i.qty for i in items)
    return render(request, "cart.html", p | {"items": items, "fee": fee, "deposit": deposit, "total": fee + deposit, "blocked": any(i.short for i in items)})


@require_POST
@login_required
def checkout(request):
    p = period(request)
    name, phone = request.POST.get("name", "").strip()[:30], request.POST.get("phone", "").strip()[:20]
    try:
        if not name or not phone:
            raise services.RentalError("이름과 연락처를 입력해 주세요.")
        bag = {int(k): v for k, v in request.session.get("cart", {}).items()}
        services.reserve(request.user, name, phone, p["start"], p["end"], bag)
    except services.RentalError as e:
        messages.error(request, str(e))
        return redirect("cart")
    request.session["cart"] = {}
    messages.success(request, "예약이 확정되었습니다.")
    return redirect("rentals")


@login_required
def rentals(request):
    return render(request, "rentals.html", {"rentals": Rental.objects.filter(user=request.user).prefetch_related("items__product").order_by("-start", "-id")})


@require_POST
@login_required
def cancel(request, pk):
    try:
        fee, deposit = services.cancel_item(request.user, pk)
        messages.success(request, f"취소했습니다. 대여료 {fee:,}원과 보증금 {deposit:,}원이 환불됩니다.")
    except services.RentalError as e:
        messages.error(request, str(e))
    return redirect("rentals")


staff_only = user_passes_test(lambda u: u.is_active and u.is_staff)


@staff_only
def staff(request):
    today = timezone.localdate()
    every = Rental.objects.prefetch_related("items__product")
    out = list(every.filter(status="OUT").order_by("end"))
    items = list(Product.objects.order_by("id"))
    days = services.date_range(today, today + timedelta(days=13))
    left = services.remaining(items, days[0], days[-1])
    grid = [{"item": i, "cells": [{"left": max(0, n), "level": "none" if n <= 0 else "low" if n / i.stock <= .34 else "mid" if n < i.stock else "full"}
                                  for n in left[i.id]]} for i in items]
    stock = sum(i.stock for i in items)
    return render(request, "staff.html", {
        "today": today, "days": days, "grid": grid, "pickups": every.filter(status="RESERVED", start__lte=today).order_by("start"),
        "late": [r for r in out if r.end < today], "due": [r for r in out if r.end == today],
        "out": sum(i.qty for r in out for i in r.live_items), "stock": stock,
        "done": every.filter(status="RETURNED").order_by("-returned_on", "-id")[:3]})


def staff_action(request, action):
    try:
        messages.success(request, action())
    except services.RentalError as e:
        messages.error(request, str(e))
    return redirect("staff")


@require_POST
@staff_only
def pickup(request, pk):
    def run():
        services.pick_up(pk)
        return "수령 처리했습니다."
    return staff_action(request, run)


@require_POST
@staff_only
def give_back(request, pk):
    def run():
        r = services.return_rental(pk, number(request.POST.get("damage")))
        extra = f" 추가 청구 {r.extra_charge:,}원" if r.extra_charge else ""
        return f"{r.name}님 반납 완료. 연체료 {r.late_fee:,}원, 파손 {r.damage_fee:,}원을 빼고 보증금 {r.deposit_refund:,}원을 환불합니다.{extra}"
    return staff_action(request, run)
