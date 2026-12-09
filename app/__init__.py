"""E-commerce Order Tracking Dashboard: the application service and web interface.

    flask --app app run            (development server)
    python3 -m app                 (the same, on http://127.0.0.1:5000)

The web interface is a single-page application built from web/ (npm run build); this service sends
its files and answers its JSON API.
"""
from datetime import timedelta
import logging
import uuid

from flask import Flask, g, jsonify, request
from flask_wtf.csrf import CSRFError, CSRFProtect

from .config import Settings
from .db import Database, DatabaseError
from .grids import CountCache
from .metadata import Metadata


def create_app(settings=None):
    settings = settings or Settings()
    # The built web interface is the static folder, served from the site root (/assets/..., /theme.js).
    app = Flask(__name__, static_folder=settings.web_dir, static_url_path='')
    app.config.update(
        SECRET_KEY=settings.secret_key,
        SESSION_COOKIE_HTTPONLY=True,
        SESSION_COOKIE_SAMESITE='Lax',
        SESSION_COOKIE_SECURE=settings.cookie_secure,
        PERMANENT_SESSION_LIFETIME=timedelta(hours=8),
        WTF_CSRF_TIME_LIMIT=None,
        JSON_SORT_KEYS=False,
    )
    CSRFProtect(app)
    db = Database(settings)
    app.extensions.update(settings=settings, db=db, meta=Metadata(db), counts=CountCache())

    # Failed and unconfirmed operations also go to a local file, for when the database cannot record them.
    handler = logging.FileHandler(settings.log_file)
    handler.setFormatter(logging.Formatter('%(asctime)s %(levelname)s %(name)s %(message)s'))
    for name in ('app', 'app.db'):
        logging.getLogger(name).addHandler(handler)
    app.logger.addHandler(handler)
    if settings.secret_key_is_random:
        app.logger.warning('APP_SECRET_KEY is not set; sign-ins will end when the application restarts.')

    from . import api, control, pages
    app.register_blueprint(pages.bp)
    app.register_blueprint(api.bp)
    app.register_blueprint(control.bp)

    @app.before_request
    def assign_reference():
        # One reference per request. Procedures store it as the correlation ID of every history row
        # they write, and error messages show it so a user can quote it.
        g.context = str(uuid.uuid4())

    @app.after_request
    def security_headers(response):
        scripts = ' '.join(["'self'", *g.get('script_hashes', [])])  # the page's own inline scripts, by hash
        response.headers['Content-Security-Policy'] = (f"default-src 'self'; script-src {scripts}; style-src 'self'; img-src 'self' data:; "
                                                       "frame-ancestors 'none'; base-uri 'self'; form-action 'self'")
        response.headers['X-Content-Type-Options'] = 'nosniff'
        response.headers['Referrer-Policy'] = 'same-origin'
        response.headers['X-Frame-Options'] = 'DENY'
        if request.path.startswith('/api/'):
            response.headers['Cache-Control'] = 'no-store'
        return response

    def error_response(code, status=None):
        info = app.extensions['meta'].error(code)
        if code in ('unconfirmed', 'unexpected') or info['class'] == 'CRITICAL':
            app.logger.error('operation %s failed with %s (%s)', request.path, code, g.get('context'))
        if request.path.startswith('/api/'):
            return jsonify({'outcome': 'error', **info, 'reference': g.get('context')}), status or info['status']
        # A page address gets the application with the error's status; the application then asks the API
        # and shows the same catalog message in place.
        return pages.shell(status or info['status'])

    @app.errorhandler(DatabaseError)
    def database_error(exc):
        return error_response(exc.code)

    @app.errorhandler(CSRFError)
    def csrf_error(exc):
        return error_response('invalid:csrf', 400)

    @app.errorhandler(403)
    def forbidden(exc):
        return error_response('forbidden', 403)

    @app.errorhandler(404)
    def not_found(exc):
        return error_response('not_found:page', 404)

    @app.errorhandler(500)
    def internal_error(exc):
        return error_response('unexpected', 500)

    return app
