import type { HitchNode, SortDescriptor } from '../types';

function compareValues(
  a: string | number | boolean | null | undefined,
  b: string | number | boolean | null | undefined,
  fallback: string | number = 0,
): number {
  const va = a ?? fallback;
  const vb = b ?? fallback;
  if (typeof va === 'number' && typeof vb === 'number') {
    return va - vb;
  }
  return String(va).localeCompare(String(vb));
}

export function sortNodes(nodes: HitchNode[], descriptor: SortDescriptor): HitchNode[] {
  const copy = [...nodes];
  const dir = descriptor.direction === 'desc' ? -1 : 1;

  copy.sort((a, b) => {
    let cmp = 0;
    switch (descriptor.kind) {
      case 'attribute': {
        const key = descriptor.attributeKey ?? '';
        cmp = compareValues(
          a.attributes[key],
          b.attributes[key],
          descriptor.nullFallback ?? 0,
        );
        break;
      }
      case 'degree': {
        const degA = a.sourceIds.length + a.targetIds.length;
        const degB = b.sourceIds.length + b.targetIds.length;
        cmp = degA - degB;
        break;
      }
      case 'inDegree':
        cmp = a.sourceIds.length - b.sourceIds.length;
        break;
      case 'outDegree':
        cmp = a.targetIds.length - b.targetIds.length;
        break;
      case 'id':
      default:
        cmp = a.id - b.id;
        break;
    }

    return cmp !== 0 ? cmp * dir : a.id - b.id;
  });

  return copy;
}
