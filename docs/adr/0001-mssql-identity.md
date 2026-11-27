# 0001. Corporate SQL Server is the source of identity

## Status

Accepted.

## Context

Self-registration with emailed one-time codes duplicated accounts that the company already keeps in SQL Server. Employees have a `sale` code and a `pin`; groups and departments are maintained there too.

## Decision

- Sign in checks `sale` and `pin` against `NhanVien2`. Pins are stored as bcrypt hashes for some rows and as plain text for the rest, so the verifier supports both and compares plain pins in constant time.
- Several rows may share one `sale`. Only rows that are active, unlocked and in service (`trangthai = 4`) can sign in, and exactly one such row must match the pin.
- Role comes from `Groups_IC` membership through `Groups_Managers_IC`: `TTNV_TBP` is Department Head and every other account is Staff. There is no administrator role and no CMS.
- Department comes from `NhanVien_PhongBan` joined to `Dept` (`user_id` is the employee `code`, `dept_id` is the department `code`). An account without one is refused.
- The app never writes to SQL Server. Each successful sign in upserts the member into MongoDB, keeping tickets, notifications and reports pointed at a stable member id (`NhanVien2.id`). Departments are mirrored the same way, keyed by `Dept.name` with the ticket code prefix derived from `Dept.code`.

## Consequences

- Plain-text pins live in the directory and cannot be fixed from this app; the connection should use a read-only login.
- Only people who have signed in once exist in the local member store, so assignee pickers list only them.
- A person with several active departments gets the first by department code.
- A department changed in the directory is applied at the next sign in.
