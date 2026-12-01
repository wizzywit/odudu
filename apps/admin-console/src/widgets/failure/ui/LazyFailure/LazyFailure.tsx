import type { ErrorComponentProps } from '@tanstack/react-router';
import { lazy, Suspense } from 'react';

// The failure screens are their own chunk: a console that never fails never
// fetches them. A chunk that cannot load throws from inside the screen, which
// the boundary around it catches in turn, down to the minimal page.
const Route = lazy(() =>
  import('#/widgets/failure/ui/RouteFailure').then((m) => ({ default: m.RouteFailure })),
);
const Shell = lazy(() =>
  import('#/widgets/failure/ui/ShellFailure').then((m) => ({ default: m.ShellFailure })),
);
const Root = lazy(() =>
  import('#/widgets/failure/ui/RootFailure').then((m) => ({ default: m.RootFailure })),
);

export function LazyRouteFailure(props: ErrorComponentProps) {
  return (
    <Suspense fallback={null}>
      <Route {...props} />
    </Suspense>
  );
}

export function LazyShellFailure(props: ErrorComponentProps) {
  return (
    <Suspense fallback={null}>
      <Shell {...props} />
    </Suspense>
  );
}

export function LazyRootFailure(props: { error: unknown; route: string }) {
  return (
    <Suspense fallback={null}>
      <Root {...props} />
    </Suspense>
  );
}
