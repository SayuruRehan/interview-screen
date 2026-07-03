# Security Policies — HRMS Interview Screening Platform

Last reviewed: 2026-06-15  
Owner: Engineering Lead  
Next review due: 2026-09-15

---

## 1. Access Control Policy

### Roles

| Role | Description | Can Do |
|---|---|---|
| `reviewer` | Hiring team member | Create/edit interviews, manage sessions, view results, download reports |
| `candidate` | Job applicant | Access their own session via invite link only |

### Enforcement

Role is stored in `users.role` (PostgreSQL enum: `reviewer`, `candidate`). All backend API endpoints enforce role via FastAPI dependencies:

- `require_reviewer` — rejects non-reviewers with HTTP 403
- `get_current_user` — validates JWT, returns user; callers check role themselves for candidate-only access patterns

### Reviewer Account Creation

Reviewer self-registration is available at `/register`. This is an open endpoint — any person who can reach the registration page can create a reviewer account. This is an accepted risk for the current stage.

**Planned control:** Add an approval gate (invited-only registration or admin activation) before broader rollout.

### Quarterly Access Review

Every 90 days, the Engineering Lead must:
1. Query all reviewer accounts: `SELECT id, name, email, created_at FROM users WHERE role = 'reviewer' ORDER BY created_at;`
2. Remove or deactivate any accounts belonging to former staff
3. Confirm no unexpected accounts exist
4. Document the review outcome in this file under "Access Review Log"

### Access Review Log

| Date | Reviewer | Accounts Reviewed | Action Taken |
|---|---|---|---|
| 2026-06-15 | (initial) | N/A | Policy established |

---

## 2. Key Management Policy

### SECRET_KEY

The `SECRET_KEY` environment variable is used to sign all JWTs (reviewer sessions, candidate sessions, media tokens). Compromise of this key allows forging any token.

**Rotation schedule:** Every 90 days, or immediately if:
- Any team member with access to `.env` leaves the organization
- The key is suspected to be exposed (e.g., accidentally committed to git, visible in logs)
- A security incident is declared

**Rotation procedure:**

1. Generate a new key:
   ```bash
   python -c "import secrets; print(secrets.token_hex(32))"
   ```
2. Update `SECRET_KEY` in `backend/.env` on the production VM
3. Force-recreate the backend container to pick up the new key:
   ```bash
   docker compose up -d --force-recreate backend
   ```
4. **Effect:** All existing JWT sessions are immediately invalidated. Reviewers must log in again. Candidates with active invite sessions must re-claim their invite link.
5. Notify the team of the rotation and expected re-login requirement

**Future:** Migrate `SECRET_KEY` to Azure Key Vault so it is never stored in plaintext on the VM filesystem. Target: next infrastructure sprint.

### Azure API Keys

`AZURE_SPEECH_API_KEY` and `AZURE_EVAL_API_KEY` are stored in `backend/.env`. These should be rotated if any team member with VM access leaves.

Rotation: Regenerate keys in the Azure Portal (each resource → Keys → Regenerate) and update `.env` on the production VM.

---

## 3. Data Retention & Deletion Policy

### Retention Periods

| Data Type | Storage Location | Retention Period | Deletion Method |
|---|---|---|---|
| Audio recordings | Azure Blob (`audio-uploads`) | 90 days from upload | Automated script (see below) |
| Webcam snapshots | Azure Blob (`snapshot-uploads`) | 90 days from capture | Automated script |
| Resumes | Azure Blob (`resume-uploads`) | 180 days from upload | Automated script |
| Transcripts & evaluations | PostgreSQL `answers`, `evaluations` | 365 days from session completion | Automated script |
| Session & user records | PostgreSQL `sessions`, `users` | 365 days from session completion | Automated script |

### Automated Cleanup Script

`backend/scripts/data_retention.py` — run weekly via cron.

**Schedule (on VM):**
```bash
# Add to crontab: sudo crontab -e
0 3 * * 0  cd /opt/app && docker compose exec backend python scripts/data_retention.py >> /var/log/data_retention.log 2>&1
```

**What the script does:**
1. Deletes audio/snapshot blobs older than 90 days
2. Deletes resume blobs older than 180 days
3. Sets `audio_path = NULL`, `resume_path = NULL` in the database for deleted blobs
4. Deletes `answers`, `evaluations`, `snapshots`, `sessions` rows for sessions completed more than 365 days ago
5. Deletes `users` rows with `role = 'candidate'` who have no active sessions

**Candidate right-to-erasure:** If a candidate requests deletion, run the script with their email as argument:
```bash
docker compose exec backend python scripts/data_retention.py --delete-candidate user@example.com
```

---

## 4. Patch Management Process

### Dependency Auditing

Run before every production deployment:

```bash
# Backend
cd backend
pip install pip-audit
pip-audit -r requirements.txt

# Frontend
cd frontend
npm audit --audit-level=high
```

High or critical CVEs must be resolved before deploying. Medium CVEs must be tracked and resolved within 30 days.

### Weekly Review

Every Monday:
1. Run `pip-audit` and `npm audit` in the dev environment
2. If new high/critical CVEs are found: create a patch task, resolve within 7 days
3. Record outcome in the weekly engineering standup notes

### Update Process

```bash
# Update Python packages
pip install --upgrade <package>
pip freeze > requirements.txt

# Update npm packages
npm update
npm audit fix

# Test locally, then deploy:
cd /opt/app && git pull
docker compose up -d --build backend  # or both services if frontend changed
```

---

## 5. Pre-Deployment Checklist

Complete this checklist before every production deployment:

- [ ] `DEBUG=False` or equivalent — no debug endpoints exposed
- [ ] No seed/test data scripts committed or included in the image
- [ ] Backend lint passes: `cd backend && python -m flake8 app/` (or equivalent)
- [ ] Frontend build passes without errors: `cd frontend && npm run build`
- [ ] `pip-audit -r backend/requirements.txt` — no high/critical CVEs
- [ ] `npm audit --audit-level=high` in `frontend/` — no high/critical CVEs
- [ ] nginx config test passes: `sudo nginx -t`
- [ ] `.env` files are **not** committed to git: `git status | grep .env` → should return nothing
- [ ] No hardcoded credentials or API keys in any source file: `git grep -i "api_key\|secret_key\|password" -- '*.py' '*.ts'` → review output
- [ ] All environment variables are present on the production VM before deploying

---

## 6. Asset Register

| Asset | Type | Azure Resource | Owner | Software Version | Last Reviewed |
|---|---|---|---|---|---|
| HRMS-InterviewBot-live | VM | Azure Ubuntu 22.04, Standard B2s | Engineering | Ubuntu 22.04 | 2026-06-15 |
| HRMS-InterviewBot-dev | VM | Azure Ubuntu 22.04, Standard B1ms | Engineering | Ubuntu 22.04 | 2026-06-15 |
| hrmsinterviewbotstorage | Storage Account | Azure Blob Storage | Engineering | — | 2026-06-15 |
| insightbot7738904955 | Cognitive Services | Azure OpenAI (gpt-4o-mini-tts, gpt-4o-mini-transcribe) | Engineering | API 2025-01-01-preview | 2026-06-15 |
| aitestnew | Cognitive Services | Azure OpenAI (gpt-4o) | Engineering | API 2024-12-01-preview | 2026-06-15 |
| PostgreSQL | Database | Native install on live VM data disk (/data) | Engineering | PostgreSQL 16 | 2026-06-15 |
| FastAPI backend | Application | Docker container on live VM | Engineering | Python 3.12, FastAPI latest | 2026-06-15 |
| Next.js frontend | Application | Docker container on live VM | Engineering | Node 20, Next.js 14 | 2026-06-15 |
| screening.zillione.com.au | Domain/SSL | Let's Encrypt (Certbot) | Engineering | — | 2026-06-15 |
| screeningapis.zillione.com.au | Domain/SSL | Let's Encrypt (Certbot) | Engineering | — | 2026-06-15 |

**Update frequency:** Review and update after every infrastructure change and quarterly at minimum.

---

## 7. Log Access Policy

### Who Can Access Logs

| Log Type | Location | Authorized Personnel |
|---|---|---|
| Application logs (stdout/stderr) | `docker compose logs` on VM | Engineering Lead, authorized engineers |
| Security event logs | Python `security` logger → stdout → Docker logs | Engineering Lead only |
| nginx access/error logs | `/var/log/nginx/` on VM | Engineering Lead, authorized engineers |
| PostgreSQL logs | `/var/log/postgresql/` on VM | Engineering Lead only |
| Azure Blob audit logs | Azure Portal → Storage Account → Diagnostics | Engineering Lead |
| Azure OpenAI request logs | Azure Portal → Cognitive Services → Diagnostics | Engineering Lead |

### VM SSH Access

SSH access to production VM (`HRMS-InterviewBot-live`) is restricted to:
- Engineering Lead (authorized key on file)
- On-call engineer during an active incident

SSH keys must be rotated when a team member with access leaves.

### Log Review Schedule

- **Daily:** Automated — application errors surface via Docker log monitoring
- **Weekly:** Manual review of security logger output for anomalous patterns (repeated 401s from a single IP, unusual access times)
- **On incident:** Full log review within 24 hours of any suspected security event

### Log Retention

Docker container logs are retained for 30 days (Docker log rotation configured with `max-size: 50m`, `max-file: 3`).  
nginx logs: 30-day rotation via `logrotate`.  
For compliance, logs should be shipped to Azure Monitor (planned — Q3 2026).

---

## 8. Deferred Security Items (Planned Work)

The following items were assessed as gaps but are deferred due to implementation complexity. Each has a planned timeline.

| Item | Gap | Planned Action | Target |
|---|---|---|---|
| MFA | No multi-factor auth for reviewer login | Implement TOTP via `pyotp`, or Azure AD SSO | Next sprint |
| httpOnly cookies | Reviewer JWT stored in `localStorage` (XSS risk) | Full auth layer refactor: move to httpOnly cookies | Next sprint |
| CSRF tokens | No CSRF protection (blocked by cookie migration) | Add CSRF tokens after cookie migration | Next sprint |
| Server-side token revocation | No JWT invalidation on logout | Redis token blacklist, or short-lived tokens + refresh | Next sprint |
| SIEM / centralized logging | No centralized log analysis | Azure Monitor integration | Q3 2026 |
| Log integrity | Logs writable by app process | Azure Monitor append-only storage | Q3 2026 |
| Account lifecycle | Candidate accounts never deactivated | Scheduled deactivation job (90 days post-session) | Next sprint |
| Penetration testing | No external pen test conducted | External engagement before next major release | Q3 2026 |
| Security awareness training | No documented training program | OWASP Top 10 workshop — HR to organize | Q3 2026 |
| Reviewer registration gate | Open self-registration | Admin invitation flow or approval workflow | Next sprint |
