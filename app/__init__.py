"""The server of CivicWatch: the API that the website and the phone app talk to.

Where everything is
-------------------
The project has these parts, each in a folder of its own:

=============  =============================================================
``app/``       this server (Python, FastAPI). Runs on Render.
``src/``       the website (TypeScript, React). Runs on Vercel.
``mobile/``    the phone app (Dart, Flutter). Becomes an APK.
``api/``       two small functions that send emails. Run on Vercel, which
               only finds them in a folder with this name.
``shared/``    texts the server and the website both use.
``public/``    pictures and icons of the website.
``tools/``     helpers for trying everything out on one computer.
``docs/``      written instructions.
=============  =============================================================

Inside the server, a request passes through these folders from top to bottom:

======================  ====================================================
``main.py``             starts the server
``api/v1/endpoints/``   the addresses, such as ``POST /reports``. One file
                        for every topic
``schemas/``            what a request must look like, and what the answer
                        contains
``services/``           the rules: who may do what, and what happens then
``repositories/``       longer database questions about users and departments
``models/``             the tables of the database
======================  ====================================================

And around them:

======================  ====================================================
``core/``               settings, passwords, error messages, the log
``db/``                 the connection to the database
``migrations/``         every change to the tables, in order. Never edit an
                        old one, add a new one
``data/``               lists that come with the server: hospitals and places
``tests/``              automatic checks. Run them with ``pytest``
======================  ====================================================

Example: a citizen sends a report. ``api/v1/endpoints/reports.py`` receives it,
``schemas/report.py`` checks the fields, ``services/reports/report_service.py``
applies the rules and saves a ``models/report.py`` row.
"""

__version__ = "1.0.0"
