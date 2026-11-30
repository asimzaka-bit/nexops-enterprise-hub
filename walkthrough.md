# Security Summary

**Reviewed Files**: 12
**Issues Resolved**: 10

### Issues Resolved
| Area | File | Line | What Was Happening | Impact | Status | How It Was Fixed |
|---|---|---|---|---|---|---|
| Hardcoded Fallback Master Key | `src/services/dataService.ts` | 2714 | `masterKey.verifyKey` fell back to a hardcoded plaintext key string when no cloud key hash was configured. | High | Fixed | Removed the hardcoded fallback secret; `verifyKey` now checks only the configured SHA-256 `config.keyHash` or a non-empty `VITE_NEXOPS_MASTER_KEY` environment variable (documented in `.env.example`). |
| Formula Evaluation via Dynamic Code Execution | `src/components/workspace/SheetsStudioEditor.tsx` | 173 | Spreadsheet formula evaluation passed expression strings to `Function(...)`. | High | Fixed | Replaced dynamic code execution with `evaluateArithmeticExpression`, a strict tokenizer and recursive-descent parser limited to numeric literals, arithmetic operators, and parentheses. |
| Rich-Text HTML & CSS Injection | `src/components/workspace/DocsStudioEditor.tsx` | 85 | Loaded/imported Docs HTML relied on regex tag stripping that could leave nested tags, inline `on*` attributes, or `url(...)`/`javascript:` CSS styles. | High | Fixed | Replaced regex filtering with a `DOMParser` allowlist sanitizer (`ALLOWED_DOC_TAGS`, `STRIP_TREE_TAGS`, `SAFE_CSS_PROPERTIES`, `resolveSafeFontFamily`) enforced on load, sync, save, print, and export, plus `sanitizeExternalHttpUrl` for links. |
| Spreadsheet Print HTML Injection | `src/components/workspace/SheetsStudioEditor.tsx` | 187 | Document title, active sheet name, and cell text were interpolated directly into printable HTML. | Medium | Fixed | Added `escapeSheetHtml` and escaped workbook titles, sheet names, and rendered cell values before generating print output. |
| Active File Upload & SVG Inline Rendering | `src/components/DocumentVaultView.tsx` | 162 | SVG, HTML, and JavaScript files could be selected or rendered inline via image/data URL sinks. | High | Fixed | Restricted uploads in `DocumentVaultView.tsx` and `dataService.ts` (`documentVault.uploadFile`) to block `.svg`/`.html`/`.js` active files and enforced `sanitizeSafeUploadDataUrl` + `sanitizeExternalHttpUrl` in `resolveDownloadSource` and version entries. |
| Unvalidated External URLs in Links & Embeds | `src/utils/storage.ts` | 2274 | User-supplied external links in deliverables, chat Meet invites, email bodies, and Google embed iframes were not uniformly restricted to `http:` / `https:`. | Medium | Fixed | Hardened `sanitizeExternalHttpUrl` (rejecting control characters and non-HTTP/S protocols) and enforced it across `RequestDetailDrawer.tsx`, `QuickChatDrawer.tsx`, `MailChatHubView.tsx`, `WorkspaceToolsView.tsx`, `googleWorkspaceService.ts`, and `App.tsx` handlers. |
| Technical Error & Schema Disclosure | `src/services/dataService.ts` | 2158 | Database and sync helpers exposed raw Postgres/PostgREST codes, hints, details, or serialized error objects to the UI and console. | Medium | Fixed | Added `sanitizeUserFacingErrorText` in `src/utils/storage.ts`, rewrote `extractSupabaseErrorMessage` to return clean, non-technical messages while redacting credentials/tokens, and applied it across all 18 table diagnostics checks. |
| Server Error & Input Boundaries | `server.ts` | 16 | The `/api/ai/review-brief` endpoint could forward unbounded prompt fields and did not explicitly apply hardening response headers. | Medium | Fixed | Disabled `x-powered-by`, added `X-Content-Type-Options`, `Referrer-Policy`, and `Permissions-Policy` headers (preserving preview iframe support), bounded request payload fields with `cleanField`, and returned safe non-technical error messages on upstream failure. |
| Missing Owner/Admin Checks on Profile Delegation | `src/App.tsx` | 5391 | `handleSaveSignOffTitle` and `handleSaveDelegation` relied solely on UI state rather than verifying actor identity inside the handlers. | Medium | Fixed | Added explicit checks ensuring only the matching account owner (`userId === currentUser.id`) or the sole Super Admin (`isSuperAdminOperator`) can update a user's sign-off title or Out-of-Office delegation. |
| Notification Targeting & Sign-Out Cache Cleanup | `src/App.tsx` | 8073 | `handleSelectNotification` did not verify recipient email match before routing/marking read, and sign-out left user-scoped mail/chat keys in browser storage. | Medium | Fixed | Enforced recipient email verification and admin-section checks inside `handleSelectNotification`, and updated `dataService.comms.purgeLocalCache` (`src/services/dataService.ts:6363`) to clear `nexops_user_mails:*` and `nexops_user_chats:*` from both `localStorage` and `sessionStorage` on sign-out. |

### Safeguards Verified
| Area | File | How It's Protected |
|---|---|---|
| API Keys & Environment Secrets | `server.ts` | `GEMINI_API_KEY` is read exclusively on the server via `process.env.GEMINI_API_KEY` inside `/api/ai/review-brief`; status checks expose only a boolean flag (`geminiConfigured`) and no secrets are hardcoded in source files. |
| Role-Based Access Control | `src/App.tsx` | Sensitive operational actions (`Settings`, `Audit Trail`, team edits, profile sign-off/delegation overrides) verify user role and sole Super Admin identity (`hassanzaka018@gmail.com` / `Employee 1`) inside handler logic as well as navigation controls. |
| Private 1-on-1 Comms Isolation | `src/services/dataService.ts` | Private 1-on-1 DMs and corporate emails are scoped strictly to sender and recipient across UI, search, backups, notifications, and audit logs, and user-scoped caches are wiped on sign-out. |
| Safe React Rendering | `src/components/` | Audited all components: zero uses of `dangerouslySetInnerHTML` or `window.open`, and printable/rich-text views sanitize markup and escape text values. |
| Dependency Audit | `package.json` | Ran `bun audit`: 0 actionable runtime dependency vulnerabilities in direct app packages; two upstream indirect advisories exist on transitive `@grpc/grpc-js@1.9.16` pulled by unused `@firebase/firestore-compat` (only `firebase/auth` is used in `src/services/googleWorkspaceService.ts`). |

---

## PoC Verification

### 1. Hardcoded Master Key Fallback Removal

#### Summary
| Field | Value |
|---|---|
| Issue Type | Hardcoded Fallback Credential |
| Impact | High |
| Affected File | `src/services/dataService.ts:2714` |
| Test Scenario | Calling `dataService.masterKey.verifyKey('NEXOPS-MM-2026-ASIM-9941')` when no cloud master key hash is stored and `VITE_NEXOPS_MASTER_KEY` is unset |

#### How It Was Fixed
Removed the embedded plaintext fallback key string so `verifyKey` hashes user input with SHA-256 and checks only against `config.keyHash` or a configured `VITE_NEXOPS_MASTER_KEY` environment variable.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Candidate key enters `verifyKey` at `src/services/dataService.ts:2714` | Input trimmed and SHA-256 hashed (`candidateHash`) |
| 2 | Checks `config?.keyHash` at line `2719`; if unset, reads `import.meta.env.VITE_NEXOPS_MASTER_KEY` at line `2722` | Empty env string triggers `if (!envMasterKey) return false;` at lines `2723-2725` |
| 3 | Return value | **Blocked (`false`)** |

#### Conclusion
**Fix Verified** - No hardcoded fallback key exists in source code, and unconfigured master key verification safely rejects former default values.

---

### 2. Spreadsheet Formula Evaluation Without Dynamic Code Execution

#### Summary
| Field | Value |
|---|---|
| Issue Type | Dynamic Code Execution in Formula Parser |
| Impact | High |
| Affected File | `src/components/workspace/SheetsStudioEditor.tsx:173` |
| Test Scenario | Formula cell input `=1+alert(1)` or `=SUM(A1:A2)+constructor` |

#### How It Was Fixed
Replaced `Function(...)` evaluation with `evaluateArithmeticExpression`, a character-by-character numeric tokenizer and recursive-descent parser.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Formula arrives at `evaluateSheetFormula` (`src/components/workspace/SheetsStudioEditor.tsx:173`) | Cell ranges are substituted with numeric values |
| 2 | Character check `/^[0-9+\-*/().\s]+$/.test(replaced)` runs at line `174` | Non-arithmetic tokens such as letters or identifiers fail and return `#FORMULA?` at line `181` |
| 3 | Valid arithmetic tokens enter `evaluateArithmeticExpression` at line `196` | Only numbers, parentheses, and `+ - * /` are parsed; division by zero returns `#ERR!` |

#### Conclusion
**Fix Verified** - Spreadsheet formulas cannot trigger arbitrary JavaScript execution.

---

### 3. Rich-Text HTML, CSS & Link Sanitization in Docs Studio

#### Summary
| Field | Value |
|---|---|
| Issue Type | Unsanitized Rich-Text HTML & CSS Injection |
| Impact | High |
| Affected File | `src/components/workspace/DocsStudioEditor.tsx:85` |
| Test Scenario | Document content containing `<img src=x onerror=alert(1)><a href="javascript:alert(1)" style="background:url(javascript:alert(1))">Click</a>` |

#### How It Was Fixed
Implemented an explicit `DOMParser` allowlist sanitizer for tags, attributes, inline CSS properties, and font families, combined with `sanitizeExternalHttpUrl` for links.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Loaded or edited HTML enters `sanitizeLoadedHtml` in `src/components/workspace/DocsStudioEditor.tsx` | Parsed into an isolated document via `DOMParser` |
| 2 | Disallowed elements (`IMG`, `SCRIPT`, `SVG`, `IFRAME`, etc.) are stripped; inline `on*` handlers and `style` values matching `url(`/expression/`javascript:` are removed | Active scripts and unsafe CSS declarations are discarded |
| 3 | `<a href="javascript:...">` passes through `sanitizeExternalHttpUrl` (`src/utils/storage.ts:2274`) | Non-HTTP/S scheme returns `null` and unsafe `href` is stripped |

#### Conclusion
**Fix Verified** - Injected scripts, event attributes, unsafe CSS functions, and `javascript:` links are stripped before rendering, printing, or exporting.

---

### 4. Unsafe URL & Active File Upload Blocking Across Vault, Requests, Comms & Workspace Tools

#### Summary
| Field | Value |
|---|---|
| Issue Type | Unsafe Link Scheme & Active File Upload Handling |
| Impact | High |
| Affected File | `src/components/DocumentVaultView.tsx:457` & `src/utils/storage.ts:2274` |
| Test Scenario | Submitting a `javascript:alert(1)` deliverable/Meet URL or uploading an `image/svg+xml` payload into Document Vault |

#### How It Was Fixed
Enforced `sanitizeExternalHttpUrl` across deliverable URLs, Meet invites, calendar links, chat/email linkifiers, and Google Workspace embeds, and enforced `sanitizeSafeUploadDataUrl` plus MIME/extension checks blocking `.svg`, `.html`, and `.js` uploads.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | `javascript:alert(1)` enters `sanitizeExternalHttpUrl` (`src/utils/storage.ts:2274`) | `parsed.protocol` is neither `https:` nor `http:` -> returns `null`; links fall back to plain text (`RequestDetailDrawer.tsx:753`, `MailChatHubView.tsx:150`) |
| 2 | `.svg` upload enters `handleFilePicked` (`DocumentVaultView.tsx:466`) or `documentVault.uploadFile` (`dataService.ts`) | Rejected before reading/persisting; `resolveDownloadSource` (`DocumentVaultView.tsx:457`) also rejects `image/svg+xml` via `SAFE_UPLOAD_DATA_URL_REGEX` (`storage.ts:2288`) |
| 3 | Final render/handler output | **Handled Safely** |

#### Conclusion
**Fix Verified** - `javascript:` links and active SVG/HTML files cannot be uploaded, linked, embedded, or previewed inline.

---

### 5. Handler Ownership & Recipient Isolation Checks

#### Summary
| Field | Value |
|---|---|
| Issue Type | Missing Handler Authorization & Cross-User Cache/Notification Exposure |
| Impact | Medium |
| Affected File | `src/App.tsx:5391` & `src/App.tsx:8073` |
| Test Scenario | Non-admin user triggering `handleSaveDelegation` for another employee ID or selecting a notification addressed to another user email |

#### How It Was Fixed
Added actor/ownership validation in `handleSaveSignOffTitle` and `handleSaveDelegation`, added recipient email verification in `handleSelectNotification`, and expanded `purgeLocalCache` to remove user-scoped mail/chat storage keys on sign-out.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Non-admin calls `handleSaveDelegation(otherId, ...)` at `src/App.tsx:5425` | Guard `userId !== currentUser.id && !isSuperAdminOperator` triggers `denyPermission(...)` at line `5436` |
| 2 | Selecting a notification enters `handleSelectNotification` at `src/App.tsx:8073` | Mismatched `notification.recipientEmail` exits early at line `8078`; admin sections also verify `isSuperAdminOperator` at line `8092` |
| 3 | User signs out -> `dataService.comms.purgeLocalCache()` at `src/services/dataService.ts:6363` | Clears `nexops_user_mails:*`, `nexops_user_chats:*`, and cached state arrays |

#### Conclusion
**Fix Verified** - Protected profile mutations, notifications, and cached private communications stay strictly isolated to authorized owners and recipients.
