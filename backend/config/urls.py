from django.contrib import admin
from django.urls import include, path, re_path

from api.views import home, log_entry, spa_index

urlpatterns = [
    path("admin/", admin.site.urls),
    path("api/", include("api.urls")),
    path("", home),
    re_path(r"^logboek/(?P<slug>[a-z0-9-]+)/?$", log_entry),
    # Everything else is an Angular route.
    re_path(r"^(?!api/|admin/|static/).*$", spa_index),
]
