from django.conf import settings
from django.conf.urls.static import static
from django.contrib import admin
from django.urls import path

from studio import views

admin.site.site_header = "터무늬 건축사사무소 관리"
admin.site.site_title = "터무늬 관리"
admin.site.index_title = "사이트 관리"

urlpatterns = [
    path("admin/", admin.site.urls),
    path("", views.home, name="home"),
    path("works/", views.works, name="works"),
    path("works/<int:pk>/", views.work, name="work"),
    path("journal/", views.journal, name="journal"),
    path("journal/<int:pk>/", views.post, name="post"),
    path("contact/", views.contact, name="contact"),
] + static(settings.MEDIA_URL, document_root=settings.MEDIA_ROOT)
