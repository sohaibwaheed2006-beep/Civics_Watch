"""What goes in and out of the API, checked by Pydantic.

One file per topic, with the same name as in ``app/api/v1/endpoints``.
``common`` has what they share: the base class, the shape of an error and the
shape of a page of results.

A name ending in ``Read`` is an answer. ``Create`` and ``Update`` are requests.
"""
