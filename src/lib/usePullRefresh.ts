import { useCallback, useState } from 'react';

/**
 * Pull-to-refresh that only shows the spinner while *you* pulled. Normal loads
 * (opening a tab, switching pages) stay quiet, so the screen never jumps down.
 */
export function usePullRefresh(load: () => unknown) {
  const [refreshing, setRefreshing] = useState(false);
  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await load();
    } finally {
      setRefreshing(false);
    }
  }, [load]);
  return { refreshing, onRefresh };
}
