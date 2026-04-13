export const CATEGORY_TREE: Record<string, string[]> = {
  'code-analysis': ['smart-contract-audit', 'code-review', 'bug-detection'],
  'data': ['extraction', 'transformation', 'analysis', 'summarization'],
  'content': ['writing', 'translation', 'research'],
  'reasoning': ['planning', 'decision-support', 'risk-assessment'],
  'integration': ['api-integration', 'data-pipeline', 'automation'],
};

export const VALID_CATEGORIES = Object.keys(CATEGORY_TREE);

export function isValidCategory(category: string): boolean {
  return VALID_CATEGORIES.includes(category);
}
