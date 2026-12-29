import { useEffect, useRef } from 'react';
import { Platform } from 'react-native';
import type { Href } from 'expo-router';
import { firstSearchParam, parseReturnToParam, withReturnTo } from './navigationReturn';
import { isSearchPath } from './homeSubtabs';

export type SearchTabParam = 'all' | 'groups' | 'events' | 'polls' | 'posts';

export function parseSearchTabParam(value: string | undefined): SearchTabParam {
  if (value === 'groups' || value === 'events' || value === 'polls' || value === 'posts') return value;
  return 'all';
}

export function searchHref(query: string, tab: SearchTabParam = 'all'): Href {
  const params = new URLSearchParams();
  const q = query.trim();
  if (q) params.set('q', q);
  if (tab !== 'all') params.set('tab', tab);
  const qs = params.toString();
  return (qs ? `/(tabs)/search?${qs}` : '/(tabs)/search') as Href;
}

export function searchReturnHref(returnTo: string | string[] | undefined): string | undefined {
  const href = parseReturnToParam(firstSearchParam(returnTo));
  if (!href) return undefined;
  const path = href.split('?')[0] ?? href;
  return isSearchPath(path) ? href : undefined;
}

export function withSearchReturn(basePath: string, query: string, tab: SearchTabParam): Href {
  return withReturnTo(basePath, String(searchHref(query, tab)));
}

type SearchSession = { query: string; tab: SearchTabParam; returning: boolean };

let searchSession: SearchSession = { query: '', tab: 'all', returning: false };

export function saveSearchSession(query: string, tab: SearchTabParam) {
  searchSession = { query, tab, returning: searchSession.returning };
}

export function markSearchReturning() {
  searchSession = { ...searchSession, returning: true };
}

export function consumeSearchReturning(): boolean {
  const returning = searchSession.returning;
  searchSession = { ...searchSession, returning: false };
  return returning;
}

export function readSearchSession(): SearchSession {
  return searchSession;
}

function browserPathFromHref(href: string): string {
  return href.replace(/^\/\(tabs\)/, '') || href;
}

/** Keep a search URL under the result page so browser back restores the same results. */
export function useSearchReturnHistory(searchBackHref: string | undefined, enabled = true) {
  const appliedRef = useRef(false);
  useEffect(() => {
    if (!enabled || !searchBackHref) {
      appliedRef.current = false;
      return;
    }
    if (appliedRef.current) return;
    if (Platform.OS !== 'web' || typeof window === 'undefined') return;
    appliedRef.current = true;
    const resultUrl = `${window.location.pathname}${window.location.search}`;
    window.history.pushState({ moijiaSearchReturn: true }, '', browserPathFromHref(searchBackHref));
    window.history.pushState(window.history.state, '', resultUrl);
  }, [enabled, searchBackHref]);
}
