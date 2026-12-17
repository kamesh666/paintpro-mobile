import { MemoryOutboxStore } from './outbox/memoryStore';
import { undoQueued } from './undo';

const mockStore = new MemoryOutboxStore();
jest.mock('./outbox/store', () => ({ getOutboxStore: async () => mockStore }));

const item = (id: string, status: 'pending' | 'failed' = 'pending') => ({
  id, entity: 'materials', op: 'upsert' as const, payload: { id: 'mat1' }, file: null, created_at: 0, attempts: 0, next_attempt_at: 0, last_error: null, status,
});

describe('undoQueued', () => {
  it('drops an entry that was never sent, and still queues a delete in case it is on its way', async () => {
    await mockStore.add(item('o1'));
    const sync = { discard: jest.fn(async (id: string) => { await mockStore.remove(id); }), queue: jest.fn(async () => item('o2')) };
    await undoQueued(sync as never, 'materials', 'mat1', 'o1');
    expect(sync.discard).toHaveBeenCalledWith('o1');
    expect(sync.queue).toHaveBeenCalledWith({ entity: 'materials', op: 'delete', payload: { id: 'mat1' } });
  });
  it('deletes on the server when the entry was already sent', async () => {
    const sync = { discard: jest.fn(), queue: jest.fn(async () => item('o3')) };
    await undoQueued(sync as never, 'materials', 'mat1', 'gone');
    expect(sync.discard).not.toHaveBeenCalled();
    expect(sync.queue).toHaveBeenCalledTimes(1);
  });
});
