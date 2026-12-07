// Supabase devolve no máximo 1000 linhas por consulta. Sem paginação, o resto
// é cortado em silêncio — foi assim que histórico de conversa desapareceu.

export const SUPABASE_PAGE_SIZE = 1000;

export interface PageResult<T> {
  data: T[] | null;
  error: { message: string } | null;
}

export interface Pageable {
  range: (from: number, to: number) => any;
}

/**
 * Lê uma consulta paginada até a última linha.
 * `build(from, to)` deve devolver o mesmo builder com `.range(from, to)` aplicado.
 */
export async function fetchAllRows<T>(
  build: (from: number, to: number) => Pageable,
  pageSize: number = SUPABASE_PAGE_SIZE,
): Promise<{ rows: T[]; error: { message: string } | null }> {
  const rows: T[] = [];
  let from = 0;

  // Trava de segurança: 200 páginas = 200.000 linhas.
  for (let page = 0; page < 200; page += 1) {
    const result = (await build(from, from + pageSize - 1)) as unknown as PageResult<T>;
    const error = result?.error ?? null;
    if (error) return { rows, error };

    const batch = result?.data ?? [];
    rows.push(...batch);

    if (batch.length < pageSize) return { rows, error: null };
    from += pageSize;
  }

  return { rows, error: null };
}

/** Divide uma lista em blocos, para não estourar o tamanho do `in (...)`. */
export function chunkIds<T>(ids: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < ids.length; i += size) {
    out.push(ids.slice(i, i + size));
  }
  return out;
}
