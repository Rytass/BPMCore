'use client';

import { createContext } from 'react';
import type { RouterAdapter } from './router-adapter';

/**
 * Not part of the package's exports. Read it directly only where navigation is
 * an extra: a view that rendered without a `<RouterAdapterProvider>` before
 * must keep doing so, which `useRouterAdapter()` would not allow.
 */
export const RouterAdapterContext = createContext<RouterAdapter | null>(null);
