# Module 05: Validation & Error Handling

## The Problem with Manual Validation

Look at what we had in Module 04's service:

```javascript
const VALID_STATUSES = ['todo', 'in-progress', 'done'];
const VALID_PRIORITIES = ['low', 'medium', 'high'];

export const create = async ({ title, description, priority, status, assignedTo }) => {
  const trimmedTitle = title?.trim();
  if (!trimmedTitle) throw new ValidationError('title cannot be empty');
  if (status && !VALID_STATUSES.includes(status)) {
    throw new ValidationError(`status must be one of: ${VALID_STATUSES.join(', ')}`);
  }
  if (priority && !VALID_PRIORITIES.includes(priority)) {
    throw new ValidationError(`priority must be one of: ${VALID_PRIORITIES.join(', ')}`);
  }
  // ... actual business logic starts here
};
```

Problems:
1. **Boilerplate** — if/else trees for every field in every endpoint
2. **Scattered** — validation logic repeated across controller and service
3. **Error format** — each developer formats validation errors differently
4. **No type safety** — even after validating, TypeScript doesn't know the type is correct
5. **Maintenance** — add a field? Remember to add validation everywhere it's used

---

## Zod — Schema-First Validation

Zod describes the *shape* of data using a schema. Validation is a side effect of parsing.

```javascript
import { z } from 'zod';

const createTaskSchema = z.object({
  body: z.object({
    title: z.string().min(1, 'title cannot be empty').max(200).trim(),
    priority: z.enum(['low', 'medium', 'high']).default('medium'),
    status: z.enum(['todo', 'in-progress', 'done']).default('todo'),
  }),
});

// Parsing: returns typed data or throws ZodError
const result = createTaskSchema.safeParse(input);
if (!result.success) {
  console.log(result.error.issues); // array of validation failures
} else {
  console.log(result.data); // typed, transformed data
}
```

---

## `parse()` vs `safeParse()`

```javascript
// parse() — throws ZodError on failure
try {
  const data = schema.parse(input);        // throws if invalid
} catch (err) {
  console.log(err.issues); // ZodError
}

// safeParse() — never throws, returns discriminated union
const result = schema.safeParse(input);

if (result.success) {
  result.data;  // typed, validated data
} else {
  result.error; // ZodError with full issue list
}
```

**Use `safeParse()` in middleware** — it never throws, no try/catch needed. Use `parse()` in tests or CLI scripts where you want it to throw.

---

## Essential Zod Features

```javascript
import { z } from 'zod';

const schema = z.object({
  // Strings
  title:       z.string().min(1).max(200).trim(),    // .trim() transforms the value
  slug:        z.string().regex(/^[a-z0-9-]+$/),
  email:       z.string().email(),
  id:          z.string().uuid(),

  // Numbers — use z.coerce.number() for query strings (they're always strings!)
  page:        z.coerce.number().int().positive().default(1),
  price:       z.number().min(0).max(9999.99),

  // Enums
  status:      z.enum(['todo', 'in-progress', 'done']),
  role:        z.enum(['admin', 'member']).default('member'),

  // Optional vs nullable
  description: z.string().optional(),            // can be undefined (field omitted)
  assignedTo:  z.string().uuid().nullable(),     // can be null (field present, value null)
  notes:       z.string().optional().nullable(), // can be undefined OR null

  // Booleans & dates
  active:      z.boolean().default(true),
  createdAt:   z.coerce.date(),                  // converts ISO string to Date object

  // Arrays
  tags:        z.array(z.string()).max(10),
});

// TypeScript type inference (works in .ts files):
// type Schema = z.infer<typeof schema>;
```

### The `z.coerce` trap — crucial for query strings

Query string values are **always strings**:
```
GET /tasks?page=2&limit=10
// req.query = { page: '2', limit: '10' }  ← both strings!
```

```javascript
// ❌ Wrong: z.number() rejects strings
page: z.number().default(1)  // '2' fails — it's a string

// ✅ Correct: z.coerce.number() converts '2' → 2
page: z.coerce.number().int().positive().default(1)
```

This is a **very common interview gotcha**.

---

## The Validate Middleware Pattern

One generic middleware that works for any schema:

```javascript
// middleware/validate.js
export const validate = (schema) => (req, res, next) => {
  const result = schema.safeParse({
    body:   req.body,
    params: req.params,
    query:  req.query,
  });

  if (!result.success) {
    return res.status(422).json({
      error: {
        type: 'ValidationError',
        message: 'Validation failed',
        status: 422,
        details: result.error.issues.map((issue) => ({
          field:   issue.path.join('.'),   // 'body.title', 'query.page'
          message: issue.message,
          code:    issue.code,             // 'too_small', 'invalid_enum_value'
        })),
      },
    });
  }

  // Attach validated + transformed data to req
  // req.validated.body is already trimmed, defaulted, coerced — trust it
  req.validated = result.data;
  next();
};
```

Usage in routes:
```javascript
router.post('/', validate(createTaskSchema), tasksController.create);
router.get('/',  validate(listTasksSchema),  tasksController.getAll);
```

The controller then reads from `req.validated` instead of `req.body`:
```javascript
export const create = async (req, res) => {
  const { body } = req.validated; // validated, typed, trimmed, defaulted
  const task = await tasksService.create(body);
  res.status(201).json({ data: task });
};
```

---

## 400 vs 422 — Know the Difference

This comes up in every SR interview:

| Status | Meaning | When |
|--------|---------|------|
| **400 Bad Request** | Request is malformed — can't even parse it | Invalid JSON body, wrong Content-Type, missing required headers |
| **422 Unprocessable Entity** | Syntactically valid but semantically wrong | JSON is fine, but fields fail validation rules |

```
POST /tasks with body: "this is not json"
→ 400 Bad Request (express.json() can't parse it)

POST /tasks with body: { "priority": "urgent" }  ← valid JSON
→ 422 Unprocessable Entity (priority must be low/medium/high)
```

Express's `express.json()` middleware automatically returns 400 for malformed JSON. Zod validation returns 422 for semantic failures.

---

## Consistent API Error Format

All errors from the API should have the same shape. This is what makes an API professional:

```javascript
// Domain error (NotFoundError, from service layer)
{
  "error": {
    "type": "NotFoundError",
    "message": "Task with id 'abc' not found",
    "status": 404
  }
}

// Validation error (from Zod, via validate middleware)
{
  "error": {
    "type": "ValidationError",
    "message": "Validation failed",
    "status": 422,
    "details": [
      { "field": "body.title",    "message": "title cannot be empty", "code": "too_small" },
      { "field": "body.priority", "message": "Invalid enum value",    "code": "invalid_enum_value" }
    ]
  }
}

// Server error (unhandled bug)
{
  "error": {
    "type": "InternalServerError",
    "message": "Internal server error",
    "status": 500
  }
}
```

Clients can always expect `{ error: { type, message, status } }`. Zod errors additionally have `details`.

---

## Where Validation Lives Now

After this module, the responsibility split is clear:

```
validate middleware  → Is the request the right shape? (Zod)
service layer        → Do the values make sense in the domain?
                       (assignedTo user exists, status transitions valid)
```

The service no longer does format validation — that's Zod's job. It only enforces business invariants.

```javascript
// Module 04 service — doing two jobs
export const create = ({ title, description, priority, status, assignedTo }) => {
  const trimmedTitle = title?.trim();                    // ← Zod's job
  if (!trimmedTitle) throw new ValidationError('...');   // ← Zod's job
  if (status && !VALID_STATUSES.includes(status)) ...    // ← Zod's job
  if (assignedTo) { ... check user exists ... }          // ← actually business logic
  return tasksRepo.create({ ... });
};

// Module 05 service — one job
export const create = ({ title, description, priority, status, assignedTo }) => {
  if (assignedTo) {                                      // ← only business rules
    const user = usersRepo.findById(assignedTo);
    if (!user) throw new NotFoundError('User', assignedTo);
  }
  return tasksRepo.create({ title, description, priority, status, assignedTo });
};
```

---

## Running Module 05

```bash
npm run m05
```

```bash
# ✅ Valid request
curl -X POST http://localhost:3005/api/v1/tasks \
  -H "Content-Type: application/json" \
  -d '{"title":"Learn Zod","priority":"high"}'

# 422 — missing required field (title)
curl -X POST http://localhost:3005/api/v1/tasks \
  -H "Content-Type: application/json" \
  -d '{"priority":"high"}'

# 422 — multiple validation errors at once (Zod collects ALL errors, not just first)
curl -X POST http://localhost:3005/api/v1/tasks \
  -H "Content-Type: application/json" \
  -d '{"title":"","priority":"urgent","status":"pending"}'

# 422 — invalid UUID for assignedTo
curl -X POST http://localhost:3005/api/v1/tasks \
  -H "Content-Type: application/json" \
  -d '{"title":"Task","assignedTo":"not-a-uuid"}'

# 404 — assignedTo is valid UUID but user doesnt exist (business rule in service)
curl -X POST http://localhost:3005/api/v1/tasks \
  -H "Content-Type: application/json" \
  -d '{"title":"Task","assignedTo":"00000000-0000-0000-0000-000000000000"}'

# Query string coercion — page and limit are strings in req.query, Zod converts
curl "http://localhost:3005/api/v1/tasks?page=2&limit=2"

# 422 — invalid query string value
curl "http://localhost:3005/api/v1/tasks?status=invalid"

# 400 — malformed JSON (express.json() handles this before Zod)
curl -X POST http://localhost:3005/api/v1/tasks \
  -H "Content-Type: application/json" \
  -d 'this is not json'
```

---

## SR Interview Questions — Module 05

---

### Q1: Why use Zod over manual validation?

**Answer:**

Manual validation is verbose boilerplate that's easy to get wrong or forget. Zod provides:

1. **Declarative schemas** — the shape of data is obvious from the schema definition
2. **All errors at once** — Zod collects every issue in one parse, not just the first one
3. **Transformation** — `.trim()`, `.default()`, `z.coerce.number()` modify data during parsing
4. **Single source of truth** — the schema defines validation AND the expected type
5. **TypeScript inference** — `z.infer<typeof schema>` gives you a type for free

The most important point for the interview: with Zod, you get **all validation errors in one response**. Manual validation typically throws on the first error and the client has to fix and retry — frustrating UX.

---

### Q2: What's the difference between `z.parse()` and `z.safeParse()`?

**Answer:**

`z.parse(input)` — throws a `ZodError` if validation fails. Good for tests and scripts where you want a hard failure.

`z.safeParse(input)` — never throws. Returns `{ success: true, data }` or `{ success: false, error }`. Good for middleware and application code where you want to handle the error gracefully without try/catch.

In production middleware, always use `safeParse` — you own the control flow, no unexpected exceptions.

---

### Q3: Where should validation live in a layered architecture?

**Answer:**

**Input validation** (format, required fields, enum values, string lengths) belongs in validation middleware, before the controller runs. Zod handles this. The controller and service never see invalid data.

**Business rule validation** (assignedTo user must exist, status transitions) belongs in the service layer. These require domain knowledge and possibly DB queries — Zod schemas can't express them.

The key distinction: if you can validate it without querying the database or knowing the business domain, it's format validation → Zod. If you need a DB lookup or domain knowledge, it's a business rule → service.

---

### Q4: What's the difference between 400 Bad Request and 422 Unprocessable Entity?

**Answer:**

- **400 Bad Request**: the server can't understand the request at all — malformed JSON, wrong Content-Type, corrupted data. `express.json()` returns 400 when it can't parse the body.

- **422 Unprocessable Entity**: the request is syntactically valid (JSON parsed fine, Content-Type correct) but the values fail semantic validation. The body `{ "priority": "urgent" }` is valid JSON but fails because `priority` must be one of `low|medium|high`.

In practice, many APIs use 400 for both — that's acceptable. But 422 is more precise and communicates to clients that their data structure is right but the values are wrong.

---

### Q5: How does Zod collect all errors instead of failing on the first one?

**Answer:**

By default, Zod uses "eager" validation mode and collects all issues in a single `ZodError`. This is one of its core advantages over throwing on the first failure.

For nested objects, Zod validates every field independently. The `error.issues` array contains one entry per failing field, each with `path`, `message`, and `code`.

```javascript
// Input: { title: "", priority: "urgent", status: "pending" }
// result.error.issues = [
//   { path: ['title'],    message: 'String must contain at least 1 character', code: 'too_small' },
//   { path: ['priority'], message: 'Invalid enum value',                       code: 'invalid_enum_value' },
//   { path: ['status'],   message: 'Invalid enum value',                       code: 'invalid_enum_value' },
// ]
```

The client gets all errors in one response and can fix everything at once.

---

*Next: Module 06 — Authentication & Authorization (JWT, refresh tokens, RBAC)*
