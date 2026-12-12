import type { DatasetSchema, HitchGraph, HitchNode } from '../types';
import { buildGraphFromRelations, type RawRow } from './edgeListParser';

export const CAT_TYPE_COLORS = {
  Natural: '#0f766e',
  Crossbreed: '#b91c1c',
  Mutation: '#7c3aed',
  Hybrid: '#d97706',
} as const;

type BreedType = keyof typeof CAT_TYPE_COLORS;
type CoatLength = 'Short' | 'Semi-long' | 'Long' | 'Rex' | 'Hairless';

interface BreedMeta {
  country: string;
  lat: number;
  lon: number;
  type: BreedType;
  coat: CoatLength;
}

const BREEDS: Record<string, BreedMeta> = {
  // Foundation / Natural breeds
  'Siamese': { country: 'Thailand', lat: 13.75, lon: 100.5, type: 'Natural', coat: 'Short' },
  'Burmese': { country: 'Myanmar', lat: 19.76, lon: 96.07, type: 'Natural', coat: 'Short' },
  'Korat': { country: 'Thailand', lat: 14.97, lon: 102.1, type: 'Natural', coat: 'Short' },
  'Persian': { country: 'Iran', lat: 35.69, lon: 51.39, type: 'Natural', coat: 'Long' },
  'Turkish Angora': { country: 'Turkey', lat: 39.93, lon: 32.86, type: 'Natural', coat: 'Semi-long' },
  'Abyssinian': { country: 'Ethiopia', lat: 9.03, lon: 38.74, type: 'Natural', coat: 'Short' },
  'Egyptian Mau': { country: 'Egypt', lat: 30.04, lon: 31.24, type: 'Natural', coat: 'Short' },
  'British Shorthair': { country: 'United Kingdom', lat: 51.51, lon: -0.13, type: 'Natural', coat: 'Short' },
  'American Shorthair': { country: 'United States', lat: 40.71, lon: -74.01, type: 'Natural', coat: 'Short' },
  'Maine Coon': { country: 'United States', lat: 44.31, lon: -69.78, type: 'Natural', coat: 'Long' },
  'Russian Blue': { country: 'Russia', lat: 64.54, lon: 40.54, type: 'Natural', coat: 'Short' },
  'Siberian': { country: 'Russia', lat: 55.75, lon: 37.62, type: 'Natural', coat: 'Long' },
  'Norwegian Forest Cat': { country: 'Norway', lat: 59.91, lon: 10.75, type: 'Natural', coat: 'Long' },
  'Chartreux': { country: 'France', lat: 45.35, lon: 5.73, type: 'Natural', coat: 'Short' },
  'Japanese Bobtail': { country: 'Japan', lat: 35.68, lon: 139.77, type: 'Natural', coat: 'Short' },
  'Aegean': { country: 'Greece', lat: 37.98, lon: 23.73, type: 'Natural', coat: 'Semi-long' },

  // Mutation breeds
  'Manx': { country: 'Isle of Man', lat: 54.23, lon: -4.55, type: 'Mutation', coat: 'Short' },
  'Cymric': { country: 'Canada', lat: 45.42, lon: -75.7, type: 'Mutation', coat: 'Long' },
  'Scottish Fold': { country: 'Scotland', lat: 56.49, lon: -4.2, type: 'Mutation', coat: 'Short' },
  'Cornish Rex': { country: 'United Kingdom', lat: 50.26, lon: -5.05, type: 'Mutation', coat: 'Rex' },
  'Devon Rex': { country: 'United Kingdom', lat: 50.48, lon: -3.78, type: 'Mutation', coat: 'Rex' },
  'German Rex': { country: 'Germany', lat: 52.52, lon: 13.4, type: 'Mutation', coat: 'Rex' },
  'Sphynx': { country: 'Canada', lat: 43.65, lon: -79.38, type: 'Mutation', coat: 'Hairless' },
  'Donskoy': { country: 'Russia', lat: 47.23, lon: 39.7, type: 'Mutation', coat: 'Hairless' },
  'Munchkin': { country: 'United States', lat: 30.98, lon: -91.96, type: 'Mutation', coat: 'Short' },
  'American Curl': { country: 'United States', lat: 33.87, lon: -118.1, type: 'Mutation', coat: 'Semi-long' },
  'American Wirehair': { country: 'United States', lat: 43.05, lon: -76.15, type: 'Mutation', coat: 'Rex' },
  'LaPerm': { country: 'United States', lat: 45.59, lon: -121.18, type: 'Mutation', coat: 'Rex' },
  'Selkirk Rex': { country: 'United States', lat: 47.5, lon: -109.45, type: 'Mutation', coat: 'Rex' },
  'Balinese': { country: 'United States', lat: 34.05, lon: -118.24, type: 'Mutation', coat: 'Long' },
  'Somali': { country: 'United States', lat: 40.27, lon: -74.76, type: 'Mutation', coat: 'Semi-long' },

  // Crossbreeds
  'Himalayan': { country: 'United Kingdom', lat: 52.48, lon: -1.89, type: 'Crossbreed', coat: 'Long' },
  'Exotic Shorthair': { country: 'United States', lat: 41.88, lon: -87.63, type: 'Crossbreed', coat: 'Short' },
  'British Longhair': { country: 'United Kingdom', lat: 53.48, lon: -2.24, type: 'Crossbreed', coat: 'Long' },
  'Birman': { country: 'France', lat: 48.86, lon: 2.35, type: 'Crossbreed', coat: 'Semi-long' },
  'Ragdoll': { country: 'United States', lat: 33.98, lon: -117.38, type: 'Crossbreed', coat: 'Semi-long' },
  'Ragamuffin': { country: 'United States', lat: 32.72, lon: -117.16, type: 'Crossbreed', coat: 'Long' },
  'Tonkinese': { country: 'Canada', lat: 49.28, lon: -123.12, type: 'Crossbreed', coat: 'Short' },
  'Bombay': { country: 'United States', lat: 38.25, lon: -85.76, type: 'Crossbreed', coat: 'Short' },
  'Burmilla': { country: 'United Kingdom', lat: 51.75, lon: -1.26, type: 'Crossbreed', coat: 'Short' },
  'Asian': { country: 'United Kingdom', lat: 51.38, lon: -2.36, type: 'Crossbreed', coat: 'Short' },
  'Asian Semi-longhair': { country: 'United Kingdom', lat: 52.2, lon: 0.12, type: 'Crossbreed', coat: 'Semi-long' },
  'Ocicat': { country: 'United States', lat: 42.33, lon: -83.05, type: 'Crossbreed', coat: 'Short' },
  'Snowshoe': { country: 'United States', lat: 39.95, lon: -75.17, type: 'Crossbreed', coat: 'Short' },
  'Havana Brown': { country: 'United Kingdom', lat: 51.45, lon: -2.59, type: 'Crossbreed', coat: 'Short' },
  'Colorpoint Shorthair': { country: 'United Kingdom', lat: 53.8, lon: -1.55, type: 'Crossbreed', coat: 'Short' },
  'Oriental Shorthair': { country: 'United Kingdom', lat: 51.9, lon: -0.2, type: 'Crossbreed', coat: 'Short' },
  'Oriental Longhair': { country: 'United States', lat: 38.9, lon: -77.04, type: 'Crossbreed', coat: 'Semi-long' },
  'Javanese': { country: 'United States', lat: 37.77, lon: -122.42, type: 'Crossbreed', coat: 'Long' },
  'Australian Mist': { country: 'Australia', lat: -33.87, lon: 151.21, type: 'Crossbreed', coat: 'Short' },
  'California Spangled': { country: 'United States', lat: 34.42, lon: -119.7, type: 'Crossbreed', coat: 'Short' },
  'Foldex': { country: 'Canada', lat: 45.5, lon: -73.57, type: 'Crossbreed', coat: 'Short' },
  'Peterbald': { country: 'Russia', lat: 59.93, lon: 30.36, type: 'Crossbreed', coat: 'Hairless' },
  'Nebelung': { country: 'United States', lat: 39.74, lon: -104.99, type: 'Crossbreed', coat: 'Semi-long' },
  'Neva Masquerade': { country: 'Russia', lat: 59.89, lon: 30.26, type: 'Crossbreed', coat: 'Long' },
  'Bambino': { country: 'United States', lat: 35.15, lon: -90.05, type: 'Crossbreed', coat: 'Hairless' },
  'Minuet': { country: 'United States', lat: 36.16, lon: -86.78, type: 'Crossbreed', coat: 'Long' },
  'Dwelf': { country: 'United States', lat: 29.76, lon: -95.37, type: 'Crossbreed', coat: 'Hairless' },
  'Toyger': { country: 'United States', lat: 34.15, lon: -118.45, type: 'Crossbreed', coat: 'Short' },
  'Serengeti': { country: 'United States', lat: 36.75, lon: -119.77, type: 'Crossbreed', coat: 'Short' },

  // Hybrids
  'Bengal': { country: 'United States', lat: 33.45, lon: -117.6, type: 'Hybrid', coat: 'Short' },
  'Chausie': { country: 'United States', lat: 32.22, lon: -110.97, type: 'Hybrid', coat: 'Short' },
  'Savannah': { country: 'United States', lat: 41.26, lon: -95.93, type: 'Hybrid', coat: 'Short' },
};

// Directed lineage edges: [foundation/parent breed, derived breed]
const LINEAGE_EDGES: Array<[string, string]> = [
  ['Siamese', 'Balinese'],
  ['Siamese', 'Tonkinese'],
  ['Burmese', 'Tonkinese'],
  ['Siamese', 'Himalayan'],
  ['Persian', 'Himalayan'],
  ['Siamese', 'Birman'],
  ['Persian', 'Birman'],
  ['Siamese', 'Snowshoe'],
  ['American Shorthair', 'Snowshoe'],
  ['Siamese', 'Ocicat'],
  ['Abyssinian', 'Ocicat'],
  ['American Shorthair', 'Ocicat'],
  ['Siamese', 'Havana Brown'],
  ['British Shorthair', 'Havana Brown'],
  ['Siamese', 'Colorpoint Shorthair'],
  ['Abyssinian', 'Colorpoint Shorthair'],
  ['Siamese', 'Oriental Shorthair'],
  ['Abyssinian', 'Oriental Shorthair'],
  ['Oriental Shorthair', 'Oriental Longhair'],
  ['Balinese', 'Javanese'],
  ['Colorpoint Shorthair', 'Javanese'],
  ['Siamese', 'Peterbald'],
  ['Donskoy', 'Peterbald'],
  ['Siberian', 'Neva Masquerade'],
  ['Siamese', 'Neva Masquerade'],

  ['Persian', 'Exotic Shorthair'],
  ['American Shorthair', 'Exotic Shorthair'],
  ['British Shorthair', 'British Longhair'],
  ['Persian', 'British Longhair'],
  ['Burmese', 'Burmilla'],
  ['Persian', 'Burmilla'],
  ['Burmese', 'Asian'],
  ['Persian', 'Asian'],
  ['Burmilla', 'Asian Semi-longhair'],
  ['Asian', 'Asian Semi-longhair'],
  ['Birman', 'Ragdoll'],
  ['Persian', 'Ragdoll'],
  ['Ragdoll', 'Ragamuffin'],
  ['Persian', 'Ragamuffin'],
  ['American Shorthair', 'Bombay'],
  ['Burmese', 'Bombay'],

  ['Abyssinian', 'Somali'],
  ['Abyssinian', 'Australian Mist'],
  ['Burmese', 'Australian Mist'],
  ['Abyssinian', 'California Spangled'],
  ['American Shorthair', 'California Spangled'],
  ['British Shorthair', 'California Spangled'],

  ['Abyssinian', 'Bengal'],
  ['Egyptian Mau', 'Bengal'],
  ['Abyssinian', 'Chausie'],
  ['Bengal', 'Savannah'],
  ['Egyptian Mau', 'Savannah'],
  ['Bengal', 'Serengeti'],
  ['Oriental Shorthair', 'Serengeti'],
  ['Bengal', 'Toyger'],
  ['American Shorthair', 'Toyger'],

  ['Manx', 'Cymric'],
  ['Russian Blue', 'Nebelung'],
  ['Exotic Shorthair', 'Foldex'],
  ['Scottish Fold', 'Foldex'],
  ['Munchkin', 'Bambino'],
  ['Sphynx', 'Bambino'],
  ['Munchkin', 'Minuet'],
  ['Persian', 'Minuet'],
  ['Munchkin', 'Dwelf'],
  ['American Curl', 'Dwelf'],
  ['Sphynx', 'Dwelf'],
  ['Persian', 'Selkirk Rex'],
  ['British Shorthair', 'Selkirk Rex'],
  ['American Shorthair', 'American Wirehair'],
];

export const CAT_BREEDS_SCHEMA: DatasetSchema = {
  id: 'cat-breeds',
  title: 'Cat Breeds & Lineages',
  itemNoun: 'breeds',
  relationNoun: 'lineages',
  sourceRelationLabel: 'Derived from',
  targetRelationLabel: 'Used to develop',
  defaultSortId: 'type',
  sortKeys: [
    {
      id: 'type',
      label: '1 · Origin',
      kind: 'attribute',
      attributeKey: 'type',
      direction: 'asc',
      nullFallback: '',
    },
    { id: 'degree', label: '2 · Connections', kind: 'degree', direction: 'desc' },
    {
      id: 'name',
      label: '3 · Breed',
      kind: 'attribute',
      attributeKey: 'name',
      direction: 'asc',
      nullFallback: '',
    },
    {
      id: 'coat',
      label: '4 · Coat',
      kind: 'attribute',
      attributeKey: 'coat',
      direction: 'asc',
      nullFallback: '',
    },
  ],
  plot: {
    xLabel: 'Breed Order',
    yLabel: 'Lineage Connections',
  },
  geo: {
    latKey: 'lat',
    lonKey: 'lon',
  },
  highlightLabel: 'Natural',
  otherLabel: 'Derived',
  formatNodeLabel: (node: HitchNode) => node.label,
  formatNodeMeta: (node: HitchNode) => {
    const type = node.attributes.type ?? 'Breed';
    const country = node.attributes.country ?? 'Unknown';
    const coat = node.attributes.coat ?? '';
    return `${type} · ${country} · ${coat} coat`;
  },
};

export function loadCatBreedsGraph(maxRows?: number): HitchGraph {
  const limit = maxRows ?? LINEAGE_EDGES.length;
  const rows: RawRow[] = [];

  for (let i = 0; i < Math.min(limit, LINEAGE_EDGES.length); i++) {
    const [parent, child] = LINEAGE_EDGES[i];
    const pMeta = BREEDS[parent];
    const cMeta = BREEDS[child];
    if (!pMeta || !cMeta) continue;

    rows.push({
      sourceKey: parent,
      targetKey: child,
      sourceAttributes: {
        name: parent,
        type: pMeta.type,
        country: pMeta.country,
        coat: pMeta.coat,
        lat: pMeta.lat,
        lon: pMeta.lon,
      },
      targetAttributes: {
        name: child,
        type: cMeta.type,
        country: cMeta.country,
        coat: cMeta.coat,
        lat: cMeta.lat,
        lon: cMeta.lon,
      },
      sourceHighlight: pMeta.type === 'Natural',
      targetHighlight: cMeta.type === 'Natural',
      sourceColor: CAT_TYPE_COLORS[pMeta.type],
      targetColor: CAT_TYPE_COLORS[cMeta.type],
      edgeColor: CAT_TYPE_COLORS[cMeta.type],
    });
  }

  return buildGraphFromRelations(rows, CAT_BREEDS_SCHEMA);
}
