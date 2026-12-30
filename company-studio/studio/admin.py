from django.contrib import admin
from django.utils.html import format_html

from .models import Inquiry, Post, Work


@admin.register(Work)
class WorkAdmin(admin.ModelAdmin):
    list_display = ["thumb", "title", "kind", "place", "year", "order", "public"]
    list_display_links = ["thumb", "title"]
    list_editable = ["order", "public"]
    list_filter = ["kind", "public"]
    search_fields = ["title", "place"]

    @admin.display(description="사진")
    def thumb(self, obj):
        return format_html('<img src="{}" alt="" style="width:96px;height:60px;object-fit:cover">', obj.picture)


@admin.register(Post)
class PostAdmin(admin.ModelAdmin):
    list_display = ["title", "date", "public"]
    list_editable = ["public"]


@admin.register(Inquiry)
class InquiryAdmin(admin.ModelAdmin):
    list_display = ["name", "status", "kind", "place", "phone", "budget", "created"]
    list_editable = ["status"]
    list_filter = ["status", "kind"]
    search_fields = ["name", "phone", "place"]
    readonly_fields = ["name", "phone", "kind", "place", "budget", "message", "created"]

    def has_add_permission(self, request):
        return False
