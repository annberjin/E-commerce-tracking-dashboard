"""Page addresses. Every page is the same single-page application (web/build/client/index.html); it
draws itself from the JSON API and metadata. The server still checks sign-in and the screen
entitlement before it sends a page, so a typed address is refused exactly like an API call."""
import base64
import hashlib
import os
import re

from flask import Blueprint, Response, abort, current_app, g, redirect

from .auth import current_user, requires, signed_in

bp = Blueprint('pages', __name__)

# Menu entries, shown only when the role is entitled to the screen or report (RoleEntitlement).
NAVIGATION = [
    ('SCREEN', 'DASHBOARD', 'Dashboard', '/dashboard'),
    ('SCREEN', 'CATALOG', 'Shop', '/catalog'),
    ('SCREEN', 'MY_ORDERS', 'My orders', '/orders'),
    ('SCREEN', 'ORDERS', 'Orders', '/orders'),
    ('SCREEN', 'PRODUCTS', 'Products', '/products'),
    ('SCREEN', 'LOW_STOCK', 'Low stock', '/products?low_stock=1'),
    ('SCREEN', 'ACCOUNTS', 'Accounts', '/accounts'),
    ('SCREEN', 'AUDIT_TRAIL', 'Audit trail', '/audit'),
    ('SCREEN', 'REJECTED_OPERATIONS', 'Rejected operations', '/rejected'),
    ('REPORT', 'WAREHOUSE', 'Reports', '/reports'),
    ('SCREEN', 'METADATA', 'Metadata', '/metadata'),
    ('SCREEN', 'CONTROL', 'Control', '/control'),
]

# React Router writes a few small inline scripts into index.html. The Content Security Policy allows
# exactly those, by their hashes, so 'unsafe-inline' is never needed.
INLINE_SCRIPT = re.compile(r'<script(?![^>]*\ssrc=)[^>]*>(.*?)</script>', re.S)


def menu(user):
    """The menu entries this person's role is entitled to, in menu order."""
    items = []
    for kind, name, label, url in NAVIGATION:
        if user.can(kind, name) and url not in [i['url'] for i in items]:
            items.append({'label': label, 'url': url})
    return items


def shell(status=200):
    """The application page, with the hashes of its inline scripts for the security headers."""
    try:
        with open(os.path.join(current_app.static_folder, 'index.html'), encoding='utf-8') as page:
            html = page.read()
    except FileNotFoundError:
        return Response('The web interface has not been built yet. Run "npm ci" and "npm run build" in the web folder.',
                        status, mimetype='text/plain')
    g.script_hashes = ["'sha256-%s'" % base64.b64encode(hashlib.sha256(script.encode()).digest()).decode()
                       for script in INLINE_SCRIPT.findall(html)]
    return Response(html, status, mimetype='text/html')


@bp.get('/login')
def login():
    return shell()


@bp.get('/')
@signed_in
def home():
    url = next(iter(i['url'] for i in menu(current_user())), None)
    if url is None:
        abort(403)
    return redirect(url)


@bp.get('/dashboard')
@requires('SCREEN', 'DASHBOARD')
def dashboard():
    return shell()


@bp.get('/orders')
@requires('SCREEN', 'ORDERS', 'MY_ORDERS')
def orders():
    return shell()


@bp.get('/orders/<int:order_id>')
@requires('SCREEN', 'ORDER_DETAIL')
def order(order_id):
    return shell()


@bp.get('/catalog')
@requires('SCREEN', 'CATALOG')
def catalog():
    return shell()


@bp.get('/products')
@requires('SCREEN', 'PRODUCTS', 'LOW_STOCK')
def products():
    return shell()


@bp.get('/accounts')
@requires('SCREEN', 'ACCOUNTS')
def accounts():
    return shell()


@bp.get('/audit')
@requires('SCREEN', 'AUDIT_TRAIL')
def audit():
    return shell()


@bp.get('/rejected')
@requires('SCREEN', 'REJECTED_OPERATIONS')
def rejected():
    return shell()


@bp.get('/metadata')
@requires('SCREEN', 'METADATA')
def metadata():
    return shell()


@bp.get('/reports')
@requires('REPORT', 'WAREHOUSE', 'MONTHLY_SALES')
def reports():
    return shell()


@bp.get('/control')
@requires('SCREEN', 'CONTROL')
def control():
    return shell()
