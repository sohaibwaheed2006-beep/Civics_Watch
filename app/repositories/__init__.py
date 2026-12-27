"""Longer database questions, kept apart so the services stay readable.

- ``user_repository``       - finding, listing and counting users
- ``department_repository`` - the same for departments

They only ask and never save: ``commit`` is up to the service that calls them.
The other services are short enough to ask the database themselves.
"""
