export type GardenObjectCategory = "Plants & Trees" | "Pots & Planters" | "Furniture" | "Ornaments";

export interface GardenObjectDef {
  libraryId: string;
  name: string;
  category: GardenObjectCategory;
  defaultSize: number;
  image: string;
}

export interface PlacedGardenObject {
  id: string;
  libraryId: string;
  name: string;
  x: number;
  y: number;
  size: number;
  rotation: number;
  image: string;
}

export const gardenObjectCategories: GardenObjectCategory[] = [
  "Plants & Trees",
  "Pots & Planters",
  "Furniture",
  "Ornaments",
];

export const gardenObjectLibrary: GardenObjectDef[] = [
  // Plants & Trees
  {
    libraryId: "tree",
    name: "Tree",
    category: "Plants & Trees",
    defaultSize: 38,
    image: "./garden-objects/tree.webp",
  },
  {
    libraryId: "blossom-tree",
    name: "Blossom tree",
    category: "Plants & Trees",
    defaultSize: 44,
    image: "./garden-objects/blossom-tree.webp",
  },
  {
    libraryId: "japanese-maple",
    name: "Japanese maple",
    category: "Plants & Trees",
    defaultSize: 44,
    image: "./garden-objects/japanese-maple.webp",
  },
  {
    libraryId: "columnar-evergreen",
    name: "Columnar evergreen",
    category: "Plants & Trees",
    defaultSize: 44,
    image: "./garden-objects/columnar-evergreen.webp",
  },
  {
    libraryId: "hydrangea",
    name: "Hydrangea",
    category: "Plants & Trees",
    defaultSize: 38,
    image: "./garden-objects/hydrangea.webp",
  },
  {
    libraryId: "azalea-shrub",
    name: "Azalea shrub",
    category: "Plants & Trees",
    defaultSize: 40,
    image: "./garden-objects/azalea-shrub.webp",
  },
  {
    libraryId: "boxwood-shrub",
    name: "Boxwood shrub",
    category: "Plants & Trees",
    defaultSize: 40,
    image: "./garden-objects/boxwood-shrub.webp",
  },
  {
    libraryId: "variegated-euonymus",
    name: "Variegated euonymus",
    category: "Plants & Trees",
    defaultSize: 40,
    image: "./garden-objects/variegated-euonymus.webp",
  },
  {
    libraryId: "white-flowering-viburnum",
    name: "White flowering viburnum",
    category: "Plants & Trees",
    defaultSize: 40,
    image: "./garden-objects/white-flowering-viburnum.webp",
  },
  {
    libraryId: "lavender",
    name: "Lavender",
    category: "Plants & Trees",
    defaultSize: 38,
    image: "./garden-objects/lavender.webp",
  },
  {
    libraryId: "allium",
    name: "Allium",
    category: "Plants & Trees",
    defaultSize: 38,
    image: "./garden-objects/allium.webp",
  },
  {
    libraryId: "coneflower",
    name: "Coneflower",
    category: "Plants & Trees",
    defaultSize: 38,
    image: "./garden-objects/coneflower.webp",
  },
  {
    libraryId: "daisy-clump",
    name: "Daisy clump",
    category: "Plants & Trees",
    defaultSize: 38,
    image: "./garden-objects/daisy-clump.webp",
  },
  {
    libraryId: "ornamental-grass",
    name: "Ornamental grass",
    category: "Plants & Trees",
    defaultSize: 40,
    image: "./garden-objects/ornamental-grass.webp",
  },
  {
    libraryId: "flower",
    name: "Flowering plant",
    category: "Plants & Trees",
    defaultSize: 38,
    image: "./garden-objects/flower.webp",
  },
  {
    libraryId: "pot",
    name: "Potted plant",
    category: "Pots & Planters",
    defaultSize: 38,
    image: "./garden-objects/pot.webp",
  },
  {
    libraryId: "terracotta-planter",
    name: "Terracotta planter",
    category: "Pots & Planters",
    defaultSize: 40,
    image: "./garden-objects/terracotta-planter.webp",
  },
  {
    libraryId: "wooden-planter",
    name: "Wooden planter",
    category: "Pots & Planters",
    defaultSize: 40,
    image: "./garden-objects/wooden-planter.webp",
  },

  // Furniture
  {
    libraryId: "chair",
    name: "Garden chair",
    category: "Furniture",
    defaultSize: 38,
    image: "./garden-objects/chair.webp",
  },
  {
    libraryId: "wicker-chair",
    name: "Wicker chair",
    category: "Furniture",
    defaultSize: 38,
    image: "./garden-objects/wicker-chair.webp",
  },
  {
    libraryId: "garden-bench",
    name: "Garden bench",
    category: "Furniture",
    defaultSize: 44,
    image: "./garden-objects/garden-bench.webp",
  },

  // Ornaments
  {
    libraryId: "birdbath",
    name: "Bird bath",
    category: "Ornaments",
    defaultSize: 40,
    image: "./garden-objects/birdbath.webp",
  },
  {
    libraryId: "birdhouse",
    name: "Birdhouse",
    category: "Ornaments",
    defaultSize: 38,
    image: "./garden-objects/birdhouse.webp",
  },
  {
    libraryId: "stone-lantern",
    name: "Stone lantern",
    category: "Ornaments",
    defaultSize: 38,
    image: "./garden-objects/stone-lantern.webp",
  },
];

export const defaultGardenObjects: PlacedGardenObject[] = [
  {
    id: "tree",
    libraryId: "tree",
    name: "Tree",
    image: "./garden-objects/tree.webp",
    x: 25,
    y: 30,
    size: 38,
    rotation: 0,
  },
  {
    id: "pot",
    libraryId: "pot",
    name: "Potted plant",
    image: "./garden-objects/pot.webp",
    x: 70,
    y: 35,
    size: 38,
    rotation: 0,
  },
  {
    id: "chair",
    libraryId: "chair",
    name: "Garden chair",
    image: "./garden-objects/chair.webp",
    x: 45,
    y: 70,
    size: 38,
    rotation: 0,
  },
  {
    id: "flower",
    libraryId: "flower",
    name: "Flowering plant",
    image: "./garden-objects/flower.webp",
    x: 80,
    y: 75,
    size: 38,
    rotation: 0,
  },
  {
    id: "hydrangea",
    libraryId: "hydrangea",
    name: "Hydrangea",
    image: "./garden-objects/hydrangea.webp",
    x: 60,
    y: 55,
    size: 38,
    rotation: 0,
  },
];
