import { useState, useEffect, useRef, useMemo } from "react";

/**
 * Hook paginé générique pour les pages admin.
 *
 * @param {string}   url         - Endpoint API (ex. "/api/admin/products")
 * @param {object}   queryParams - Filtres/tri déjà debounced passés par le caller
 * @param {object}   [options]
 * @param {string}   [options.itemsKey="items"]  - Clé du tableau dans la réponse JSON
 * @param {number}   [options.perPage]            - Ajoute limit= dans les params
 * @param {function} [options.onData]             - Callback appelé avec le JSON brut (ex. pour extraire stats)
 *
 * @returns {{ items, setItems, pagination, loading, error, page, setPage }}
 *   pagination : { total, totalPages }  (normalisé depuis pages ou totalPages)
 */
export function usePaginatedFetch(url, queryParams, { itemsKey = "items", perPage, onData } = {}) {
  const [items, setItems]           = useState([]);
  const [pagination, setPagination] = useState({ total: 0, totalPages: 1 });
  const [completed, setCompleted]   = useState(null);
  const [error, setError]           = useState(null);
  const [page, setPage]             = useState(1);

  const paramsKey = JSON.stringify(queryParams);

  // onData est souvent une fonction inline : on garde la dernière version sans relancer le fetch
  const onDataRef = useRef(onData);
  useEffect(() => { onDataRef.current = onData; });

  const [previousParams, setPreviousParams] = useState(paramsKey);
  if (previousParams !== paramsKey) {
    setPreviousParams(paramsKey);
    setPage(1);
  }

  const request = useMemo(() => {
    const params = new URLSearchParams();
    Object.entries({ ...JSON.parse(paramsKey ?? "{}"), page }).forEach(([key, value]) => {
      if (value !== undefined && value !== null && value !== "") params.set(key, String(value));
    });
    if (perPage) params.set("limit", String(perPage));
    return { url: `${url}?${params}`, itemsKey };
  }, [url, paramsKey, page, perPage, itemsKey]);

  useEffect(() => {
    const controller = new AbortController();

    (async () => {
      try {
        const res = await fetch(request.url, { signal: controller.signal });
        const data = await res.json();
        if (controller.signal.aborted) return;
        if (!res.ok) throw new Error(data.message || "Erreur réseau");
        setError(null);
        setItems(data[request.itemsKey] ?? []);

        const pg = data.pagination || {};
        setPagination({
          total:      pg.total      ?? 0,
          totalPages: pg.totalPages ?? pg.pages ?? 1,
        });

        if (onDataRef.current) onDataRef.current(data);
      } catch (err) {
        if (!controller.signal.aborted) setError(err.message || "Erreur réseau");
      } finally {
        if (!controller.signal.aborted) setCompleted(request);
      }
    })();

    return () => controller.abort();
  }, [request]);

  const loading = completed !== request;
  return { items, setItems, pagination, loading, error: loading ? null : error, page, setPage };
}
