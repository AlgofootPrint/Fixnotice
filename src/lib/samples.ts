// Bundled sample cases. The people, addresses and messages are fictional. The photos are open-licence
// images of real housing damage from Wikimedia Commons (credited below); they are not the fictional tenant's home.
// Photo dates come from this manifest (dateSource "sample manifest"), not from the images' own metadata.
import type { HeatReading } from "./clocks";
import type { PackId } from "./law";

export interface SampleFile {
  file: string; // under public/samples/<id>/
  takenAt: string;
  credit: { title: string; author: string; license: string; url: string } | null; // null = made for this sample
}

export interface Sample {
  id: string;
  title: string;
  blurb: string;
  pack: PackId;
  asOf: string;
  tenant: { name: string; address: string };
  landlord: { name: string };
  files: SampleFile[];
  heatLog: HeatReading[];
}

const commons = (title: string, author: string, license: string) => ({ title, author, license, url: `https://commons.wikimedia.org/wiki/File:${encodeURIComponent(title.replace(/ /g, "_"))}` });

export const SAMPLES: Sample[] = [
  {
    id: "la",
    title: "Los Angeles: leak, mold, broken window, mice",
    blurb: "Five photos and two screenshots of the landlord thread. Notice given November 3; a promise, then blame.",
    pack: "ca",
    asOf: "2026-12-19",
    tenant: { name: "Rosa Delgado", address: "1418 Alvarado Terrace, Apt 3, Los Angeles, CA 90006 (fictional)" },
    landlord: { name: "Dale Pruett" },
    files: [
      { file: "e1-ceiling-mold.jpg", takenAt: "2026-11-02T21:12", credit: commons("Mold on Ceiling on House on Dublin Street New Orleans after Katrina.jpg", "Infrogmation of New Orleans", "CC BY 3.0") },
      { file: "e2-mold-band.jpg", takenAt: "2026-11-02T21:15", credit: commons("Moldy Shower - Black Mold Growth in Bathroom (46195388355).jpg", "Tony Webster", "CC BY-SA 2.0") },
      { file: "e3-broken-window.jpg", takenAt: "2026-11-02T21:20", credit: commons("Broken window glass in apartment after break-in by firefighters due to water leak, Paris 2004.jpg", "Syced", "CC0") },
      { file: "e4-mouse-droppings.jpg", takenAt: "2026-11-19T22:05", credit: commons("House Mouse Droppings (10069590893).jpg", "NY State IPM Program at Cornell University", "CC BY 2.0") },
      { file: "e5-ceiling-peeling.jpg", takenAt: "2026-12-14T07:20", credit: commons("Ceiling sheetrock damaged by water so paint was peeling.jpg", "Tomwsulcer", "CC0") },
      { file: "e6-messages-nov.jpg", takenAt: "2026-11-20T20:10", credit: null },
      { file: "e7-messages-dec.jpg", takenAt: "2026-12-15T09:00", credit: null },
    ],
    heatLog: [],
  },
  {
    id: "nyc",
    title: "New York City: no heat, roaches, mold",
    blurb: "A heat log checked against the real outdoor temperature for each hour, two photos and the thread with the super.",
    pack: "nyc",
    asOf: "2026-12-19",
    tenant: { name: "Andre Coleman", address: "2150 Grand Concourse, Apt 5C, Bronx, NY 10457 (fictional)" },
    landlord: { name: "Victor Hale" },
    files: [
      { file: "e1-bathroom-mold.jpg", takenAt: "2026-11-28T19:40", credit: commons("Black Indoor Mold.jpg", "Couch-scratching-cats", "Public domain") },
      { file: "e2-pest-hole.jpg", takenAt: "2026-11-28T19:44", credit: commons("Cockroach access hole.jpg", "Downtowngal", "CC BY-SA 4.0") },
      { file: "e3-messages-dec.jpg", takenAt: "2026-12-07T07:05", credit: null },
    ],
    heatLog: [
      { at: "2026-12-01T07:40", indoorF: 61 },
      { at: "2026-12-01T23:30", indoorF: 58 },
      { at: "2026-12-04T07:10", indoorF: 60 },
      { at: "2026-12-06T23:50", indoorF: 57 },
      { at: "2026-12-07T06:50", indoorF: 59 },
      { at: "2026-12-10T14:00", indoorF: 64 },
      { at: "2026-12-14T22:30", indoorF: 60 },
    ],
  },
  {
    id: "pdx",
    title: "Portland: peeling ceiling, mold, mice",
    blurb: "Three photos and a screenshot of the landlord thread. Notice given November 10; a promise, then blame.",
    pack: "or",
    asOf: "2026-12-20",
    tenant: { name: "Marisol Vega", address: "4827 N Albina Ave, Apt 2, Portland, OR 97217 (fictional)" },
    landlord: { name: "Grant Whitlock" },
    files: [
      { file: "e1-ceiling-peeling.jpg", takenAt: "2026-11-10T18:20", credit: commons("Ceiling sheetrock damaged by water so paint was peeling.jpg", "Tomwsulcer", "CC0") },
      { file: "e2-mold-band.jpg", takenAt: "2026-11-10T18:24", credit: commons("Moldy Shower - Black Mold Growth in Bathroom (46195388355).jpg", "Tony Webster", "CC BY-SA 2.0") },
      { file: "e3-mouse-droppings.jpg", takenAt: "2026-11-18T21:05", credit: commons("House Mouse Droppings (10069590893).jpg", "NY State IPM Program at Cornell University", "CC BY 2.0") },
      { file: "e4-messages-nov.jpg", takenAt: "2026-11-19T09:10", credit: null },
    ],
    heatLog: [],
  },
  {
    id: "hou",
    title: "Houston: ceiling mold, broken window",
    blurb: "Three photos and a screenshot of the landlord thread. Notice given December 1; a promise, then blame. The thread also reports no hot water; with no photo of it, it stays a notice in the thread, not a confirmed problem.",
    pack: "tx",
    asOf: "2026-12-20",
    tenant: { name: "Darius Bell", address: "6410 Antoine Dr, Apt 14, Houston, TX 77091 (fictional)" },
    landlord: { name: "Rita Sandoval" },
    files: [
      { file: "e1-ceiling-mold.jpg", takenAt: "2026-12-01T20:15", credit: commons("Mold on Ceiling on House on Dublin Street New Orleans after Katrina.jpg", "Infrogmation of New Orleans", "CC BY 3.0") },
      { file: "e2-broken-window.jpg", takenAt: "2026-12-01T20:18", credit: commons("Broken window glass in apartment after break-in by firefighters due to water leak, Paris 2004.jpg", "Syced", "CC0") },
      { file: "e3-bathroom-mold.jpg", takenAt: "2026-12-03T08:40", credit: commons("Black Indoor Mold.jpg", "Couch-scratching-cats", "Public domain") },
      { file: "e4-messages-dec.jpg", takenAt: "2026-12-05T10:15", credit: null },
    ],
    heatLog: [],
  },
];

export const sampleById = (id: string | null | undefined) => SAMPLES.find((s) => s.id === id) ?? null;
