"""The connection to the database.

- ``base``     - the class every table is built on
- ``session``  - opens the connection; ``get_db`` hands one to each request
- ``registry`` - all tables together, for Alembic

There is one engine and one ``Base``. Do not create a second one.
"""
