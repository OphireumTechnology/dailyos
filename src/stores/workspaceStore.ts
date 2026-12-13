import { create } from 'zustand';
import type { WorkspaceType } from '../types/database';

const STORAGE_KEY = 'dailyos_active_workspace';

function loadInitialWorkspace(): WorkspaceType {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved === 'demo' || saved === 'personal') return saved;
  } catch {
    // ignore storage restrictions
  }
  return 'personal';
}

interface WorkspaceStoreState {
  workspace: WorkspaceType;
  setWorkspace: (ws: WorkspaceType) => void;
}

export const useWorkspaceStore = create<WorkspaceStoreState>((set) => ({
  workspace: loadInitialWorkspace(),
  setWorkspace: (workspace) => {
    try {
      localStorage.setItem(STORAGE_KEY, workspace);
    } catch {
      // ignore
    }
    set({ workspace });
  },
}));
