"""What every part of the server needs.

- ``config``        - all settings, read from ``.env`` or from Render
- ``enums``         - fixed lists of values: roles, statuses, categories ...
- ``security``      - passwords and sign-in tokens
- ``exceptions``    - the errors, and how they are sent to the website
- ``logging``       - the log, without passwords in it
- ``middleware``    - gives every request a number, to find it in the log
- ``observability`` - error reports to Sentry (optional)
- ``supabase``      - the online storage for photos

Nothing in here may import from ``app.api`` or ``app.services``.
"""
