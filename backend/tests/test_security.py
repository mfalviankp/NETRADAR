import unittest

from app.security.guards import (
    validate_access,
)

from app.security.middleware import (
    LocalSecurityMiddleware,
)


# ==========================================
# TEST SCOPE BUILDER
# ==========================================

def make_scope(
    client="127.0.0.1",
    host="127.0.0.1:8000",
    origin=None,
    scope_type="http",
    extra_headers=None,
):

    headers = [
        (b"host", host.encode("ascii")),
    ]

    if origin is not None:

        headers.append(
            (b"origin", origin.encode("ascii"))
        )

    if extra_headers:

        headers.extend(extra_headers)

    return {

        "type": scope_type,
        "asgi": {"version": "3.0", "spec_version": "2.5"},

        "client": (client, 50000),

        "method": "GET",

        "path": "/api/health",

        "headers": headers,

    }


# ==========================================
# SECURITY GUARD TESTS
# ==========================================

class SecurityGuardTests(unittest.TestCase):

    def test_local_client_allowed(self):

        self.assertIsNone(
            validate_access(make_scope())
        )


    def test_trusted_frontend_allowed(self):

        scope = make_scope(
            origin="http://127.0.0.1:5173"
        )

        self.assertIsNone(
            validate_access(scope)
        )


    def test_remote_client_rejected(self):

        scope = make_scope(
            client="192.168.1.100"
        )

        self.assertEqual(
            validate_access(scope)[0],
            403,
        )


    def test_untrusted_host_rejected(self):

        scope = make_scope(
            host="untrusted.example:8000"
        )

        self.assertEqual(
            validate_access(scope)[0],
            403,
        )


    def test_untrusted_origin_rejected(self):

        scope = make_scope(
            origin="https://untrusted.example"
        )

        self.assertEqual(
            validate_access(scope)[0],
            403,
        )


    def test_null_origin_rejected(self):

        scope = make_scope(
            origin="null"
        )

        self.assertEqual(
            validate_access(scope)[0],
            403,
        )


    def test_duplicate_host_rejected(self):

        scope = make_scope(
            extra_headers=[
                (b"host", b"localhost:8000")
            ]
        )

        self.assertEqual(
            validate_access(scope)[0],
            403,
        )


    def test_missing_host_rejected(self):

        scope = make_scope()

        scope["headers"] = []

        self.assertEqual(
            validate_access(scope)[0],
            403,
        )


    def test_cross_site_request_rejected(self):

        scope = make_scope(
            extra_headers=[
                (b"sec-fetch-site", b"cross-site")
            ]
        )

        self.assertEqual(
            validate_access(scope)[0],
            403,
        )


    def test_oversized_identity_rejected(self):

        scope = make_scope(
            extra_headers=[
                (
                    b"x-network-identity",
                    b"x" * 4097,
                )
            ]
        )

        self.assertEqual(
            validate_access(scope)[0],
            431,
        )


    def test_duplicate_identity_rejected(self):

        scope = make_scope(
            extra_headers=[
                (b"x-network-identity", b"first"),
                (b"x-network-identity", b"second"),
            ]
        )

        self.assertEqual(
            validate_access(scope)[0],
            400,
        )


# ==========================================
# ASGI MIDDLEWARE TESTS
# ==========================================

class SecurityMiddlewareTests(
    unittest.IsolatedAsyncioTestCase
):

    async def run_middleware(self, scope):

        messages = []

        async def inner_app(
            scope,
            receive,
            send,
        ):

            if scope["type"] == "websocket":

                await send({
                    "type": "websocket.accept",
                })

                return

            await send({

                "type": "http.response.start",

                "status": 200,

                "headers": [],

            })

            await send({

                "type": "http.response.body",

                "body": b"OK",

            })


        async def receive():

            return {
                "type": "http.request",
                "body": b"",
                "more_body": False,
            }


        async def send(message):

            messages.append(message)


        middleware = LocalSecurityMiddleware(
            inner_app
        )

        await middleware(
            scope,
            receive,
            send,
        )

        return messages


    async def test_security_headers_added(self):

        messages = await self.run_middleware(
            make_scope()
        )

        response = messages[0]

        headers = dict(
            response["headers"]
        )

        self.assertEqual(
            response["status"],
            200,
        )

        self.assertEqual(
            headers[b"cache-control"],
            b"no-store",
        )

        self.assertEqual(
            headers[b"x-content-type-options"],
            b"nosniff",
        )

        self.assertEqual(
            headers[b"x-frame-options"],
            b"DENY",
        )


    async def test_http_access_denied(self):

        messages = await self.run_middleware(

            make_scope(
                origin="https://untrusted.example"
            )

        )

        self.assertEqual(
            messages[0]["status"],
            403,
        )


    async def test_trusted_websocket_allowed(self):

        messages = await self.run_middleware(

            make_scope(
                scope_type="websocket",
                origin="http://127.0.0.1:5173",
            )

        )

        self.assertEqual(
            messages[0]["type"],
            "websocket.accept",
        )


    async def test_untrusted_websocket_rejected(self):

        messages = await self.run_middleware(

            make_scope(
                scope_type="websocket",
                origin="https://untrusted.example",
            )

        )

        self.assertEqual(
            messages[0]["type"],
            "websocket.close",
        )

        self.assertEqual(
            messages[0]["code"],
            1008,
        )


if __name__ == "__main__":

    unittest.main()
