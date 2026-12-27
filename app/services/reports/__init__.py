"""Reports: a problem in the city, from the first photo to the finished repair.

What happens to a new report, in this order:

1. ``spam_filter_service``         - is this a real report?
2. ``duplicate_detection_service`` - has somebody reported it already?
3. ``incident_cluster_service``    - group reports about the same problem
4. ``routing_service``             - which department, which worker?
5. ``deadline_service``            - until when must it be fixed?

And around it:

- ``report_service``             - create, find, change and vote for reports
- ``report_workflow_service``    - the steps from "submitted" to "resolved"
- ``assignment_service``         - giving a report to a worker
- ``image_storage_service``      - where the photos are kept
- ``review_service``             - stars from the citizen for a repair
- ``worker_performance_service`` - the score behind "worker of the month"
- ``analytics_service``          - the numbers on the statistics page
"""
