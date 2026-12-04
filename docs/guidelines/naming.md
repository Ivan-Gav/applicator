# TypeScript Naming Conventions

## Project decisions

Where this guide and the rest of the project meet, these decisions apply:

- **Files.** A `.tsx` file whose main export is a React component is named in
  PascalCase after it (`ConsentForm.tsx`); every other file is kebab-case.
  Next.js folder syntax is exempt: route groups `(protected)`, dynamic segments
  `[versionId]`, private folders `_utils`, and `.well-known`.
- **Constants.** A module-level primitive that never changes is
  `UPPER_SNAKE_CASE` (`AUTH_COOKIE_PREFIX`); an object or an array never is. An `as const` object of values
  with meaning keeps its PascalCase name and a same-named type
  (`SignInFailureReason`), as "No magic strings" in CLAUDE.md requires.
- **Tests.** Vitest files end in `.test.ts(x)` and use `it` with present-tense
  titles; Playwright files under `e2e/` end in `.spec.ts` and use its own `test`.
  The suffix tells the two runners apart. Test doubles: an in-memory implementation of a port is
  `InMemory…` (CLAUDE.md), a `vi.fn()` is `mock…`, a `vi.spyOn` is `…Spy`.
  A mock passed to an `on…` prop keeps its `mock…` name. Test data comes from
  `build…` factories; a function that finds an element is `get…`/`query…`,
  as Testing Library's own are.
- **`t`** names a screen's texts (`const t = messages.oauthConsent`), as
  next-intl's `useTranslations` does. A file that needs a second group names
  it in full (`applicationsText`), never with another single letter.
- **shadcn primitives** in `src/ui/kit/` are generated code with shadcn's
  API (`asChild`, `inset`) and are exempt.
- **A state setter passed directly** as a handler (`onOpenChange={setIsOpen}`)
  needs no `handle…` wrapper.
- **Enforcement** lives in `eslint.config.mjs` (section 15 lists what it covers).

### 1. General Principles

#### 1.1 Names should reveal intent

A reader should know what a variable holds or what a function does without reading its implementation.

```ts
// ❌ Bad
const d = 86400;
const list = await getData();
function process(x: Order) { /* ... */ }

// ✅ Good
const secondsPerDay = 86400;
const activeUsers = await fetchActiveUsers();
function calculateOrderTotal(order: Order) { /* ... */ }
```

#### 1.2 Use English, and keep it pronounceable and searchable

```ts
// ❌ Bad
const polzovatel = getUser();
const genymdhms = new Date();
const x7 = 7;

// ✅ Good
const user = getUser();
const generationTimestamp = new Date();
const maxLoginAttempts = 7;
```

#### 1.3 Avoid abbreviations unless they are universally known

Accepted abbreviations include `id`, `url`, `api`, `html`, `json`, `http`, `db`, `config`, `params`, `props`, `min`, and `max`. Everything else should be spelled out.

```ts
// ❌ Bad
const usrCnt = 10;
const btnClkHndlr = () => {};
const custAddr = customer.address;

// ✅ Good
const userCount = 10;
const handleButtonClick = () => {};
const customerAddress = customer.address;
```

#### 1.4 Avoid noise and filler words

Words like `data`, `info`, `object`, `item`, `value`, `manager`, and `thing` rarely add meaning on their own.

```ts
// ❌ Bad
const userData = await fetchUser(id);
const productInfo = getProduct();
class DataManager {}

// ✅ Good
const user = await fetchUser(id);
const product = getProduct();
class InvoiceRepository {}
```

#### 1.5 Use one word per concept, consistently

Pick one verb for each kind of operation and use it across the whole codebase.

```ts
// ❌ Bad: three verbs for the same operation
fetchUsers();
retrieveOrders();
loadProducts();

// ✅ Good
fetchUsers();
fetchOrders();
fetchProducts();
```

#### 1.6 Name length should match scope

Single-letter names are acceptable only in very small scopes, such as loop indices or short lambdas. The wider the scope, the more descriptive the name should be.

```ts
// ✅ Acceptable: tiny scope
for (let i = 0; i < rows.length; i++) { /* ... */ }
const ids = users.map((u) => u.id);

// ❌ Bad: short name with wide scope
let t = 0; // used across a 200-line module

// ✅ Good
let totalRetryCount = 0;
```

#### 1.7 Don't repeat context

Inside a class or object, the containing name already gives context.

```ts
// ❌ Bad
class User {
  userName: string;
  userEmail: string;
  getUserAge(): number { /* ... */ }
}

// ✅ Good
class User {
  name: string;
  email: string;
  getAge(): number { /* ... */ }
}
```

---

### 2. Casing Rules

|Identifier|Case|Example|
|---|---|---|
|Variables, parameters|`camelCase`|`deliveryService`, `orderCount`|
|Functions, methods|`camelCase`|`getUserList`, `calculateTax`|
|Properties|`camelCase`|`user.firstName`|
|Classes|`PascalCase`|`DeliveryService`|
|Interfaces, type aliases|`PascalCase`|`User`, `OrderStatus`|
|Enums and enum members|`PascalCase`|`OrderStatus.Shipped`|
|Type parameters|`PascalCase` (often `T`)|`T`, `TResponse`|
|React components|`PascalCase`|`UserCard`|
|Global true constants|`UPPER_SNAKE_CASE`|`MAX_RETRY_COUNT`|

#### 2.1 camelCase for variables, functions, parameters, and properties

```ts
// ❌ Bad
const DeliveryService = new DeliveryServiceImpl();
const delivery_service = createDeliveryService();
function Get_User_List() {}

// ✅ Good
const deliveryService = new DeliveryService();
function getUserList() {}
```

#### 2.2 PascalCase for classes, interfaces, types, and enums

```ts
// ❌ Bad
class deliveryService {}
interface user_profile {}
type orderStatus = 'pending' | 'shipped';

// ✅ Good
class DeliveryService {}
interface UserProfile {}
type OrderStatus = 'pending' | 'shipped';
```

#### 2.3 UPPER_SNAKE_CASE only for true module-level constants

Use it for hardcoded, never-changing primitive values defined at module level, not for every `const`.

```ts
// ❌ Bad: local const that is computed at runtime
function handleRequest(request: Request) {
  const REQUEST_START_TIME = Date.now();
}

// ❌ Bad: true constant written as a regular variable
const maxRetryCount = 3; // at module level, used as configuration

// ✅ Good
const MAX_RETRY_COUNT = 3;
const API_BASE_URL = 'https://api.example.com';

function handleRequest(request: Request) {
  const requestStartTime = Date.now();
}
```

#### 2.4 Treat acronyms as regular words

Writing `userId` and `HttpClient` keeps word boundaries readable and avoids clashes like `XMLHTTPRequest`.

```ts
// ❌ Bad
const userID = 42;
class HTTPClient {}
function parseJSON(input: string) {}
const XMLHTTPRequestURL = '...';

// ✅ Good
const userId = 42;
class HttpClient {}
function parseJson(input: string) {}
const xmlHttpRequestUrl = '...';
```

---

### 3. Variables

#### 3.1 Use nouns that describe the content

```ts
// ❌ Bad
const temp = await fetchInvoice(id);
const result = users.filter((user) => user.isActive);
const service = new DeliveryService();

// ✅ Good
const invoice = await fetchInvoice(id);
const activeUsers = users.filter((user) => user.isActive);
const deliveryService = new DeliveryService();
```

#### 3.2 Use plural names for collections

```ts
// ❌ Bad
const user = await fetchUsers();     // holds an array
const productArray = getProducts();  // type is encoded in the name

// ✅ Good
const users = await fetchUsers();
const products = getProducts();
```

#### 3.3 Name maps and dictionaries by key and value

The `valueByKey` pattern makes lookups self-explanatory.

```ts
// ❌ Bad
const userMap = new Map<string, User>();
const prices: Record<string, number> = {};

// ✅ Good
const usersById = new Map<string, User>();
const priceByProductId: Record<string, number> = {};

const user = usersById.get(userId);
```

#### 3.4 Include units when the type alone is ambiguous

```ts
// ❌ Bad
const timeout = 5000;
const delay = 3;
const fileSize = 1024;

// ✅ Good
const timeoutMs = 5000;
const delaySeconds = 3;
const fileSizeBytes = 1024;
```

#### 3.5 Don't encode the type in the name

TypeScript's type system already carries this information.

```ts
// ❌ Bad
const usersArray: User[] = [];
const nameString: string = 'Alice';
const configObject: Config = loadConfig();

// ✅ Good
const users: User[] = [];
const name = 'Alice';
const config = loadConfig();
```

---

### 4. Booleans

#### 4.1 Prefix with `is`, `has`, `can`, `should`, `was`, or `will`

The name should read as a yes/no question. This applies to variables, properties, and parameters alike.

|Prefix|Meaning|Example|
|---|---|---|
|`is`|State or identity|`isActive`, `isLoading`|
|`has`|Possession|`hasPermission`, `hasChildren`|
|`can`|Ability|`canEdit`, `canRetry`|
|`should`|Recommendation or flag|`shouldRefresh`, `shouldNotify`|
|`was` / `did`|Past state|`wasModified`, `didSubmit`|
|`will`|Future state|`willExpire`|

```ts
// ❌ Bad
const active = true;
const permission = false;
const loading = true;
const edit = user.role === 'admin';

// ✅ Good
const isActive = true;
const hasPermission = false;
const isLoading = true;
const canEdit = user.role === 'admin';
```

#### 4.2 Use positive names and avoid negations

Double negatives like `!isNotEnabled` are hard to read.

```ts
// ❌ Bad
const isNotVisible = false;
const isDisabled = !isEnabled;
if (!isNotVisible) { /* ... */ }

// ✅ Good
const isVisible = true;
if (isVisible) { /* ... */ }
```

#### 4.3 Name boolean-returning functions as questions

```ts
// ❌ Bad
function checkEmail(email: string): boolean {}
function permission(user: User): boolean {}

// ✅ Good
function isValidEmail(email: string): boolean {}
function hasPermission(user: User, action: Action): boolean {}
```

---

### 5. Functions and Methods

#### 5.1 Start with a verb

A function performs an action, so its name should be a verb or verb phrase.

```ts
// ❌ Bad
function userList(): User[] {}
function total(items: CartItem[]): number {}
function emailValidation(email: string) {}

// ✅ Good
function getUserList(): User[] {}
function calculateTotal(items: CartItem[]): number {}
function validateEmail(email: string) {}
```

#### 5.2 Use a consistent verb vocabulary

|Verb|Meaning|Example|
|---|---|---|
|`get`|Return something available, usually sync and cheap|`getFullName()`|
|`fetch`|Load from a remote source (HTTP, DB), async|`fetchOrders()`|
|`create`|Create a new entity or instance|`createInvoice()`|
|`build`|Assemble a complex object step by step|`buildQueryString()`|
|`calculate` / `compute`|Derive a value|`calculateDiscount()`|
|`parse`|Turn raw input into structured data|`parseDate()`|
|`format`|Turn data into a display string|`formatCurrency()`|
|`to` / `convert`|Convert between representations|`toDto()`, `convertToUtc()`|
|`validate`|Check correctness, throw or return errors|`validateForm()`|
|`update` / `delete`|Mutate or remove|`updateProfile()`|
|`handle`|Event handler implementation|`handleSubmit()`|
|`on`|Event handler prop or callback|`onSubmit`|

```ts
// ❌ Bad: getter with a network call and mutation
function getUser(id: string): Promise<User> {
  return http.get(`/users/${id}`);
}

// ✅ Good
function fetchUser(id: string): Promise<User> {
  return http.get(`/users/${id}`);
}
```

#### 5.3 Event handlers: `handle*` for implementations, `on*` for props

```tsx
// ❌ Bad
<Button click={submit} />
const onSubmitClick = () => {}; // implementation named like a prop

// ✅ Good
type ButtonProps = {
  onClick: () => void;
};

const handleSubmit = () => { /* ... */ };
<Button onClick={handleSubmit} />
```

#### 5.4 One function, one responsibility

If a name needs `And`, the function is probably doing too much.

```ts
// ❌ Bad
function validateAndSaveUser(user: User) {}

// ✅ Good
function validateUser(user: User) {}
function saveUser(user: User) {}
```

#### 5.5 Prefer an options object or separate functions over boolean flags

A bare `true` at the call site tells the reader nothing.

```ts
// ❌ Bad
createUser(userData, true, false);

// ✅ Good
createUser(userData, { shouldSendWelcomeEmail: true, isAdmin: false });

// ✅ Also good
createUser(userData);
createAdminUser(userData);
```

---

### 6. Classes

#### 6.1 Use specific nouns, not vague suffixes

Avoid generic `Manager`, `Processor`, `Helper`, `Data`, or `Info` when a more precise role exists.

```ts
// ❌ Bad
class UserManager {}
class DataProcessor {}
class Helpers {}

// ✅ Good
class UserRepository {}
class PaymentGateway {}
class InvoicePdfRenderer {}
```

#### 6.2 An instance takes the camelCase form of its class

```ts
// ❌ Bad
const ds = new DeliveryService();
const obj = new UserRepository();

// ✅ Good
const deliveryService = new DeliveryService();
const userRepository = new UserRepository();
```

---

### 7. Interfaces and Type Aliases

#### 7.1 Use PascalCase nouns that describe the shape

```ts
// ❌ Bad
type userObj = {};
type Data = { id: string; total: number };

// ✅ Good
type User = {};
type Order = { id: string; total: number };
```

#### 7.2 No prefixes or suffixes that state the kind

```ts
// ❌ Bad
interface IUser {}
interface UserInterface {}
type TOrder = {};
type OrderType = {};

// ✅ Good
type User = {};
type Order = {};
```

#### 7.3 Name implementations by what makes them specific

Don't add an `I` prefix to the abstraction or an `Impl` suffix to the implementation.

```ts
// ❌ Bad
interface ILogger { log(message: string): void; }
class Logger implements ILogger {}
class LoggerImpl implements Logger {}

// ✅ Good
interface Logger { log(message: string): void; }
class ConsoleLogger implements Logger {}
class SentryLogger implements Logger {}
```

#### 7.4 Use conventional suffixes for well-known roles

Suffixes like `Props`, `State`, `Options`, `Config`, `Request`, `Response`, and `Dto` describe purpose, not kind, so they're fine.

```ts
// ❌ Bad
type ButtonInterface = {};
type Params = { page: number }; // too generic

// ✅ Good
type ButtonProps = {};
type PaginationOptions = { page: number; pageSize: number };
type CreateUserRequest = {};
type UserResponse = {};
```

#### 7.5 Use singular names for union types

```ts
// ❌ Bad
type OrderStatuses = 'pending' | 'shipped' | 'delivered';

// ✅ Good
type OrderStatus = 'pending' | 'shipped' | 'delivered';
```

---

### 8. Generic Type Parameters

Use `T`, `K`, and `V` for simple, obvious generics. When there are several parameters or the meaning isn't obvious, use a descriptive PascalCase name with a `T` prefix. This is the one place a `T` prefix is appropriate.

```ts
// ❌ Bad
function mapValues<A, B, C>(input: Record<A, B>, fn: (value: B) => C) {}
type ApiResult<data, err> = {};

// ✅ Good
function identity<T>(value: T): T {}
function mapValues<K extends string, TInput, TOutput>(
  input: Record<K, TInput>,
  mapper: (value: TInput) => TOutput,
): Record<K, TOutput> {}

type ApiResult<TData, TError = Error> = {};
```

---

### 9. Enums

Use a singular PascalCase name with PascalCase members. In this project, `as const` objects are used instead of enums.

```ts
// ❌ Bad
enum OrderStatuses { PENDING, SHIPPED }
enum EOrderStatus { pending, shipped }
enum order_status { Pending, Shipped }

// ✅ Good
const OrderStatus = {
  Pending: 'pending',
  Shipped: 'shipped',
} as const;

type OrderStatus = (typeof OrderStatus)[keyof typeof OrderStatus];
```

---

### 10. Private Members and Unused Parameters

Use the `private` modifier or native `#` private fields instead of an underscore prefix. The only accepted use of a leading `_` is to mark an intentionally unused parameter.

```ts
// ❌ Bad
class Cart {
  _items: CartItem[] = [];
  private _total = 0;
}

// ✅ Good
class Cart {
  private items: CartItem[] = [];
  #total = 0;
}

// ✅ Acceptable: intentionally unused parameter
app.use((_request, response, next) => { /* ... */ });
```

---

### 11. Don't Bring in Conventions from Other Languages or Outdated Practices

TypeScript has its own established conventions. Patterns that are idiomatic elsewhere, or that were common in early TypeScript, make code look foreign and inconsistent.

#### 11.1 `I` prefix for interfaces (C#, old TypeScript handbook)

```ts
// ❌ Bad
interface IUserRepository {}

// ✅ Good
interface UserRepository {}
```

#### 11.2 Hungarian notation (C/C++, VB, early Windows APIs)

```ts
// ❌ Bad
const strName = 'Alice';
const bIsActive = true;
const arrUsers: User[] = [];
const objConfig = loadConfig();
const nCount = 0;

// ✅ Good
const name = 'Alice';
const isActive = true;
const users: User[] = [];
const config = loadConfig();
const count = 0;
```

#### 11.3 `needle` / `haystack` (PHP standard library)

```ts
// ❌ Bad
function find(needle: string, haystack: string[]) {}

// ✅ Good
function findMatches(searchQuery: string, items: string[]) {}
```

#### 11.4 snake_case (Python, PHP, Ruby, SQL)

When an external API or database returns snake_case, map it to camelCase at the boundary instead of letting it spread through the code.

```ts
// ❌ Bad
const user_name = response.user_name;
function get_user_list() {}

// ✅ Good
const userName = response.user_name; // mapping at the API boundary
function getUserList() {}
```

#### 11.5 `Async` suffix (C#)

The `Promise` return type already says the function is async.

```ts
// ❌ Bad
async function getUserAsync(id: string): Promise<User> {}

// ✅ Good
async function fetchUser(id: string): Promise<User> {}
```

#### 11.6 `Impl` suffix and `Interface` suffix (Java, PHP)

```ts
// ❌ Bad
interface UserRepositoryInterface {}
class UserRepositoryImpl implements UserRepositoryInterface {}

// ✅ Good
interface UserRepository {}
class PostgresUserRepository implements UserRepository {}
```

#### 11.7 `T` prefix for type aliases, `E` prefix for enums (Delphi, some C++ codebases)

```ts
// ❌ Bad
type TUser = { id: string };
enum EColor { Red, Green }

// ✅ Good
type User = { id: string };
const Color = { Red: 'red', Green: 'green' } as const;
```

#### 11.8 `m_` / `_` prefixes for members (C++, pre-ES2022 JavaScript)

```ts
// ❌ Bad
class Counter {
  m_count = 0;
  _step = 1;
}

// ✅ Good
class Counter {
  private count = 0;
  #step = 1;
}
```

#### 11.9 `$` prefix for variables (PHP, jQuery era)

```ts
// ❌ Bad
const $user = getUser();
const $button = document.querySelector('button');

// ✅ Good
const user = getUser();
const submitButton = document.querySelector('button');
```

#### 11.10 `self` / `that = this` (pre-ES2015 JavaScript)

Arrow functions capture `this` lexically, so aliasing isn't needed.

```ts
// ❌ Bad
const self = this;
items.forEach(function (item) {
  self.process(item);
});

// ✅ Good
items.forEach((item) => this.process(item));
```

#### 11.11 Java-style getters and setters for plain properties

Use public properties or native TypeScript accessors instead of `getX()`/`setX()` pairs that only read or write a field. Verb-based names like `getUserList()` remain correct for functions that actually compute or retrieve something.

```ts
// ❌ Bad
class User {
  private name: string;
  getName() { return this.name; }
  setName(value: string) { this.name = value; }
}

// ✅ Good
class User {
  name: string;
}
```

---

### 12. Files and Folders

#### 12.1 Use kebab-case for files and folders

kebab-case avoids case-sensitivity bugs between Windows (case-insensitive) and Linux CI (case-sensitive). Component files are the exception (see Project decisions).

```text
❌ Bad
src/DeliveryService.ts
src/deliveryService.ts
src/delivery_service.ts

✅ Good
src/delivery-service.ts
src/ui/applications/ApplicationForm.tsx
```

#### 12.2 Name the file after its main export

A reader should be able to guess the file name from the import, and vice versa.

```ts
// ❌ Bad
import { DeliveryService } from './service';
import { formatCurrency } from './helpers';

// ✅ Good
import { DeliveryService } from './delivery-service';
import { formatCurrency } from './format-currency';
```

#### 12.3 Use role suffixes consistently

If the project uses role suffixes, use them everywhere, in the same format.

```text
❌ Bad: mixed formats
user.service.ts
userRepository.ts
user-types.ts

✅ Good
application.repository.ts
application.mapper.ts
application.mapper.test.ts
```

#### 12.4 Avoid catch-all file and folder names

`utils`, `helpers`, `common`, `misc`, and `shared` tend to become dumping grounds. Group by purpose instead.

#### 12.5 Use plural names for folders of similar items and singular names for feature folders

#### 12.6 Keep `index.ts` files for re-exports only

Logic inside `index.ts` is hard to find in search results and stack traces, since every folder has a file with the same name.

---

### 13. React

#### 13.1 Use PascalCase nouns for components

React requires PascalCase to distinguish components from HTML elements, and the name should describe what is rendered.

```tsx
// ❌ Bad
function userCard() {}            // treated as an HTML tag in JSX
function RenderUser() {}          // verb, describes an action
function Component1() {}

// ✅ Good
function UserCard() {}
function OrderSummary() {}
function CheckoutButton() {}
```

#### 13.2 Name props types `ComponentNameProps`

```tsx
// ❌ Bad
type Props = {};            // ambiguous when exported or imported
type UserCardPropsType = {};

// ✅ Good
type UserCardProps = {
  user: User;
  onSelect: (userId: string) => void;
};

function UserCard({ user, onSelect }: UserCardProps) {}
```

#### 13.3 Start hooks with `use`

The `use` prefix is a requirement, not a style choice. React and `eslint-plugin-react-hooks` rely on it to enforce the rules of hooks.

#### 13.4 Name state pairs `value` / `setValue`

Boolean state keeps its `is`/`has` prefix in both names.

```tsx
// ❌ Bad
const [open, toggle] = useState(false);
const [user, updateUserState] = useState<User | null>(null);
const [modal, setModalOpen] = useState(false);

// ✅ Good
const [isOpen, setIsOpen] = useState(false);
const [user, setUser] = useState<User | null>(null);
const [selectedOrderId, setSelectedOrderId] = useState<string | null>(null);
```

#### 13.5 Name context, provider, and hook as a set

```tsx
// ✅ Good
const AuthContext = createContext<AuthContextValue | null>(null);
function AuthProvider({ children }: AuthProviderProps) {}
function useAuth() {}
```

#### 13.6 Use established prefixes and suffixes for special patterns

|Pattern|Convention|Example|
|---|---|---|
|Event handler prop|`on*`|`onSubmit`, `onUserSelect`|
|Event handler implementation|`handle*`|`handleSubmit`|
|Higher-order component|`with*`|`withAuth`, `withErrorBoundary`|
|Render prop|`render*`|`renderItem`, `renderEmptyState`|
|Ref|`*Ref`|`inputRef`, `scrollContainerRef`|

---

### 14. Tests

#### 14.1 Name test files after the file under test

Place them next to the source file and use the `.test.ts` / `.test.tsx` suffix
(`.spec.ts` for Playwright, see Project decisions).

#### 14.2 `describe` names the unit, `it` describes the behavior

A test description reads as a sentence in the plain present tense, stating expected behavior and the condition.

```ts
// ❌ Bad
describe('test', () => {
  it('works', () => {});
  it('should calculate total', () => {});
});

// ✅ Good
describe('calculateOrderTotal', () => {
  it('returns 0 for an empty cart', () => {});
  it('applies the discount before tax', () => {});
  it('throws when an item has a negative quantity', () => {});
});
```

#### 14.3 Name mocks, stubs, and spies by their role

```ts
// ❌ Bad
const repo = vi.fn();
const s = vi.spyOn(console, 'error');

// ✅ Good
const applicationRepository = new InMemoryApplicationRepository();
const mockDecide = vi.fn();
const consoleErrorSpy = vi.spyOn(console, 'error');
```

#### 14.4 Use factory functions for test data

`build*` factories with overrides keep tests short and make the relevant data stand out.

```ts
function buildApplication(overrides: Partial<Application> = {}): Application {
  return { id: 'application-1', company: 'Acme', status: ApplicationStatus.Applied, ...overrides };
}
```

#### 14.5 Name values by their meaning in the test

Use `expected*` for asserted values and descriptive names for inputs. Avoid `sut`.

---

### 15. Enforcement

Linters check form, not meaning. The rules live in `eslint.config.mjs`; the rest
stays in code review.

|Guideline|Enforced by|
|---|---|
|1.1–1.7 Intent-revealing names, no abbreviations or noise words, consistent vocabulary, no repeated context|Code review|
|2.1–2.2 camelCase / PascalCase|`naming-convention`|
|2.3 UPPER_SNAKE_CASE for constants|`naming-convention` allows it at module level only; whether a value is a true constant is code review|
|2.4 Acronyms as words|Partially by `naming-convention`|
|3.1–3.4 Nouns, plurals, `valueByKey`, units|Code review|
|3.5, 11.2 No type in the name / Hungarian notation|`naming-convention` (`custom` regex)|
|4.1 Boolean prefixes|`naming-convention` (`types: ['boolean']`) for variables and parameters; properties and boolean-returning functions in code review|
|4.2 Positive boolean names|Code review|
|5.1–5.2 Verb-first function names, consistent verbs|Code review|
|5.3, 13.6 `handle*` / `on*`|`react/jsx-handler-names`|
|5.4–5.5 Single responsibility, no boolean flags|Code review|
|7.2–7.3, 11.1, 11.6–11.7 No `I`, `T`, `E` prefixes, no `Interface` / `Impl` suffixes|`naming-convention`|
|8 Type parameter naming|`naming-convention`|
|10, 11.8 `_` only for unused parameters|`naming-convention` + `no-unused-vars`|
|11.5 No `Async` suffix|`naming-convention`|
|12.1 File and folder casing|`check-file`|
|12.2–12.6 File named after export, no catch-all files, logic-free `index.ts`|Code review|
|13.1 Component casing|`naming-convention` + `react/jsx-pascal-case`|
|13.3 `use` prefix for hooks|`react-hooks/rules-of-hooks`|
|13.4 State pairs|`react/hook-use-state`|
|14.1 Test file suffix|`vitest/consistent-test-filename`|
|14.2 Test titles|`vitest/valid-title` + `vitest/consistent-test-it`|
|14.3–14.5 Doubles, factories, value names in tests|Code review|

Boolean **properties** are not checked by the linter: props and fields fixed by
outside APIs (`disabled`, `open`, `required`, `checked`) would all be flagged.
Our own types follow 4.1 in code review.
