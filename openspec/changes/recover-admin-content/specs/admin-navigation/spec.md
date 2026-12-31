## ADDED Requirements

### Requirement: Recoverable admin reads
The admin console SHALL preserve authorized navigation on page errors and distinguish unavailable data from successful empty results.

#### Scenario: Unexpected page exception
- **WHEN** an admin page throws while rendering inside the authorized layout
- **THEN** navigation stays available and the content area offers a retry without exposing exception details

#### Scenario: A read fails
- **WHEN** an admin list or configuration read fails
- **THEN** the affected area offers retry instead of claiming zero records or allowing default configuration to be saved
- **AND** retry reads current filters without repeating writes

#### Scenario: Missing order
- **WHEN** an order detail read returns 404
- **THEN** the admin can return to the order list and other failures are not reported as missing orders
