import type { SimEvent } from './types';

/**
 * Min-Heap Priority Queue untuk Future Event List (FEL).
 * Urutan komparasi deterministik:
 * 1. time terkecil
 * 2. priority terkecil (SERVICE_END -> MANEUVER_COMPLETE -> ARRIVAL -> SNAPSHOT)
 * 3. seq terkecil (FIFO tie-breaker untuk event identik)
 */
export class EventMinHeap {
  private heap: SimEvent[] = [];

  get size(): number {
    return this.heap.length;
  }

  peek(): SimEvent | undefined {
    return this.heap[0];
  }

  push(event: SimEvent): void {
    this.heap.push(event);
    this.siftUp(this.heap.length - 1);
  }

  pop(): SimEvent | undefined {
    const n = this.heap.length;
    if (n === 0) return undefined;
    const top = this.heap[0];
    const last = this.heap.pop()!;
    if (n > 1) {
      this.heap[0] = last;
      this.siftDown(0);
    }
    return top;
  }

  toSortedArray(limit = 30): SimEvent[] {
    return [...this.heap]
      .sort((a, b) => EventMinHeap.compare(a, b))
      .slice(0, limit);
  }

  private static compare(a: SimEvent, b: SimEvent): number {
    if (a.time !== b.time) return a.time - b.time;
    if (a.priority !== b.priority) return a.priority - b.priority;
    return a.seq - b.seq;
  }

  private siftUp(idx: number): void {
    let i = idx;
    while (i > 0) {
      const parent = (i - 1) >> 1;
      if (EventMinHeap.compare(this.heap[i], this.heap[parent]) < 0) {
        const tmp = this.heap[i];
        this.heap[i] = this.heap[parent];
        this.heap[parent] = tmp;
        i = parent;
      } else {
        break;
      }
    }
  }

  private siftDown(idx: number): void {
    let i = idx;
    const n = this.heap.length;
    while (true) {
      const left = (i << 1) + 1;
      const right = left + 1;
      let smallest = i;

      if (left < n && EventMinHeap.compare(this.heap[left], this.heap[smallest]) < 0) {
        smallest = left;
      }
      if (right < n && EventMinHeap.compare(this.heap[right], this.heap[smallest]) < 0) {
        smallest = right;
      }
      if (smallest === i) break;

      const tmp = this.heap[i];
      this.heap[i] = this.heap[smallest];
      this.heap[smallest] = tmp;
      i = smallest;
    }
  }
}
