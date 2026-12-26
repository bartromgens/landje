from django.contrib.auth.models import User
from rest_framework import serializers


class UserSerializer(serializers.ModelSerializer[User]):
    class Meta:
        model = User
        fields = ["id", "username"]


class LoginSerializer(serializers.Serializer[None]):
    username = serializers.CharField()
    password = serializers.CharField(write_only=True)


class ClientConfigSerializer(serializers.Serializer[None]):
    sentry_dsn = serializers.CharField()
    environment = serializers.CharField()
    release = serializers.CharField()
