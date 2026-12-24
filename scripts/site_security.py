"""One policy for the HTML fallback, static hosts with _headers and local preview."""
CSP = ("default-src 'none'; script-src 'self'; style-src 'self'; font-src 'self'; "
       "img-src 'self'; connect-src 'self'; base-uri 'none'; object-src 'none'; "
       "form-action 'none'; frame-src 'none'; manifest-src 'self'; worker-src 'self'")
HEADERS = {
    "Content-Security-Policy": CSP + "; frame-ancestors 'none'",
    "Referrer-Policy": "no-referrer",
    "X-Content-Type-Options": "nosniff",
    "Permissions-Policy": "camera=(), microphone=(), geolocation=(), payment=(), usb=()",
    "X-Frame-Options": "DENY",
}


def static_headers():
    return "/*\n" + "".join(f"  {name}: {value}\n" for name, value in HEADERS.items())
