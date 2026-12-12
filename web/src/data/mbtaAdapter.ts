import type { DatasetSchema, HitchGraph, HitchNode } from '../types';
import { buildGraphFromRelations, type RawRow } from './edgeListParser';

export const MBTA_COLORS = {
  Red: '#DA291C',
  Orange: '#ED8B00',
  Blue: '#003DA5',
  Green: '#00843D',
  Silver: '#7C878E',
} as const;

type LineName = keyof typeof MBTA_COLORS;

const LINE_CHAINS: Array<{ line: LineName; stations: string[] }> = [
  // Red Line Trunk + Ashmont + Mattapan
  {
    line: 'Red',
    stations: [
      'Alewife', 'Davis', 'Porter', 'Harvard', 'Central', 'Kendall/MIT', 'Charles/MGH',
      'Park Street', 'Downtown Crossing', 'South Station', 'Broadway', 'Andrew', 'JFK/UMass',
      'Savin Hill', 'Fields Corner', 'Shawmut', 'Ashmont',
      'Cedar Grove', 'Butler', 'Milton', 'Central Ave', 'Valley Rd', 'Capen St', 'Mattapan',
    ],
  },
  // Red Line Braintree Branch
  {
    line: 'Red',
    stations: [
      'JFK/UMass', 'North Quincy', 'Wollaston', 'Quincy Center', 'Quincy Adams', 'Braintree',
    ],
  },
  // Orange Line
  {
    line: 'Orange',
    stations: [
      'Oak Grove', 'Malden Center', 'Wellington', 'Assembly', 'Sullivan Square',
      'Community College', 'North Station', 'Haymarket', 'State', 'Downtown Crossing',
      'Chinatown', 'Tufts Medical Center', 'Back Bay', 'Massachusetts Ave', 'Ruggles',
      'Roxbury Crossing', 'Jackson Square', 'Stony Brook', 'Green Street', 'Forest Hills',
    ],
  },
  // Blue Line
  {
    line: 'Blue',
    stations: [
      'Wonderland', 'Revere Beach', 'Beachmont', 'Suffolk Downs', 'Orient Heights',
      'Wood Island', 'Airport', 'Maverick', 'Aquarium', 'State', 'Government Center', 'Bowdoin',
    ],
  },
  // Green Line Trunk + Medford/Tufts
  {
    line: 'Green',
    stations: [
      'Medford/Tufts', 'Ball Square', 'Magoun Square', 'Gilman Square', 'East Somerville',
      'Lechmere', 'Science Park/West End', 'North Station', 'Haymarket', 'Government Center',
      'Park Street', 'Boylston', 'Arlington', 'Copley', 'Hynes Convention Center', 'Kenmore',
    ],
  },
  // Green Line Union Square Branch
  {
    line: 'Green',
    stations: ['Union Square', 'Lechmere'],
  },
  // Green Line E Branch
  {
    line: 'Green',
    stations: [
      'Copley', 'Prudential', 'Symphony', 'Northeastern', 'Museum of Fine Arts',
      'Longwood Medical Area', 'Brigham Circle', 'Fenwood Rd', 'Mission Park',
      'Riverway', 'Back of the Hill', 'Heath Street',
    ],
  },
  // Green Line B Branch
  {
    line: 'Green',
    stations: [
      'Kenmore', 'Blandford St', 'Boston Univ. East', 'Boston Univ. Central', 'Amory St',
      'Babcock St', "Packard's Corner", 'Harvard Ave', 'Griggs St', 'Allston St',
      'Warren St', 'Washington St', 'Sutherland Rd', 'Chiswick Rd', 'Chestnut Hill Ave',
      'South St', 'Boston College',
    ],
  },
  // Green Line C Branch
  {
    line: 'Green',
    stations: [
      'Kenmore', "St. Mary's St", 'Hawes St', 'Kent St', 'St. Paul St', 'Coolidge Corner',
      'Summit Ave', 'Brandon Hall', 'Fairbanks St', 'Washington Sq', 'Tappan St',
      'Dean Rd', 'Englewood Ave', 'Cleveland Circle',
    ],
  },
  // Green Line D Branch
  {
    line: 'Green',
    stations: [
      'Kenmore', 'Fenway', 'Longwood', 'Brookline Village', 'Brookline Hills',
      'Beaconsfield', 'Reservoir', 'Chestnut Hill', 'Newton Centre', 'Newton Highlands',
      'Eliot', 'Waban', 'Woodland', 'Riverside',
    ],
  },
  // Silver Line SL1 (Waterfront + Airport)
  {
    line: 'Silver',
    stations: ['South Station', 'Courthouse', 'World Trade Center', 'Silver Line Way', 'Airport'],
  },
];

// Official MBTA v3 API coordinates [latitude, longitude] for all 128 rapid transit stations
const STATION_COORDS: Record<string, [number, number]> = {
  'Alewife': [42.39583, -71.141287],
  'Davis': [42.39674, -71.121815],
  'Porter': [42.3884, -71.119149],
  'Harvard': [42.373362, -71.118956],
  'Central': [42.365486, -71.103802],
  'Kendall/MIT': [42.3624908, -71.0861765],
  'Charles/MGH': [42.361166, -71.070628],
  'Park Street': [42.3563946, -71.0624242],
  'Downtown Crossing': [42.355518, -71.060225],
  'South Station': [42.352271, -71.055242],
  'Broadway': [42.342622, -71.056967],
  'Andrew': [42.330154, -71.057655],
  'JFK/UMass': [42.320685, -71.052391],
  'Savin Hill': [42.31129, -71.053331],
  'Fields Corner': [42.300093, -71.061667],
  'Shawmut': [42.2931258, -71.065738],
  'Ashmont': [42.28452, -71.063777],
  'Cedar Grove': [42.279629, -71.060394],
  'Butler': [42.272429, -71.062519],
  'Milton': [42.270349, -71.067266],
  'Central Ave': [42.270027, -71.073444],
  'Valley Rd': [42.268347, -71.081343],
  'Capen St': [42.267563, -71.087338],
  'Mattapan': [42.26762, -71.092486],
  'North Quincy': [42.275275, -71.029583],
  'Wollaston': [42.2665139, -71.0203369],
  'Quincy Center': [42.251809, -71.005409],
  'Quincy Adams': [42.233391, -71.007153],
  'Braintree': [42.2078543, -71.0011385],
  'Oak Grove': [42.43668, -71.071097],
  'Malden Center': [42.426632, -71.07411],
  'Wellington': [42.40237, -71.077082],
  'Assembly': [42.392811, -71.077257],
  'Sullivan Square': [42.383975, -71.076994],
  'Community College': [42.373622, -71.069533],
  'North Station': [42.365577, -71.06129],
  'Haymarket': [42.363021, -71.05829],
  'State': [42.358978, -71.057598],
  'Chinatown': [42.352547, -71.062752],
  'Tufts Medical Center': [42.349662, -71.063917],
  'Back Bay': [42.34735, -71.075727],
  'Massachusetts Ave': [42.341512, -71.083423],
  'Ruggles': [42.336377, -71.088961],
  'Roxbury Crossing': [42.331397, -71.095451],
  'Jackson Square': [42.323097, -71.099834],
  'Stony Brook': [42.317062, -71.104248],
  'Green Street': [42.310525, -71.107414],
  'Forest Hills': [42.300713, -71.113943],
  'Wonderland': [42.41342, -70.991648],
  'Revere Beach': [42.4078425, -70.9925332],
  'Beachmont': [42.3975423, -70.9923194],
  'Suffolk Downs': [42.3905007, -70.9971226],
  'Orient Heights': [42.386867, -71.004736],
  'Wood Island': [42.3796403, -71.0228654],
  'Airport': [42.374262, -71.030395],
  'Maverick': [42.3691186, -71.0395296],
  'Aquarium': [42.359784, -71.051652],
  'Government Center': [42.359705, -71.059215],
  'Bowdoin': [42.361365, -71.062037],
  'Medford/Tufts': [42.407975, -71.117044],
  'Ball Square': [42.399889, -71.111003],
  'Magoun Square': [42.393682, -71.1063879],
  'Gilman Square': [42.387928, -71.096766],
  'East Somerville': [42.379467, -71.086625],
  'Lechmere': [42.371572, -71.076584],
  'Science Park/West End': [42.366664, -71.067666],
  'Boylston': [42.35302, -71.06459],
  'Arlington': [42.351902, -71.070893],
  'Copley': [42.349974, -71.077447],
  'Hynes Convention Center': [42.347888, -71.087903],
  'Kenmore': [42.348949, -71.095169],
  'Union Square': [42.377359, -71.094761],
  'Prudential': [42.34557, -71.081696],
  'Symphony': [42.342687, -71.085056],
  'Northeastern': [42.340401, -71.088806],
  'Museum of Fine Arts': [42.337711, -71.095512],
  'Longwood Medical Area': [42.33596, -71.100052],
  'Brigham Circle': [42.334229, -71.104609],
  'Fenwood Rd': [42.333706, -71.105728],
  'Mission Park': [42.333195, -71.109756],
  'Riverway': [42.331684, -71.111931],
  'Back of the Hill': [42.330139, -71.111313],
  'Heath Street': [42.328316, -71.110252],
  'Blandford St': [42.349293, -71.100258],
  'Boston Univ. East': [42.349735, -71.103889],
  'Boston Univ. Central': [42.350082, -71.106865],
  'Amory St': [42.350992, -71.114748],
  'Babcock St': [42.351616, -71.119924],
  "Packard's Corner": [42.351967, -71.125031],
  'Harvard Ave': [42.350243, -71.131355],
  'Griggs St': [42.348545, -71.134949],
  'Allston St': [42.348701, -71.137955],
  'Warren St': [42.348343, -71.140457],
  'Washington St': [42.343864, -71.142853],
  'Sutherland Rd': [42.341614, -71.146202],
  'Chiswick Rd': [42.340805, -71.150711],
  'Chestnut Hill Ave': [42.338169, -71.15316],
  'South St': [42.3396, -71.157661],
  'Boston College': [42.340081, -71.166769],
  "St. Mary's St": [42.345974, -71.107353],
  'Hawes St': [42.344906, -71.111145],
  'Kent St': [42.344074, -71.114197],
  'St. Paul St': [42.343254, -71.116954],
  'Coolidge Corner': [42.342116, -71.121263],
  'Summit Ave': [42.34111, -71.12561],
  'Brandon Hall': [42.340013, -71.128701],
  'Fairbanks St': [42.339725, -71.131079],
  'Washington Sq': [42.339394, -71.13533],
  'Tappan St': [42.338459, -71.138702],
  'Dean Rd': [42.337656, -71.142156],
  'Englewood Ave': [42.337104, -71.144852],
  'Cleveland Circle': [42.336142, -71.149326],
  'Fenway': [42.345403, -71.104213],
  'Longwood': [42.341702, -71.109956],
  'Brookline Village': [42.332608, -71.116857],
  'Brookline Hills': [42.331316, -71.126683],
  'Beaconsfield': [42.335765, -71.140455],
  'Reservoir': [42.335088, -71.148758],
  'Chestnut Hill': [42.326753, -71.164699],
  'Newton Centre': [42.329443, -71.192414],
  'Newton Highlands': [42.322381, -71.205509],
  'Eliot': [42.319045, -71.216684],
  'Waban': [42.325845, -71.230609],
  'Woodland': [42.332902, -71.243362],
  'Riverside': [42.337352, -71.252685],
  'Courthouse': [42.35245, -71.04685],
  'World Trade Center': [42.34863, -71.04246],
  'Silver Line Way': [42.347154, -71.038385],
};

export const MBTA_SCHEMA: DatasetSchema = {
  id: 'mbta',
  title: 'MBTA Rapid Transit',
  itemNoun: 'stations',
  relationNoun: 'segments',
  sourceRelationLabel: 'Previous / Inbound',
  targetRelationLabel: 'Next / Outbound',
  defaultSortId: 'line',
  sortKeys: [
    {
      id: 'line',
      label: '1 · Line',
      kind: 'attribute',
      attributeKey: 'line',
      direction: 'asc',
      nullFallback: '',
    },
    { id: 'degree', label: '2 · Transfers', kind: 'degree', direction: 'desc' },
    {
      id: 'name',
      label: '3 · Station',
      kind: 'attribute',
      attributeKey: 'name',
      direction: 'asc',
      nullFallback: '',
    },
    { id: 'id', label: '4 · Order', kind: 'id', direction: 'asc' },
  ],
  plot: {
    xLabel: 'Station Order',
    yLabel: 'Connections',
  },
  geo: {
    latKey: 'lat',
    lonKey: 'lon',
  },
  highlightLabel: 'Transfers',
  otherLabel: 'Single-line',
  formatNodeLabel: (node: HitchNode) => node.label,
  formatNodeMeta: (node: HitchNode) => {
    const line = node.attributes.lines ?? node.attributes.line ?? 'MBTA';
    const links = node.sourceIds.length + node.targetIds.length;
    return `${line} · ${links} connections`;
  },
};

export function loadMbtaGraph(maxRows?: number): HitchGraph {
  const stationLines = new Map<string, Set<LineName>>();
  for (const chain of LINE_CHAINS) {
    for (const s of chain.stations) {
      if (!stationLines.has(s)) stationLines.set(s, new Set());
      stationLines.get(s)!.add(chain.line);
    }
  }

  const rows: RawRow[] = [];
  for (const chain of LINE_CHAINS) {
    const color = MBTA_COLORS[chain.line];
    for (let i = 0; i < chain.stations.length - 1; i++) {
      if (maxRows !== undefined && rows.length >= maxRows) break;
      const src = chain.stations[i];
      const dst = chain.stations[i + 1];
      const srcLines = Array.from(stationLines.get(src) ?? [chain.line]);
      const dstLines = Array.from(stationLines.get(dst) ?? [chain.line]);

      const srcCoord = STATION_COORDS[src];
      const dstCoord = STATION_COORDS[dst];

      rows.push({
        sourceKey: src,
        targetKey: dst,
        sourceAttributes: {
          name: src,
          line: srcLines.length > 1 ? 'Transfer' : srcLines[0],
          lines: srcLines.join(' / '),
          lat: srcCoord ? srcCoord[0] : null,
          lon: srcCoord ? srcCoord[1] : null,
        },
        targetAttributes: {
          name: dst,
          line: dstLines.length > 1 ? 'Transfer' : dstLines[0],
          lines: dstLines.join(' / '),
          lat: dstCoord ? dstCoord[0] : null,
          lon: dstCoord ? dstCoord[1] : null,
        },
        sourceHighlight: srcLines.length > 1,
        targetHighlight: dstLines.length > 1,
        sourceColor: srcLines.length > 1 ? '#111827' : color,
        targetColor: dstLines.length > 1 ? '#111827' : color,
        edgeColor: color,
      });
    }
  }

  return buildGraphFromRelations(rows, MBTA_SCHEMA);
}
