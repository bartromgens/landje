from django.conf import settings
from django.contrib.auth import authenticate, login, logout
from django.http import FileResponse, Http404, HttpRequest, HttpResponse
from django.views.decorators.csrf import ensure_csrf_cookie
from drf_spectacular.utils import extend_schema
from rest_framework import status
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import AllowAny
from rest_framework.request import Request
from rest_framework.response import Response

from api.link_previews import entry_page, page_preview
from api.preload import home_page
from api.serializers import (
    ClientConfigSerializer,
    LoginSerializer,
    UserSerializer,
)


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


def client_route(request: HttpRequest) -> HttpResponse | FileResponse:
    """An Angular route: index.html, with a link preview of its own for some pages."""
    page = page_preview(settings.FRONTEND_DIST, request.path_info)
    return spa_index(request) if page is None else HttpResponse(page)


def log_entry(request: HttpRequest, slug: str) -> HttpResponse | FileResponse:
    """The page of a logbook entry: index.html with a link preview of its own."""
    page = entry_page(settings.FRONTEND_DIST, slug)
    return spa_index(request) if page is None else HttpResponse(page)


def home(request: HttpRequest) -> HttpResponse | FileResponse:
    """The home page: index.html that preloads the large photo."""
    page = home_page(settings.FRONTEND_DIST)
    response = spa_index(request) if page is None else HttpResponse(page)
    # It changes under the same name, so as short as the other static files.
    response["Cache-Control"] = "max-age=60, public"
    return response
