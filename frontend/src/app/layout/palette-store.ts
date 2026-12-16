import { create } from 'zustand';

/** Trạng thái Command Palette (UI state). */
interface PaletteState {
  open: boolean;
  setOpen: (v: boolean) => void;
}

export const usePaletteStore = create<PaletteState>((set) => ({ open: false, setOpen: (v) => set({ open: v }) }));

export type { PaletteState };
