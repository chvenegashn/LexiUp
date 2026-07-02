import sectionsJson from "../data/sections_meta.json";
import type { SectionId } from "../lib/types";

export interface SectionMeta {
  id: SectionId;
  ico: string;
  name: string;
  desc: string;
}

export const SECTIONS_META = sectionsJson as SectionMeta[];
