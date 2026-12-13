export interface CodeSnippet {
  id: string;
  title: string;
  description: string;
  language: string;
  code: string;
  category: string;
  tags: string[];
  isFavorite: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface SnippetDraft {
  title: string;
  description: string;
  language: string;
  code: string;
  category: string;
  tags: string[];
  isFavorite?: boolean;
}

export interface SnippetFilter {
  query: string;
  language: string;
  category: string;
  favoritesOnly: boolean;
}

export interface SnippetBackupPayload {
  version: 1;
  exportedAt: string;
  snippets: CodeSnippet[];
}
