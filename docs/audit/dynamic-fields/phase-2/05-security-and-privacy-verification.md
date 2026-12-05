# Security and privacy verification

- `apps/api/src/core/config/security-config.ts` enforces production JWT configuration and rejects malformed or wildcard HTTP(S) origin entries. Development defaults include both local web apps.
- `apps/api/src/modules/communication/communication.gateway.ts` checks signed tokens, current token version and password-change state. Room authorization requires applicable school membership. Group, conversation and notification broadcasts recheck the connected token and relevant access before each delivery. The integration suite checks the gateway handlers against a synthetic database with mocked sockets. Live transport coverage remains outstanding.
- API regression fixtures cover tenant isolation, revoked memberships, credential rotation, role intersections, field writes, filtered scope, export escaping and audit redaction. Results are in the performance and verification report.
- The dashboard uses the authorization-aware export endpoint. Student data was not exported from an existing environment during verification.
- Production credentials and real student records were outside the verification scope.
