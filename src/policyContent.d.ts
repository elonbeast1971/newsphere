export type PolicySection = { heading: string; paragraphs: string[] }
export type Policy = { title: string; description: string; sections: PolicySection[] }
export const POLICIES: Record<string, Policy>
