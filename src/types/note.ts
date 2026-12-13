export interface DeveloperNote {
  id: string;
  title: string;
  content: string;
  folder: string;
  tags: string[];
  isPinned: boolean;
  isFavorite: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface NoteDraft {
  title: string;
  content: string;
  folder: string;
  tags: string[];
  isPinned?: boolean;
  isFavorite?: boolean;
}

export interface NoteFilter {
  query: string;
  folder: string;
  tag: string;
  favoritesOnly: boolean;
}

export interface NoteBackupPayload {
  version: 1;
  exportedAt: string;
  notes: DeveloperNote[];
}
