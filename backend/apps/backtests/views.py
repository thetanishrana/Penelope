from rest_framework import viewsets, status
from rest_framework.decorators import action
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from apps.backtests.models import BacktestRun
from apps.backtests.serializers import (
    BacktestRunCreateSerializer,
    BacktestRunDetailSerializer,
    BacktestRunListSerializer,
    BacktestTradeSerializer,
)
from apps.backtests.tasks import run_backtest
from common.pagination import StandardResultsSetPagination


class BacktestRunViewSet(viewsets.ModelViewSet):
    permission_classes = [IsAuthenticated]
    pagination_class = StandardResultsSetPagination
    http_method_names = ["get", "post", "delete", "head", "options"]

    def get_queryset(self):
        return BacktestRun.objects.filter(user=self.request.user)

    def get_serializer_class(self):
        if self.action == "create":
            return BacktestRunCreateSerializer
        if self.action == "list":
            return BacktestRunListSerializer
        return BacktestRunDetailSerializer

    def create(self, request, *args, **kwargs):
        serializer = self.get_serializer(
            data=request.data, context={"request": request}
        )
        serializer.is_valid(raise_exception=True)
        run = serializer.save()

        # Dispatch celery task
        run_backtest.delay(run.id)

        detail = BacktestRunDetailSerializer(run)
        return Response(detail.data, status=status.HTTP_201_CREATED)

    @action(detail=True, methods=["get"], url_path="trades")
    def trades(self, request, pk=None):
        run = self.get_object()
        trades_qs = run.trades.select_related("stock").all()

        page = self.paginate_queryset(trades_qs)
        if page is not None:
            serializer = BacktestTradeSerializer(page, many=True)
            return self.get_paginated_response(serializer.data)

        serializer = BacktestTradeSerializer(trades_qs, many=True)
        return Response(serializer.data)
