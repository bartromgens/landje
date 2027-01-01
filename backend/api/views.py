from django.conf import settings
from django.contrib.auth import authenticate, login, logout
from django.http import FileResponse, Http404, HttpRequest, HttpResponse
from django.views.decorators.csrf import ensure_csrf_cookie
from django.views.decorators.gzip import gzip_page
from drf_spectacular.utils import extend_schema
from rest_framework import status
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import AllowAny
from rest_framework.request import Request
from rest_framework.response import Response

from api.link_previews import (
    entry_page,
    group_page,
    not_indexed_page,
    page_preview,
    sitemap_xml,
)
from api.page_text import with_text
from api.preload import home_page
from api.serializers import (
    ClientConfigSerializer,
    LoginSerializer,
    UserSerializer,
)

# Pages that exist, but are not for search engines.
PRIVATE_PAGES = ("/login", "/status")


@extend_schema(responses=ClientConfigSerializer)
@api_view(["GET"])
@permission_classes([AllowAny])
def client_config(request: Request) -> Response:
    """Runtime config for the frontend, so one image serves every environment."""
    return Response(
        {
            "sentry_dsn": settings.SENTRY_DSN,
            "environment": settings.SENTRY_ENVIRONMENT,
            "release": settings.GIT_SHA,
        }
    )


@extend_schema(responses={200: UserSerializer, 204: None})
@api_view(["GET"])
@permission_classes([AllowAny])
@ensure_csrf_cookie
def me(request: Request) -> Response:
    """The logged-in user, or 204 when logged out. Also sets the CSRF cookie."""
    if not request.user.is_authenticated:
        return Response(status=status.HTTP_204_NO_CONTENT)
    return Response(UserSerializer(request.user).data)


@extend_schema(request=LoginSerializer, responses={200: UserSerializer, 400: None})
@api_view(["POST"])
@permission_classes([AllowAny])
def login_view(request: Request) -> Response:
    serializer = LoginSerializer(data=request.data)
    serializer.is_valid(raise_exception=True)
    user = authenticate(
        request._request,
        username=serializer.validated_data["username"],
        password=serializer.validated_data["password"],
    )
    if user is None:
        return Response(
            {"detail": "Invalid username or password."}, status=status.HTTP_400_BAD_REQUEST
        )
    login(request._request, user)
    return Response(UserSerializer(user).data)


@extend_schema(request=None, responses={204: None})
@api_view(["POST"])
def logout_view(request: Request) -> Response:
    logout(request._request)
    return Response(status=status.HTTP_204_NO_CONTENT)


def spa_index(request: HttpRequest) -> FileResponse:
    """Serve the Angular index.html for client-side routes."""
    index = settings.FRONTEND_DIST / "index.html"
    if not index.is_file():
        raise Http404("Frontend build not found.")
    return FileResponse(index.open("rb"), content_type="text/html")


def not_indexed(status_code: int) -> HttpResponse:
    """index.html with `noindex`, for a private page or an address that does not exist."""
    page = not_indexed_page(settings.FRONTEND_DIST)
    if page is None:
        raise Http404("Frontend build not found.")
    return HttpResponse(page, status=status_code)


@gzip_page
def client_route(request: HttpRequest) -> HttpResponse | FileResponse:
    """An Angular route: a public page with a link preview of its own, a private page, or an
    address that does not exist."""
    page = page_preview(settings.FRONTEND_DIST, request.path_info)
    if page is not None:
        path = request.path_info.rstrip("/")
        return HttpResponse(with_text(settings.FRONTEND_DIST, page, path))
    if request.path_info.rstrip("/") in PRIVATE_PAGES:
        return not_indexed(200)
    # Without the list of pages there is no telling which addresses exist.
    if not (settings.FRONTEND_DIST / "content" / "previews.json").is_file():
        return spa_index(request)
    return not_indexed(404)


@gzip_page
def log_entry(request: HttpRequest, slug: str) -> HttpResponse | FileResponse:
    """The page of a logbook entry: index.html with a link preview of its own."""
    page = entry_page(settings.FRONTEND_DIST, slug)
    if page is not None:
        return HttpResponse(with_text(settings.FRONTEND_DIST, page, f"/logboek/{slug}"))
    if not (settings.FRONTEND_DIST / "content" / "logboek.json").is_file():
        return spa_index(request)
    return not_indexed(404)


@gzip_page
def residents_group(request: HttpRequest, slug: str) -> HttpResponse | FileResponse:
    """The page "Wie woont hier" opened at a group, with a link preview of that group."""
    dist = settings.FRONTEND_DIST
    page = group_page(dist, slug)
    if page is not None:
        return HttpResponse(with_text(dist, page, "/bewoners"))
    if not (dist / "content" / "previews.json").is_file():
        return spa_index(request)
    # The app shows the whole page for an unknown group, so its text is here too.
    unknown = not_indexed(404).content.decode()
    return HttpResponse(with_text(dist, unknown, "/bewoners"), status=404)


def sitemap(request: HttpRequest) -> HttpResponse:
    xml = sitemap_xml(settings.FRONTEND_DIST)
    if xml is None:
        raise Http404("Frontend build not found.")
    return HttpResponse(xml, content_type="application/xml")


@gzip_page
def home(request: HttpRequest) -> HttpResponse | FileResponse:
    """The home page: index.html that preloads the large photo, with its text."""
    page = home_page(settings.FRONTEND_DIST)
    response = (
        spa_index(request)
        if page is None
        else HttpResponse(with_text(settings.FRONTEND_DIST, page, "/"))
    )
    # It changes under the same name, so as short as the other static files.
    response["Cache-Control"] = "max-age=60, public"
    return response
