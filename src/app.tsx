import { A, Router } from '@solidjs/router';
import { FileRoutes } from '@solidjs/start/router';
import { Show, Suspense } from 'solid-js';
import { auth } from './lib/auth';
import './index.css';

export default function App() {
  return (
    <Router
      root={(props) => (
        <div class="min-h-screen bg-[#0b1120] text-slate-100">
          {/* 3-Zone Top Bar Contract */}
          <header class="border-b border-slate-800/90 bg-[#0b1120]">
            <div class="mx-auto flex max-w-[1360px] items-center justify-between gap-8 px-6 py-4">
              {/* Zone 1: Single-element brand wordmark */}
              <A
                href="/"
                class="font-display text-lg font-bold tracking-tight text-slate-50 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-sky-400"
              >
                Wayline
              </A>

              {/* Zone 2: Clean single-line text nav links */}
              <nav class="flex items-center gap-6 overflow-x-auto text-sm font-medium">
                <A
                  href="/"
                  end
                  activeClass="border-sky-400 text-slate-50"
                  inactiveClass="border-transparent text-slate-400 hover:text-slate-200"
                  class="border-b-2 py-1 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-sky-400"
                >
                  Route Planner
                </A>
                <A
                  href="/pareto"
                  activeClass="border-sky-400 text-slate-50"
                  inactiveClass="border-transparent text-slate-400 hover:text-slate-200"
                  class="border-b-2 py-1 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-sky-400"
                >
                  Pareto Matrix
                </A>
                <A
                  href="/telemetry"
                  activeClass="border-sky-400 text-slate-50"
                  inactiveClass="border-transparent text-slate-400 hover:text-slate-200"
                  class="border-b-2 py-1 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-sky-400"
                >
                  Telemetry
                </A>
                <A
                  href="/saved"
                  activeClass="border-sky-400 text-slate-50"
                  inactiveClass="border-transparent text-slate-400 hover:text-slate-200"
                  class="border-b-2 py-1 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-sky-400"
                >
                  Saved Trips
                </A>
              </nav>

              {/* Zone 3: Single primary auth/account action */}
              <div class="shrink-0">
                <Show
                  when={auth.user()}
                  fallback={
                    <A
                      href="/login"
                      class="inline-block rounded-md bg-sky-500 px-4 py-2 text-xs font-semibold text-slate-950 transition-colors hover:bg-sky-400 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-sky-300"
                    >
                      Sign In
                    </A>
                  }
                >
                  {(u) => (
                    <A
                      href="/login"
                      class="inline-block rounded-md border border-slate-700 bg-[#111827] px-3.5 py-2 text-xs font-medium text-slate-200 transition-colors hover:border-slate-600 whitespace-nowrap shrink-0"
                    >
                      {u().role === 'admin' ? 'Admin' : 'Account'}
                    </A>
                  )}
                </Show>
              </div>
            </div>
          </header>

          <main class="mx-auto max-w-[1360px] px-6 py-7">
            <Suspense>{props.children}</Suspense>
          </main>
        </div>
      )}
    >
      <FileRoutes />
    </Router>
  );
}
