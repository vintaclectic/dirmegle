import { create } from 'zustand'

type AuthModalMode = 'login' | 'register'

interface AuthModalState {
  isOpen: boolean
  mode: AuthModalMode
  openLogin: () => void
  openRegister: () => void
  close: () => void
}

export const useAuthModal = create<AuthModalState>((set) => ({
  isOpen: false,
  mode: 'login',
  openLogin: () => set({ isOpen: true, mode: 'login' }),
  openRegister: () => set({ isOpen: true, mode: 'register' }),
  close: () => set({ isOpen: false }),
}))

export default useAuthModal
