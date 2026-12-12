import { beforeEach, describe, expect, it, vi } from 'vitest';
import { TypeormSearchRepository } from './typeorm.search.repository.js';

describe('TypeormSearchRepository', () => {
  let repository: TypeormSearchRepository;
  let dataSource: { query: ReturnType<typeof vi.fn> };

  beforeEach(() => {
    dataSource = {
      query: vi
        .fn()
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([{ total: 0 }]),
    };
    repository = new TypeormSearchRepository(dataSource as never);
  });

  function queries(): [string, unknown[]][] {
    return dataSource.query.mock.calls as [string, unknown[]][];
  }

  it('applies no visibility restriction when readablePageIds is null', async () => {
    await repository.search('wiki', 1, 10, null);

    for (const [sql] of queries()) {
      expect(sql).not.toContain('p.visibility');
      expect(sql).not.toContain('is_published');
    }
  });

  it('restricts to public pages only when no page is readable', async () => {
    await repository.search('wiki', 1, 10, []);

    for (const [sql] of queries()) {
      expect(sql).toContain("AND p.visibility = 'public'");
      expect(sql).not.toContain('is_published');
      expect(sql).not.toContain('p.id IN');
    }
  });

  it('combines the public clause with the readable page ids', async () => {
    await repository.search('wiki', 1, 10, ['p1', 'p2']);

    for (const [sql, values] of queries()) {
      expect(sql).toContain("(p.visibility = 'public' OR p.id IN (?, ?))");
      expect(sql).not.toContain('is_published');
      expect(values).toEqual(expect.arrayContaining(['p1', 'p2']));
    }
  });
});
