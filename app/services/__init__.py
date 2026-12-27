"""The rules of the application, sorted by topic.

- ``accounts/``  - signing in, users, departments, limits of the demo accounts
- ``reports/``   - reports from the photo to the repair, workers, statistics
- ``ai/``        - reading texts and photos of reports
- ``emergency/`` - disaster alerts, calls for help (SOS), hospitals
- ``messages/``  - notices, pop-ups, emails, announcements

How a service works: it gets checked input and the database session (``db``),
applies the rules, and saves its own changes (``db.commit()``). When something
is not allowed it raises an :class:`~app.core.exceptions.AppError`. It knows
nothing about HTTP; that is the job of ``app/api``.
"""
