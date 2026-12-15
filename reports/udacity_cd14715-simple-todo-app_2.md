# Pull request review

udacity/cd14715-simple-todo-app #2

| Metric | Value |
| --- | --- |
| totalFiles | 1 |
| overallScore | 12 |
| criticalIssues | 3 |
| highPriorityTests | 6 |
| refactoringOpportunities | 3 |

Coverage values are static estimates. Repository tests were not executed.

## Recommendations

- **critical / Security — SQL Injection**: All three new functions (searchTodos, searchTodosByStatus, getTodosByUser) contain directly exploitable SQL injection vulnerabilities via string interpolation and concatenation. The fix pattern — parameterized queries with $1/$2 placeholders passed as the second argument to db.query() — is already used correctly by every existing function in the same file. This PR must not be merged until all three functions are rewritten to use parameterized queries. (src/todo.ts)
- **critical / Testing — Zero coverage for new functions**: The three new functions have no tests whatsoever in src/todo.test.ts (not imported, not called, not asserted). Given that all three contain SQL injection vulnerabilities, test coverage for injection payloads and correct parameterization is especially important. Tests should be added before merging. (src/todo.ts, src/todo.test.ts)
- **medium / Type Safety — Incorrect parameter type**: Align completed with the boolean domain model, validate runtime input and parameterize the query. A boolean TypeScript type is not a runtime security boundary. (src/todo.ts)

## src/todo.ts

### Code quality

Three confirmed SQL-injection risks are present in the added search functions: keyword interpolation at line 121, status concatenation at line 132 and user-ID interpolation at line 143. All should use bound query parameters, following the existing file pattern. Authorization at an unseen API layer and error-message exposure are not established by this module alone. Vulnerability annotations in this educational fixture are not themselves a defect. The conservative model-supplied score is retained. ESLint was not run for the remote-only target file.

Score: 12/100

- Line 121 [critical/security]: SQL injection via template-literal interpolation in searchTodos. The `keyword` parameter is embedded directly into a LIKE clause with no escaping or parameterization. An attacker supplying `%'; DROP TABLE todos; --` or any UNION-based payload fully controls the query. The surrounding codebase already uses a proven parameterized pattern (e.g., getTodoById at line 84, createTodo at line 68) that is deliberately not followed here.
  Fix: Use a parameterized query: `const query = 'SELECT * FROM todos WHERE title LIKE $1 OR description LIKE $1'; const rows = await db.query(query, ['%' + keyword + '%']);`. Escape LIKE metacharacters (% and _) in keyword before binding so they are treated as literals rather than wildcards.
- Line 132 [critical/security]: SQL injection via string concatenation in searchTodosByStatus. The `completed` parameter is accepted as `string` and concatenated directly into the WHERE clause without any validation, casting, or parameterization, and without surrounding SQL quotes. An attacker can pass `true OR 1=1 --` to return all rows, or a UNION payload to exfiltrate arbitrary data. This is the most exploitable form because the payload is injected directly as a SQL keyword/expression with no delimiters to escape.
  Fix: Change the domain parameter to boolean, validate untrusted inputs at the application boundary and bind it as a value: const rows = await db.query('SELECT * FROM todos WHERE completed = $1', [completed]); A TypeScript annotation alone does not validate runtime input or prevent injection.
- Line 143 [critical/security]: SQL injection via template-literal interpolation in getTodosByUser. The `userId` parameter is embedded inside single-quoted SQL string literals: `WHERE ut.user_id = '${userId}'`. An attacker can close the quote and inject arbitrary SQL, e.g., userId = `' OR '1'='1` returns all rows, or a stacked-query payload drops tables. The single-quote wrapping provides only the illusion of safety — it is trivially bypassed.
  Fix: Use a parameterized query: `const query = 'SELECT t.* FROM todos t JOIN user_todos ut ON t.id = ut.todo_id WHERE ut.user_id = $1'; const rows = await db.query(query, [userId]);`. Do not rely on surrounding quotes as an injection barrier.

### Test coverage (estimate)

Static estimate for the whole file: 12%; tests were not run. The existing src/todo.test.ts asserts validateTodoInput and sanitizeInput behavior, but none of the three newly added search functions is imported or tested. The prioritized gaps below are restricted to changed code; the broader pre-existing test debt is not treated as introduced by this PR.
Estimate: 12%. Test files: src/todo.test.ts

- [critical] src/todo.ts: searchTodos (lines 119-124): searchTodos is completely absent from todo.test.ts — not imported, not referenced in any describe/it block, zero assertions. The function contains a SQL injection vulnerability via direct template-literal interpolation with no parameterization; a single malicious call is sufficient to exploit it.
  Test: Mock db.query with jest.spyOn. Call searchTodos("' OR '1'='1") and assert db.query was called with a parameterized form (e.g., $1 placeholder) and that the raw payload does NOT appear literally in the query string. Call searchTodos('buy milk') and assert the return value equals the mocked rows array. Call searchTodos('') and assert it throws a validation error or returns [].
- [critical] src/todo.ts: searchTodosByStatus (lines 130-135): searchTodosByStatus is entirely untested: not imported, no call in any test, no assertions. It concatenates the `completed` parameter — typed as string, not boolean — directly into SQL without quoting or parameterization, making injection trivial with zero characters to escape.
  Test: Mock db.query. Call searchTodosByStatus(true) (after fixing the type) and assert db.query received a parameterized query (`WHERE completed = $1`) with params `[true]`. Call with the string `'true OR 1=1'` and assert db.query was NOT called with a string containing the literal injection payload. Call searchTodosByStatus(false) and assert returned rows equal the mock value.
- [critical] src/todo.ts: getTodosByUser (lines 141-146): getTodosByUser is entirely untested. It interpolates userId directly into a JOIN query inside single-quoted SQL string literals. Single-quote delimiters are present but breakable; a payload of `' OR '1'='1' --` escapes the literal and returns all todos for all users.
  Test: Mock db.query. Call getTodosByUser("' OR '1'='1' --") and assert db.query was called with a parameterized query (`WHERE ut.user_id = $1`) and params containing the raw string as a safe bound value. Call getTodosByUser('user_42') and assert the return value equals the mocked rows array. Call getTodosByUser('') and assert an error is thrown or db.query is not called.
- [high] src/todo.ts: searchTodos (lines 119-124) — empty/whitespace keyword: Passing an empty string produces `LIKE '%%'` which matches every row — semantically equivalent to getAllTodos but without ORDER BY. This is likely unintended and causes a full-table scan. No guard exists and no test covers it.
  Test: Call searchTodos('') and searchTodos('   '). Assert db.query is either not called or is called with a parameterized query that rejects/handles the empty-keyword case explicitly.
- [high] src/todo.ts: searchTodosByStatus (lines 130-135) — non-boolean string values: The parameter type is `string`, not `boolean`. Callers can pass 'TRUE', '1', '0', 'banana', or anything else. There is no normalization or allow-listing. `WHERE completed = banana` will error on PostgreSQL. No test validates any of these cases.
  Test: Call searchTodosByStatus('banana') and assert an error is thrown before db.query is called. Call searchTodosByStatus('TRUE') and assert it is normalized to a boolean param. Call searchTodosByStatus('') and assert an error is thrown.
- [high] src/todo.ts: getTodosByUser (lines 141-146) — empty/whitespace userId: An empty userId produces `WHERE ut.user_id = ''` which is a valid but semantically wrong query that returns no rows without signaling any error. The function has no guard, and callers receive an empty array silently, masking what should be a validation error.
  Test: Call getTodosByUser('') and assert an error is thrown with a descriptive message. Call getTodosByUser('   ') and assert the same. Verify db.query is not called in either case.

### Refactoring

Use the established parameterized-query pattern in all three added functions. The examples below are security-preserving modernizations for valid inputs, not an instruction to preserve malicious-input behavior. Keep runtime validation distinct from TypeScript type annotations.

- [high/modernize] src/todo.ts — searchTodos (lines 119-124): Replace template-literal string interpolation with a parameterized query to eliminate SQL injection, matching the established pattern of every other function in the file. Move LIKE wildcards into the bound parameter value.

Before:

    export async function searchTodos(keyword: string): Promise<Todo[]> {
      // ❌ VULNERABLE: Direct string interpolation in SQL query
      const query = `SELECT * FROM todos WHERE title LIKE '%${keyword}%' OR description LIKE '%${keyword}%'`;
      const rows = await db.query(query);
      return rows as Todo[];
    }

After:

    export async function searchTodos(keyword: string): Promise<Todo[]> {
      const query = 'SELECT * FROM todos WHERE title LIKE $1 OR description LIKE $1';
      const rows = await db.query(query, [`%${keyword}%`]);
      return rows as Todo[];
    }

Eliminates SQL injection. Aligns with the parameterized-query pattern used by every other function in the file. Reusing $1 twice avoids duplicating the wildcard-wrapped value.
- [high/modernize] src/todo.ts — searchTodosByStatus (lines 130-135): Fix two independent problems: (1) change parameter type from `string` to `boolean` to match the Todo interface and updateTodoStatus signature; (2) replace string concatenation with a parameterized query. Both changes are behavior-preserving for any correct caller already passing a boolean.

Before:

    export async function searchTodosByStatus(completed: string): Promise<Todo[]> {
      // ❌ VULNERABLE: User input directly concatenated without validation
      const sql = "SELECT * FROM todos WHERE completed = " + completed;
      const rows = await db.query(sql);
      return rows as Todo[];
    }

After:

    export async function searchTodosByStatus(completed: boolean): Promise<Todo[]> {
      const query = 'SELECT * FROM todos WHERE completed = $1';
      const rows = await db.query(query, [completed]);
      return rows as Todo[];
    }

Eliminates SQL injection. Corrects the parameter type to match the boolean field declared on the Todo interface and used in updateTodoStatus, giving the TypeScript compiler full visibility to reject bad callers. Renames `sql` to `query` for consistency with all other functions.
- [high/modernize] src/todo.ts — getTodosByUser (lines 141-146): Replace template-literal interpolation with a parameterized query. The existing single-quote wrapping in the SQL string does not prevent injection — an attacker can close the quote with `' OR '1'='1`.

Before:

    export async function getTodosByUser(userId: string): Promise<Todo[]> {
      // ❌ VULNERABLE: No input sanitization or parameterized query
      const query = `SELECT t.* FROM todos t JOIN user_todos ut ON t.id = ut.todo_id WHERE ut.user_id = '${userId}'`;
      const rows = await db.query(query);
      return rows as Todo[];
    }

After:

    export async function getTodosByUser(userId: string): Promise<Todo[]> {
      const query = 'SELECT t.* FROM todos t JOIN user_todos ut ON t.id = ut.todo_id WHERE ut.user_id = $1';
      const rows = await db.query(query, [userId]);
      return rows as Todo[];
    }

Eliminates SQL injection via quote-escape bypass. Removes the false sense of safety from the hard-coded single quotes in the template literal. Aligns with the file-wide parameterized-query pattern.

Generated: 2026-12-14T20:56:39.011Z | Duration: 347338ms
