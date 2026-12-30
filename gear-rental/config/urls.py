from django.contrib.auth.views import LoginView, LogoutView
from django.urls import path

from rental import views

urlpatterns = [
    path("", views.products, name="products"),
    path("gear/<int:pk>/", views.product, name="product"),
    path("cart/", views.cart, name="cart"),
    path("cart/add/<int:pk>/", views.cart_set, name="cart_set"),
    path("checkout/", views.checkout, name="checkout"),
    path("rentals/", views.rentals, name="rentals"),
    path("rentals/items/<int:pk>/cancel/", views.cancel, name="cancel"),
    path("staff/", views.staff, name="staff"),
    path("staff/<int:pk>/pickup/", views.pickup, name="pickup"),
    path("staff/<int:pk>/return/", views.give_back, name="return"),
    path("login/", LoginView.as_view(), name="login"),
    path("logout/", LogoutView.as_view(), name="logout"),
]
