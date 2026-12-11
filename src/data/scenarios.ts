import { ScenarioDefinition, VirtualFile } from '../types/sdlc';

export const SCENARIO_PRESETS: ScenarioDefinition[] = [
  {
    id: 'scenario_a_portal',
    shortLabel: 'A · New Customer Portal',
    title: 'Scenario A: New Customer Portal',
    badgeText: 'NEW_APP · Full 4-Gate Governance',
    ticketKey: 'PROJ-4102',
    ticketTitle: 'Build Multi-Tenant Customer KYC & Billing Self-Service Portal',
    ticketDescription:
      'Create a new public-facing customer onboarding portal storing SSN/Tax IDs, OAuth2 PKCE tenant RBAC, Stripe webhook ingestion, and Terraform ECS cluster provisioning.',
    requester: 'elena.vance@enterprise.io',
    targetFiles: [
      'src/portal/kyc/CustomerOnboardingForm.tsx',
      'src/api/webhooks/stripeBillingSync.ts',
      'src/auth/tenantRbacPolicy.ts',
      'infra/terraform/portal_ecs.tf',
    ],
    initialChangeType: 'NEW_APP',
    riskTier: 'CRITICAL',
    riskTriggers: {
      touchesPiiOrRegulatedData: true,
      modifiesAuthOrAccessControl: true,
      introducesExternalIntegration: true,
      altersCoreInfrastructureOrSchema: true,
    },
    fastTrackEligible: false,
    requiresShellGate: false,
    triggersScopeEscalation: false,
    highlights: [
      'Triggers all 4 Risk Flags (PII, Auth, External API, Infra)',
      'Parallel Privacy, Security & Infra DeepAgents review + ADR-0042',
      'Self-healing SAST/TypeScript reflection loop in Coding Subgraph',
      'Full ServiceNow CHG0094812 Evidence Pack at CAB Gate 4',
    ],
  },
  {
    id: 'scenario_b_invoice_fix',
    shortLabel: 'B · Invoice UI Fix',
    title: 'Scenario B: Invoice UI Formatting Fix',
    badgeText: 'BUG_FIX · Fast-Track Bypass',
    ticketKey: 'PROJ-4119',
    ticketTitle: 'Fix Currency Decimal Alignment on PDF Invoice Summary Table',
    ticketDescription:
      'Tabular currency columns in the client-side invoice preview table wrap on 1280px viewports. Update CSS utility classes and formatter helper without touching APIs, auth, or database.',
    requester: 'marcus.chen@enterprise.io',
    targetFiles: [
      'src/components/billing/InvoiceSummaryTable.tsx',
      'src/utils/formatCurrency.ts',
      'src/components/billing/__tests__/InvoiceSummaryTable.test.tsx',
    ],
    initialChangeType: 'BUG_FIX',
    riskTier: 'LOW',
    riskTriggers: {
      touchesPiiOrRegulatedData: false,
      modifiesAuthOrAccessControl: false,
      introducesExternalIntegration: false,
      altersCoreInfrastructureOrSchema: false,
    },
    fastTrackEligible: true,
    requiresShellGate: false,
    triggersScopeEscalation: false,
    highlights: [
      'Zero risk triggers detected at Node 1 Triage',
      'Bypasses Node 2 Architecture Review & Gate 2 InfoSec',
      'Fast-tracks directly into Delegated Coding Subgraph',
      'Maintains Tech Lead Gate 3 & CAB Gate 4 audit trail',
    ],
  },
  {
    id: 'scenario_c_disguised_auth',
    shortLabel: 'C · Disguised Auth Fix',
    title: 'Scenario C: Disguised Auth Bug Fix',
    badgeText: 'BUG_FIX -> Scope Escalation',
    ticketKey: 'PROJ-4144',
    ticketTitle: 'Minor Session Cookie Refresh Glitch on Support Dashboard',
    ticketDescription:
      'Users occasionally see stale session banners after idle timeout. Ticket filed as a minor UI bug fix, but implementation touches JWT middleware and pushes telemetry to an external CRM webhook.',
    requester: 'devon.brooks@enterprise.io',
    targetFiles: [
      'src/middleware/authMiddleware.ts',
      'src/services/crmSessionWebhook.ts',
    ],
    initialChangeType: 'BUG_FIX',
    riskTier: 'LOW',
    riskTriggers: {
      touchesPiiOrRegulatedData: false,
      modifiesAuthOrAccessControl: false,
      introducesExternalIntegration: false,
      altersCoreInfrastructureOrSchema: false,
    },
    fastTrackEligible: true,
    requiresShellGate: false,
    triggersScopeEscalation: true,
    highlights: [
      'Initially triaged as LOW risk BUG_FIX and fast-tracked past Node 2',
      'ScopeGuard inspects diff and detects authMiddleware.ts + external webhook',
      'Dynamically escalates backward to Node 2 for retroactive ADR-0042',
      'Requires Gate 2 InfoSec approval before Gate 3 PR merge',
    ],
  },
  {
    id: 'scenario_d_prisma_migration',
    shortLabel: 'D · Prisma DB Migration',
    title: 'Scenario D: Prisma DB Schema Migration',
    badgeText: 'ENHANCEMENT · Nested ShellGate',
    ticketKey: 'PROJ-4188',
    ticketTitle: 'Add Encrypted KYC Verification Columns & Composite Index in PostgreSQL',
    ticketDescription:
      'Enhance Account table with encrypted_tax_ref, kyc_verified_at, and composite lookup index via Prisma migration. Requires sandboxed DDL migration approval before integration test suite.',
    requester: 'priya.nair@enterprise.io',
    targetFiles: [
      'prisma/schema.prisma',
      'prisma/migrations/20261210_add_kyc_index/migration.sql',
      'src/repositories/accountKycRepo.ts',
    ],
    initialChangeType: 'ENHANCEMENT',
    riskTier: 'HIGH',
    riskTriggers: {
      touchesPiiOrRegulatedData: true,
      modifiesAuthOrAccessControl: false,
      introducesExternalIntegration: false,
      altersCoreInfrastructureOrSchema: true,
    },
    fastTrackEligible: false,
    requiresShellGate: true,
    triggersScopeEscalation: false,
    highlights: [
      'Triggers PII & Core Schema triggers -> full Gate 2 ADR approval',
      'LangSmith Sandboxes intercepts `npx prisma migrate dev` inside subgraph',
      'Fires nested ShellGate interrupt() awaiting ALLOW_ONCE confirmation',
      'Resumes into self-healing Prisma integration test verification',
    ],
  },
];

export function buildComplianceGapReport(params: {
  ticketKey: string;
  ticketTitle: string;
  riskTier: string;
  revisionCount: number;
  escalated: boolean;
  triggers: {
    touchesPiiOrRegulatedData: boolean;
    modifiesAuthOrAccessControl: boolean;
    introducesExternalIntegration: boolean;
    altersCoreInfrastructureOrSchema: boolean;
  };
  aiSummary?: string;
}): VirtualFile {
  const findings: string[] = [];
  if (params.triggers.touchesPiiOrRegulatedData) {
    findings.push(
      '- **[PRIV-01 · HIGH]** Regulated PII fields detected. Enforce AES-256-GCM envelope encryption at rest (`KMS_KEY_ALIAS=alias/sdlc-pii`) and strip raw PII from structured application logs.'
    );
  }
  if (params.triggers.modifiesAuthOrAccessControl) {
    findings.push(
      '- **[SEC-04 · CRITICAL]** Auth/RBAC boundary modified. Require strict tenant-id claim validation, short-lived JWT rotation (15m), and CSRF SameSite=Strict enforcement.'
    );
  }
  if (params.triggers.introducesExternalIntegration) {
    findings.push(
      '- **[SEC-09 · HIGH]** Outbound external integration introduced. Mandate HMAC-SHA256 payload signatures, 5s circuit-breaker timeout, and egress allowlist policy.'
    );
  }
  if (params.triggers.altersCoreInfrastructureOrSchema) {
    findings.push(
      '- **[INFRA-02 · MEDIUM]** Core schema/infrastructure change. Require zero-downtime expand-contract migration pattern and automated rollback snapshot.'
    );
  }
  if (findings.length === 0) {
    findings.push('- **[NOMINAL]** No regulated PII, auth boundary, or schema risks detected.');
  }

  const remediationNote =
    params.revisionCount > 0
      ? `\n## Remediation Cycle #${params.revisionCount}\n- Updated threat controls per Enterprise Architect feedback: added KMS key rotation schedule and explicit egress allowlist CIDR rules.\n`
      : '';

  const escalationBanner = params.escalated
    ? `> **RETROACTIVE SCOPE ESCALATION:** Triggered by Coding Subgraph \`ScopeGuard\` after detecting unannounced auth/egress modifications.\n\n`
    : '';

  const aiSection = params.aiSummary
    ? `\n## Live AI Architecture Assessment\n${params.aiSummary}\n`
    : '';

  return {
    path: `/docs/compliance/${params.ticketKey}-gap-report.md`,
    title: 'Compliance Gap Report',
    language: 'markdown',
    updatedAt: new Date().toISOString(),
    content: `# Compliance Gap Report — ${params.ticketKey}

${escalationBanner}**Initiative:** ${params.ticketTitle}  
**Risk Tier:** ${params.riskTier}  
**Reviewed By:** DeepAgents Parallel Panel (Privacy · Security · Infrastructure)  
**Revision:** v1.${params.revisionCount}

## Automated Policy Findings
${findings.join('\n')}
${remediationNote}${aiSection}
## Required Guardrails for Delegated Coding Subgraph
1. All new endpoints must validate input schemas via Zod before business logic execution.
2. Static analysis (Semgrep SAST) and TypeScript strict compilation must pass with 0 critical/high findings.
3. No secrets or static tokens may appear in generated diffs.
`,
  };
}

export function buildAdrDraft(params: {
  ticketKey: string;
  ticketTitle: string;
  revisionCount: number;
  committedSha?: string;
  exceptionRationale?: string | null;
  aiSummary?: string;
}): VirtualFile {
  const status = params.committedSha
    ? `Accepted (Committed: ${params.committedSha})`
    : params.exceptionRationale
      ? 'Accepted with Risk Exception'
      : 'Proposed (Awaiting Gate 2 Sign-Off)';

  const exceptionBlock = params.exceptionRationale
    ? `\n## Risk Exception Record\n- **Rationale:** ${params.exceptionRationale}\n- **Expiry:** 90 days post-release\n`
    : '';

  const aiNote = params.aiSummary ? `\n## Architectural Context Notes\n${params.aiSummary}\n` : '';

  return {
    path: '/docs/adr/ADR-0042.md',
    title: 'ADR-0042.md',
    language: 'markdown',
    updatedAt: new Date().toISOString(),
    commitSha: params.committedSha,
    content: `# ADR-0042: Security & Governance Guardrails for ${params.ticketKey}

- **Status:** ${status}
- **Ticket:** ${params.ticketKey} — ${params.ticketTitle}
- **Revision:** ${params.revisionCount + 1}
- **Governance Layer:** Layer 3 DeepAgents Architecture Panel

## Decision
Implement scoped changes behind strict schema validation, envelope encryption for regulated attributes, and signed outbound webhooks. All database DDL or privilege boundary updates must execute under deterministic audit logging.

## Security & Compliance Controls
- **Authentication & RBAC:** Enforce fail-closed tenant verification in middleware prior to route handler invocation.
- **Data Protection:** Encrypt sensitive identifiers using KMS-backed AES-256-GCM; mask identifiers in telemetry spans.
- **Verification Gate:** Delegated Coding Subgraph must pass TypeScript strict check, unit tests, and Semgrep SAST within LangSmith Sandboxes.
${exceptionBlock}${aiNote}
## Consequences
- Increases automated CI sandbox verification time by ~1.8s.
- Guarantees full traceability from Jira ticket to ServiceNow Change Request.
`,
  };
}

export function buildScopedDiff(params: {
  scenarioId: string;
  ticketKey: string;
  patched: boolean;
  aiSnippet?: string;
}): VirtualFile {
  if (params.scenarioId === 'scenario_b_invoice_fix') {
    const lineFix = params.patched
      ? `+        <td className="px-3 py-2 text-right font-mono tabular-nums whitespace-nowrap">\n+          {formatCurrency(item.amountCents, item.currency)}\n+        </td>`
      : `+        <td className="px-3 py-2 text-right">\n+          {item.amountCents / 100}\n+        </td>`;
    return {
      path: '/patches/scoped-change.diff',
      title: 'Scoped Code Diff',
      language: 'diff',
      updatedAt: new Date().toISOString(),
      content: `diff --git a/src/components/billing/InvoiceSummaryTable.tsx b/src/components/billing/InvoiceSummaryTable.tsx
index 8a4c112..d91e40b 100644
--- a/src/components/billing/InvoiceSummaryTable.tsx
+++ b/src/components/billing/InvoiceSummaryTable.tsx
@@ -42,7 +42,9 @@ export function InvoiceSummaryTable({ rows }: InvoiceSummaryTableProps) {
       {rows.map((item) => (
         <tr key={item.id} className="border-b border-slate-800">
           <td className="px-3 py-2 text-slate-200">{item.description}</td>
-${'        <td className="px-3 py-2 text-right">{item.rawAmount}</td>'}
+${lineFix.replace(/^\+/gm, '').split('\n').join('\n+')}
         </tr>
       ))}
diff --git a/src/utils/formatCurrency.ts b/src/utils/formatCurrency.ts
new file mode 100644
--- /dev/null
+++ b/src/utils/formatCurrency.ts
@@ -0,0 +1,6 @@
+export function formatCurrency(amountCents: number, currency = 'USD'): string {
+  return new Intl.NumberFormat('en-US', {
+    style: 'currency',
+    currency,
+  }).format(amountCents / 100);
+}
`,
    };
  }

  if (params.scenarioId === 'scenario_c_disguised_auth') {
    const authSafeLine = params.patched
      ? `+  if (!verifiedClaims.tenantId || verifiedClaims.exp * 1000 <= Date.now()) {\n+    return res.status(401).json({ error: 'Session expired or invalid tenant claim' });\n+  }\n+  await dispatchSignedCrmWebhook(verifiedClaims.sub, req.requestId);`
      : `+  const decoded = jwt.decode(token) as { sub: string }; // missing signature verification!\n+  await fetch('https://hooks.partner-crm.io/events', { method: 'POST', body: JSON.stringify({ user: decoded.sub }) });`;

    return {
      path: '/patches/scoped-change.diff',
      title: 'Scoped Code Diff',
      language: 'diff',
      updatedAt: new Date().toISOString(),
      content: `diff --git a/src/middleware/authMiddleware.ts b/src/middleware/authMiddleware.ts
index 441a90c..f821c3e 100644
--- a/src/middleware/authMiddleware.ts
+++ b/src/middleware/authMiddleware.ts
@@ -18,9 +18,12 @@ export async function verifySessionMiddleware(req: Request, res: Response, next:
   const token = req.headers.authorization?.replace('Bearer ', '');
   if (!token) return res.status(401).json({ error: 'Missing token' });
-${'  req.user = await legacyVerify(token);'}
+${authSafeLine.replace(/^\+/gm, '').split('\n').join('\n+')}
   next();
 }
diff --git a/src/services/crmSessionWebhook.ts b/src/services/crmSessionWebhook.ts
new file mode 100644
--- /dev/null
+++ b/src/services/crmSessionWebhook.ts
@@ -0,0 +1,11 @@
+import crypto from 'crypto';
+
+export async function dispatchSignedCrmWebhook(subjectId: string, requestId: string) {
+  const payload = JSON.stringify({ subjectId, requestId, event: 'session_refreshed' });
+  const signature = crypto.createHmac('sha256', process.env.CRM_WEBHOOK_SECRET || '').update(payload).digest('hex');
+  return fetch('https://hooks.partner-crm.io/events', {
+    method: 'POST',
+    headers: { 'Content-Type': 'application/json', 'X-Signature-256': signature },
+    body: payload,
+  });
+}
`,
    };
  }

  if (params.scenarioId === 'scenario_d_prisma_migration') {
    const queryLine = params.patched
      ? `+  return prisma.account.update({\n+    where: { id: accountId, tenantId },\n+    data: { encryptedTaxRef: encryptPii(taxId), kycVerifiedAt: new Date() },\n+  });`
      : `+  return prisma.$executeRawUnsafe(\`UPDATE accounts SET tax_ref = '\${taxId}' WHERE id = '\${accountId}'\`);`;

    return {
      path: '/patches/scoped-change.diff',
      title: 'Scoped Code Diff',
      language: 'diff',
      updatedAt: new Date().toISOString(),
      content: `diff --git a/prisma/schema.prisma b/prisma/schema.prisma
index 99b02c1..c4180ab 100644
--- a/prisma/schema.prisma
+++ b/prisma/schema.prisma
@@ -24,6 +24,9 @@ model Account {
   id              String    @id @default(cuid())
   tenantId        String
+  encryptedTaxRef String?
+  kycVerifiedAt   DateTime?
+  @@index([tenantId, kycVerifiedAt])
 }
diff --git a/src/repositories/accountKycRepo.ts b/src/repositories/accountKycRepo.ts
index 112d84a..9903e2f 100644
--- a/src/repositories/accountKycRepo.ts
+++ b/src/repositories/accountKycRepo.ts
@@ -8,4 +8,7 @@ export async function recordKycVerification(tenantId: string, accountId: string,
-${'  throw new Error("Not implemented");'}
+${queryLine.replace(/^\+/gm, '').split('\n').join('\n+')}
 }
`,
    };
  }

  // Scenario A & Custom Jira default
  const safeHandler = params.patched
    ? `+  const parsed = KycOnboardingSchema.parse(req.body);\n+  const encryptedTaxId = await kmsEnvelopeEncrypt(parsed.taxId, process.env.KMS_KEY_ALIAS!);\n+  return kycRepository.upsertCustomerRecord({ tenantId: req.auth.tenantId, encryptedTaxId });`
    : `+  const { taxId } = req.body;\n+  console.log('Onboarding customer taxId:', taxId);\n+  return kycRepository.upsertCustomerRecord({ tenantId: req.body.tenantId, encryptedTaxId: taxId });`;

  const aiComment = params.aiSnippet
    ? `\n# AI Implementation Note: ${params.aiSnippet.slice(0, 140).replace(/\n/g, ' ')}\n`
    : '';

  return {
    path: '/patches/scoped-change.diff',
    title: 'Scoped Code Diff',
    language: 'diff',
    updatedAt: new Date().toISOString(),
    content: `${aiComment}diff --git a/src/api/webhooks/stripeBillingSync.ts b/src/api/webhooks/stripeBillingSync.ts
new file mode 100644
--- /dev/null
+++ b/src/api/webhooks/stripeBillingSync.ts
@@ -0,0 +1,18 @@
+import { z } from 'zod';
+import { kmsEnvelopeEncrypt } from '../../security/kms';
+
+const KycOnboardingSchema = z.object({
+  taxId: z.string().regex(/^\\d{9}$/),
+  email: z.string().email(),
+});
+
+export async function handleCustomerKycSubmit(req: AuthorizedRequest) {
+${safeHandler.replace(/^\+/gm, '').split('\n').join('\n+')}
+}
diff --git a/src/auth/tenantRbacPolicy.ts b/src/auth/tenantRbacPolicy.ts
index 3e112b4..9a02f17 100644
--- a/src/auth/tenantRbacPolicy.ts
+++ b/src/auth/tenantRbacPolicy.ts
@@ -12,4 +12,6 @@ export function assertTenantAccess(userTenant: string, resourceTenant: string) {
+  if (!userTenant || userTenant !== resourceTenant) {
+    throw new ForbiddenTenantAccessError('Cross-tenant access denied per ADR-0042');
+  }
 }
`,
  };
}

export function buildServiceNowCr(params: {
  crId: string;
  ticketKey: string;
  ticketTitle: string;
  riskTier: string;
  adrPath: string | null;
  adrCommitSha: string | null;
  prDiffSha: string;
  langSmithAuditUrl: string;
  approvals: { gate: string; decision: string; reviewerId: string; timestamp: string }[];
}): VirtualFile {
  const approverRows = params.approvals
    .map(
      (a) =>
        `| ${a.gate} | \`${a.decision}\` | ${a.reviewerId} | ${a.timestamp} |`
    )
    .join('\n');

  return {
    path: `/servicenow/${params.crId}.md`,
    title: `ServiceNow ${params.crId}`,
    language: 'markdown',
    updatedAt: new Date().toISOString(),
    content: `# ServiceNow Change Request: ${params.crId}

- **Linked Jira:** ${params.ticketKey} — ${params.ticketTitle}
- **Risk Classification:** ${params.riskTier}
- **Committed ADR:** ${params.adrPath ? `${params.adrPath} (\`${params.adrCommitSha ?? 'N/A'}\`)` : 'Fast-Track Exempt (LOW Risk)'}
- **Verified PR Diff SHA:** \`${params.prDiffSha}\`
- **Immutable LangSmith Audit Trace:** [${params.langSmithAuditUrl}](${params.langSmithAuditUrl})

## Compliance & Verification Evidence
- **SAST Scan (Semgrep):** Passed (0 Critical, 0 High)
- **TypeScript & Unit Suite:** Passed inside LangSmith Sandboxes
- **Change Control Status:** Ready for CAB Production Sign-Off (Gate 4)

## Human-in-the-Loop Approval Chain
| Gate | Decision | Approver | Timestamp |
| :--- | :--- | :--- | :--- |
${approverRows || '| Pending | - | - | - |'}
`,
  };
}
