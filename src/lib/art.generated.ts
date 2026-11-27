// Engravings are switched off for now (scripts/process-art.py can regenerate them).
export interface ArtInfo { slug: string; fill: boolean; ratio: number }
export const ART: Record<string, ArtInfo> = {}
