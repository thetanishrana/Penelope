from rest_framework.pagination import PageNumberPagination


class StandardResultsSetPagination(PageNumberPagination):
    """Standard pagination for all API endpoints.

    Defaults to 20 items per page with a maximum of 100.
    Clients can control page size via the ``page_size`` query parameter.
    """

    page_size = 20
    page_size_query_param = "page_size"
    max_page_size = 100
