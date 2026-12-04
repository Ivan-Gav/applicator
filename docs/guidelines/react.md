# React Code Guidelines

## Components
1. A function that returns JSX is a component: PascalCase name, receives data
   through props, rendered as `<Component />`, never called as a function.
2. Don't store JSX in variables. If a piece of markup repeats, extract it
   into a component.
3. Default component structure, top to bottom:
   hooks → derived values → handlers → early returns for edge cases →
   one main return with JSX. On the client, move complex logic into custom hooks.
4. Early returns are fine for edge cases (no data, error, redirect);
   the main scenario goes last.
5. One component does one job. If a component needs a comment to explain
   which part does what, split it.
6. Keep JSX flat and readable: no nested ternaries; for 3+ branches use
   early returns or a small mapping object. Use `cond && <X />` only with
   booleans (not numbers — `0 && …` renders "0").
7. Every item in a list gets a stable `key` from the data (id), never the index
   if the list can change order.

## Props
8. Always destructure props in the component signature.
9. Type props with a named `type XxxProps = {…}` next to the component.
   Don't use `React.FC`.
10. Prefer a few specific props over passing a whole object "just in case".
    Pass `children` instead of many render-props when composing layout.
11. Event props are named `onSomething`; handlers inside are `handleSomething`.

## Destructuring and naming
12. If you read two or more fields from an object, destructure them instead
    of writing chains like `a.b.c` in JSX.
    Exception: for an object whose fields depend on its status/type,
    check the status first, then destructure.
13. Names say what the thing is, not how it's built: `isLoading`, `hasAccess`,
    `selectedJob` — not `flag`, `data2`, `tmp`. Booleans start with is/has/can/should.

## State
14. Keep the minimum state. Anything that can be computed from props or other
    state is computed during render, not stored.
15. State lives as low as possible — in the nearest component that needs it.
    Lift it up only when siblings must share it.
16. Several values that always change together → one object or `useReducer`.
17. URL state (filters, tabs, pagination) lives in search params, not `useState`.
18. Server data is not client state: fetch it on the server or with a data
    library; don't copy it into `useState`.

## Effects
19. `useEffect` is only for syncing with something outside React
    (subscriptions, timers, browser APIs, third-party widgets).
20. Don't use effects to compute values, react to user events, or fetch data
    that could be fetched on the server. Handle events in event handlers.
21. Every effect that subscribes must clean up.

## Server and client (Next.js App Router)
22. Components are Server Components by default. Add `"use client"` only to the
    smallest leaf that needs state, effects, or browser APIs.
23. Fetch data in Server Components (async components are fine) and pass
    plain data down as props.
    *Exception: `DashboardScreen.tsx` is a client component kept in
    `src/app/(protected)/dashboard/_utils/`, not in `src/ui/`. It builds links in
    the browser, so it needs the functions in `src/app/routes.ts`. `src/ui/` may
    not import `src/app/` (ESLint), and a Server Component cannot pass a function
    to a Client Component as a prop. Everything it renders is in `src/ui/dashboard/`.*
24. Mutations go through Server Actions. Pass ids as normal props; use hidden
    form fields only when nothing else works; avoid `.bind()` tricks. Always re-check permissions inside
    the action — never trust ids coming from the client.
25. Use `loading.tsx` / `<Suspense>` for loading states and `error.tsx` for errors
    instead of hand-rolled `isLoading` flags where possible.

## Performance
26. Rely on React Compiler for memoization. Don't add `useMemo`, `useCallback` or
    `React.memo` by default — only with a measured reason, and leave a comment why.
    *The compiler is not enabled yet; that is a separate step. Until then,
    existing memoization stays, and new code adds none without a reason.*
27. Don't optimize before measuring (React DevTools Profiler).

## TypeScript
28. No `any`. Use `unknown` and narrow it.
29. Model "one of several states" as a discriminated union
    (`{ status: "pending"; request } | { status: "unknown" }`)
    instead of many optional fields.
30. Let TypeScript infer local variables; annotate function boundaries
    (props, exported functions, return types of public helpers).

## Files and structure
31. One exported component per file; the file name matches the component.
32. Keep a component's helpers, types and styles close to it. Shared code
    moves to a shared folder only when a second place actually needs it.
33. Named exports everywhere, except where Next.js requires default
    (page, layout, etc.).

## Readability over cleverness
34. Avoid clever shortcuts (`.bind`, nested ternaries, calling async functions
    inside JSX, chained short-circuit tricks). Prefer code that reads clearly
    without knowing framework-specific tricks.
35. Comments explain *why*, not *what*. If the code needs a "what" comment,
    rename or split it instead. The comment rule in CLAUDE.md narrows this:
    a comment states a constraint, a contract or an external quirk, and
    argues no motives.
