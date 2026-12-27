"""The AI for reports. The website and the app keep working when it is down.

- ``ai_service``     - kind and urgency of a report, from its text
- ``vision_service`` - what a photo shows, and whether a repair looks finished
- ``groq_service``   - the second AI, asked when the first (Gemini) is silent

The AI for emergencies is in :mod:`app.services.emergency.emergency_ai`.
"""
