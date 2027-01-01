from django.contrib import admin
from django.urls import include, path, re_path

from api.views import client_route, home, log_entry, residents_group, sitemap

urlpatterns = [
    path("admin/", admin.site.urls),
    path("api/", include("api.urls")),
    path("", home),
    path("sitemap.xml", sitemap),
    re_path(r"^logboek/(?P<slug>[a-z0-9-]+)/?$", log_entry),
    re_path(r"^bewoners/(?P<slug>[^/]+)/?$", residents_group),
    # Everything else is an Angular route.
    re_path(r"^(?!api/|admin/|static/).*$", client_route),
]
