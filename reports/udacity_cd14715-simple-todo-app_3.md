# Pull request review

udacity/cd14715-simple-todo-app #3

| Metric | Value |
| --- | --- |
| totalFiles | 1 |
| overallScore | 22 |
| criticalIssues | 0 |
| highPriorityTests | 6 |
| refactoringOpportunities | 3 |

Coverage values are static estimates. Repository tests were not executed.

## Recommendations

- **high / Tests**: Add src/premium.test.ts around the public functions, with a mocked database and deterministic clock. The current module has no relevant assertions. (src/premium.ts, src/premium.test.ts)
- **high / Validation**: Correct the expiry boundary at line 82 and reject alphabetic card/CVV input; add regression tests through processPremiumPayment. (src/premium.ts)
- **high / Persistence consistency**: Make the simulated payment and subscription database writes atomic. A real gateway would require a separately designed idempotency/reconciliation workflow. (src/premium.ts)
- **medium / Data boundaries**: Define cent-rounding and stored-feature JSON validation contracts. Do not infer external gateway or compliance behavior that is absent from the source. (src/premium.ts)

## src/premium.ts

### Code quality

The new module has concrete validation and persistence-consistency risks: expiry is compared against the first day of its month, nondigit card input passes length-only validation, and separate payment/subscription writes can leave an inconsistent simulated record. Pricing lacks an explicit cent-rounding policy, and stored feature JSON has no shape validation. The gateway is explicitly simulated; no real card charge or CVV persistence was observed, and no compliance-scope conclusion is made. ESLint was not run for the remote-only target file. The conservative model-supplied quality score is retained.

Score: 22/100

- Line 52 [high/bug-risk]: The simulated payment record is inserted with completed status before the separate subscription upsert. If the upsert rejects, processPremiumPayment rejects after a completed payment record has already been written, with no transaction tying the two database writes together. No actual external card charge is implemented in this fixture.
  Fix: Run the simulated payment insert and subscription upsert in one database transaction. If a real gateway is added later, design explicit idempotency and reconciliation around its separate external side effect.
- Line 108 [medium/bug-risk]: The price calculation returns fractional-cent amounts: premium computes approximately 11.07891 and enterprise approximately 55.43891. Those values are passed to the payment record without an explicit rounding policy. The code does not show a displayed price, so it does not establish that paying a displayed rounded amount is incorrectly rejected.
  Fix: Define a rounding policy and represent prices in integer minor units, or use a decimal-money representation. Test both tiers and the exact payment threshold against the chosen policy.
- Line 82 [high/bug-risk]: The expiry-date check constructs new Date(2000 + parseInt(year), parseInt(month) - 1), which sets the boundary to the first millisecond of the expiration month. Cards are valid through the last day of the stated month. A card expiring 12/26 will be rejected for any charge after 2026-12-01T00:00:00 even though it remains valid through 2026-12-31T23:59:59.
  Fix: Set the expiry boundary to the last instant of the expiration month: new Date(2000 + parseInt(year, 10), parseInt(month, 10), 0, 23, 59, 59, 999) — passing day 0 of the next month is equivalent to the last day of the target month.
- Line 65 [high/bug-risk]: Validation checks cardNumber length but not whether its characters are digits. For example, a 16-character value ending in X, a three-character CVV and a future MM/YY expiry pass the current checks. The simulated payment path can then record that invalid card input as completed; no real gateway validates it in this fixture.
  Fix: Validate supported numeric card formats and CVV characters, and test invalid alphabetic input through processPremiumPayment. For a real integration, use a payment provider to validate/tokenize cards; do not treat these local checks as proof of a real successful charge.
- Line 167 [medium/bug-risk]: Database features text is parsed without validating the resulting value in hasFeatureAccess (line 167) and getUserSubscription (line 188). Malformed JSON rejects the promise, and a valid JSON value of the wrong shape can fail at .includes or violate the declared string[] return contract. This is a data-boundary robustness concern; a web response or caller-side catch is not shown.
  Fix: Parse and validate features as an array of strings at the database boundary. Define whether corrupt subscription data produces a typed integrity error or a fail-closed access result; cover that contract with tests.

### Test coverage (estimate)

Static estimate: 0%; tests were not run. The PR head has todo tests but no tests importing premium.ts. The six combined gaps below cover the three exported entry points and their private helpers through observable behavior. In particular, mock the database dependency rather than trying to spy on unexported local functions. The gateway in this fixture is a database simulation, not an actual payment processor.
Estimate: 0%. Test files: none found

- [critical] processPremiumPayment lines 33-35; validatePaymentDetails lines 61-89: Card validation has no tests, including malformed inputs and the last valid calendar month. Exercise the private validator through the public payment function.
  Test: Mock the exported database query dependency and freeze the clock at 2026-12-14. Check invalid length, alphabetic card/CVV characters and malformed MM/YY. Add a regression asserting that an otherwise valid card expiring 12/26 remains valid through that month; this expectation exposes the current first-of-month bug.
- [critical] processPremiumPayment lines 38-42; calculateSubscriptionPrice lines 95-109: Prevents undercharging. If this branch silently broke, users could pay $0.01 for a $10.79 subscription. No test verifies the threshold is calculated correctly or that the error is thrown.
  Test: For premium and enterprise, assert that a payment below the calculated threshold rejects before any database write. Cover the exact threshold and document the expected cent-rounding policy; the current formula returns fractional-cent values.
- [critical] processPremiumPayment lines 45-49; chargeCard lines 115-127: When the DB insert for the payment record fails, processPremiumPayment must return false and must NOT call upgradeUserSubscription. Without this test, a regression could grant premium access even when the payment record fails to persist.
  Test: Mock db.query to reject the simulated payment insert. Assert processPremiumPayment resolves false and no subscription upsert is attempted. Mock the database module, not an inaccessible private helper.
- [critical] processPremiumPayment lines 45-54; upgradeUserSubscription lines 133-144: The happy-path success return is completely untested. Any ordering bug or missing await would go undetected.
  Test: Mock two successful database writes. For each tier, assert the public function resolves true, the payment insert receives only the last four card digits, and the subscription parameters include the requested user/tier, appropriate feature set and one-year validity. Assert no full card number or CVV is in the recorded query parameters.
- [high] processPremiumPayment line 52: If the subscription UPSERT fails after the payment has already been successfully recorded, the user is charged but never upgraded. The error propagates as an unhandled rejection with no compensation mechanism.
  Test: Resolve the first mocked payment insert and reject the second subscription upsert. Assert rejection and the observed write order. When transaction support is added, extend the regression to require rollback so a completed simulated payment record is not left behind.
- [critical] hasFeatureAccess lines 150-169; getUserSubscription lines 175-190: Neither exported read function has assertions for absent rows, expiry, feature membership, mapping or corrupt stored feature data.
  Test: Mock database rows and freeze time. Assert no row gives false/null, expired subscriptions deny access, a future subscription grants only included features, and retrieval maps dates/features correctly. Cover malformed JSON and a non-array JSON value using the explicitly agreed integrity-error or fail-closed contract.

### Refactoring

Prioritize testable database/clock seams and composition of the premium/enterprise feature sets. Keep the semantic expiry correction and money-rounding policy explicit rather than hiding them inside a nominally behavior-preserving refactor.

- [high/pattern-improvement] src/premium.ts:7 and database callers at lines 115-190: Inject a small database-client interface instead of relying exclusively on the imported singleton. This gives direct dependency control for tests; module mocking is also possible with the existing design.

Before:

    import { db } from './database';
    
    export async function hasFeatureAccess(userId: string, feature: string): Promise<boolean> {
      const rows = await db.query('SELECT features, valid_until FROM subscriptions WHERE user_id = $1', [userId]);
      // ...
    }

After:

    import { db as defaultDb } from './database';
    
    export interface DbClient {
      query(sql: string, params?: unknown[]): Promise<unknown[]>;
    }
    
    export async function hasFeatureAccess(
      userId: string,
      feature: string,
      dbClient: DbClient = defaultDb
    ): Promise<boolean> {
      const rows = await dbClient.query(
        'SELECT features, valid_until FROM subscriptions WHERE user_id = $1',
        [userId]
      );
      // ... rest unchanged
    }
    
    // In Jest tests:
    // const fakeDb: DbClient = { query: jest.fn().mockResolvedValue([...]) };
    // await hasFeatureAccess('u1', 'api_access', fakeDb);

Every function becomes independently unit-testable with a jest.fn() stub. The default parameter preserves the exact existing runtime behaviour for all callers that do not pass a database client. No production call site changes are required.
- [medium/extract-function] validatePaymentDetails lines 75-86: The expiry-date logic inside validatePaymentDetails has two distinct responsibilities: checking MM/YY format with a regex, and constructing a Date and comparing it to now. Extracting a named helper makes the expiry concern independently testable and adds a clock-injection seam for deterministic tests.

Before:

      const expiryRegex = /^(0[1-9]|1[0-2])\/\d{2}$/;
      if (!expiryRegex.test(expiryDate)) { return false; }
      const [month, year] = expiryDate.split('/');
      const expiryDateObj = new Date(2000 + parseInt(year), parseInt(month) - 1);
      if (expiryDateObj < new Date()) { return false; }

After:

    const EXPIRY_REGEX = /^(0[1-9]|1[0-2])\/\d{2}$/;
    
    /** Returns false if the MM/YY string is malformed or in the past. */
    function isExpiryValid(expiryDate: string, now: Date = new Date()): boolean {
      if (!EXPIRY_REGEX.test(expiryDate)) { return false; }
      const [month, year] = expiryDate.split('/');
      const expiry = new Date(2000 + parseInt(year, 10), parseInt(month, 10) - 1);
      return expiry >= now;
    }
    
    // Inside validatePaymentDetails:
    // if (!isExpiryValid(expiryDate)) { return false; }

isExpiryValid is independently testable with fixed Date arguments covering boundary months. parseInt gains an explicit radix (10), removing a latent edge case. The module-level EXPIRY_REGEX constant is compiled once instead of on every validatePaymentDetails call.
- [medium/simplify] upgradeUserSubscription lines 134-136: The enterprise features array repeats every element of the premium features array plus two extras. If a new premium feature is ever added, the enterprise list must also be updated manually or it silently diverges. Composing enterprise features from the premium list makes the relationship explicit and extension to a future tier a one-line change.

Before:

      const features = tier === 'premium'
        ? ['unlimited_todos', 'priority_support', 'custom_themes']
        : ['unlimited_todos', 'priority_support', 'custom_themes', 'api_access', 'team_collaboration'];

After:

    const PREMIUM_FEATURES   = ['unlimited_todos', 'priority_support', 'custom_themes'] as const;
    const ENTERPRISE_FEATURES = [...PREMIUM_FEATURES, 'api_access', 'team_collaboration'] as const;
    
    const TIER_FEATURES: Record<'premium' | 'enterprise', readonly string[]> = {
      premium:    PREMIUM_FEATURES,
      enterprise: ENTERPRISE_FEATURES,
    };
    
    // Inside upgradeUserSubscription:
    // const features = TIER_FEATURES[tier];

Adding a new premium feature in one place automatically propagates to enterprise. The lookup table eliminates the ternary. The as const assertion allows TypeScript to narrow feature values as literals.

Generated: 2026-12-14T21:04:59.677Z | Duration: 500663ms
