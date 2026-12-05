# Remaining risks

1. Run the committed CI workflow against MySQL 8 once the changes are reviewed. Local validation used MariaDB 10.4.32. MariaDB and MySQL differ in JSON storage and query execution.
2. Verify Socket.IO connection, room invalidation and broadcast delivery with actual clients. The suite covers gateway handlers with mocked sockets. Measure the database cost of checking connected recipients before broadcasts. Exercise the XLSX flow in a signed-in browser with synthetic accounts.
3. Benchmark SQL and application endpoints at representative tenant volumes. Completeness and explicit legacy migration still scan eligible student data. Exercise conflicting definition edits, invalid legacy mixtures and administrator reconciliation at scale.
4. Verify deployment ingress body-size limits and workbook resource limits. Excel upload is decoded locally and uses the first worksheet. Legacy binary XLS files are outside the XLSX path. Keep temporary credentials from import responses in the approved delivery channel.
5. Retain the Phase 1.1 infrastructure and real-data release requirements, including credential rotation, retention controls and staging approval.
